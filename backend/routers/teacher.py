"""Teacher-only dashboard: class overview, student list/report, flag review, alt-test approvals, topic editor."""

import asyncio
import re
import secrets
from collections import Counter

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from lib.auth import require_teacher
from lib.activity import notify
from lib.store import (
    Batch,
    all_topics,
    get,
    get_many,
    invalidate_topics,
    set_doc,
    update_doc,
    where,
    where_in,
)
from lib.learning import NOT_STARTED, aware, is_placeholder, states_by_topic, utcnow, weak_prerequisite_id
from lib.outcome import add_video_reset, compute_review_outcome
from lib.rewards import award
from lib.notify import alert_stuck
from lib.views import attempt_view, build_map, topic_ref
from lib.youtube import check_embeddable
from models.learntrace import (
    AltDecision,
    AltRequest,
    AttemptResult,
    ConceptHeatmap,
    EndTestResult,
    HeatmapCell,
    HeatmapRow,
    HeatmapStudent,
    FlagOut,
    FlagReviewUpdate,
    KeyPoint,
    MissedConcept,
    OverviewTotals,
    Profile,
    ReportTopicRow,
    StudentRef,
    StudentReport,
    StudentRow,
    TeacherOverview,
    TeacherTopic,
    TopicOverview,
    TopicUpsert,
    YoutubeCheck,
    YoutubeCheckRequest,
    ReviewQueueItem,
    TeacherAttemptDecision,
)

router = APIRouter(prefix="/teacher")


def _sort_time(doc: dict, field: str):
    return aware(doc.get(field)) or utcnow().replace(year=2000)


async def load_class(teacher_id: str) -> dict:
    topics = await all_topics()
    mine = [t for t in topics if t.get("teacherId") == teacher_id]
    ids = [t["id"] for t in mine]
    enrolls, flags = await asyncio.gather(
        where("enrollments", "teacherId", teacher_id), where("integrityFlags", "teacherId", teacher_id)
    )
    enrolls = [e for e in enrolls if e.get("topicId") in ids]
    students = sorted({e["uid"] for e in enrolls})
    kms, attempts, progs, users = await asyncio.gather(
        where_in("knowledgeMap", "topicId", ids),
        where_in("attempts", "topicId", ids),
        where_in("videoProgress", "topicId", ids),
        get_many("users", students),
    )
    allowed = set(students)
    return {
        "topics": mine,
        "by_id": {t["id"]: t for t in mine},
        "enrolls": enrolls,
        "flags": [f for f in flags if f.get("uid") in allowed],
        "kms": [k for k in kms if k.get("uid") in allowed],
        "attempts": [a for a in attempts if a.get("uid") in allowed and a.get("teacherId") == teacher_id],
        "progs": [p for p in progs if p.get("uid") in allowed],
        "users": {u["id"]: u for u in users},
    }


def _trusted(attempts: list[dict]) -> list[dict]:
    return [a for a in attempts if a.get("signal") and a.get("status") in ("submitted", "reviewed", "completed")]


def _flag_view(f: dict, by_id: dict) -> FlagOut:
    return FlagOut(
        id=f["id"],
        attemptId=f.get("attemptId", ""),
        topicId=f.get("topicId", ""),
        topicTitle=by_id.get(f.get("topicId"), {}).get("title", "Topic"),
        type=f["type"],
        time=f.get("time"),
        durationSec=float(f.get("durationSec", 0)),
        review=f.get("review", "pending"),
    )


@router.get("/overview", response_model=TeacherOverview)
async def overview(user: dict = Depends(require_teacher)):
    c = await load_class(user["uid"])
    rows = []
    for t in c["topics"]:
        es = [e for e in c["enrolls"] if e["topicId"] == t["id"]]
        st = {k["uid"]: k.get("state", NOT_STARTED) for k in c["kms"] if k["topicId"] == t["id"]}
        counts = Counter(st.get(e["uid"], NOT_STARTED) for e in es)
        missed = Counter(p for a in _trusted(c["attempts"]) if a["topicId"] == t["id"] for p in a.get("missedPoints", []))
        helpers = [
            StudentRef(uid=e["uid"], name=c["users"].get(e["uid"], {}).get("name", "Student"))
            for e in es
            if e.get("needsHelp") and st.get(e["uid"]) != "green"
        ]
        rows.append(
            TopicOverview(
                id=t["id"],
                title=t["title"],
                order=int(t.get("order", 0)),
                enrolled=len(es),
                completed=sum(1 for e in es if e.get("status") in ("completed", "mastered")),
                green=counts["green"],
                yellow=counts["yellow"],
                red=counts["red"],
                notStarted=counts[NOT_STARTED],
                mostMissed=[MissedConcept(point=p, count=n) for p, n in missed.most_common(3)],
                studentsNeedingHelp=helpers,
            )
        )
    totals = OverviewTotals(
        students=len(c["users"]),
        attempts=len(c["attempts"]),
        pendingFlags=sum(1 for f in c["flags"] if f.get("review", "pending") == "pending"),
        pendingRequests=sum(1 for e in c["enrolls"] if e.get("altTestStatus") == "requested"),
        pendingReviews=sum(1 for a in c["attempts"] if a.get("status") in ("submitted", "terminated") and not a.get("review")),
        liveTests=sum(1 for a in c["attempts"] if a.get("status") == "in_progress"),
    )
    return TeacherOverview(topics=rows, totals=totals)


@router.get("/students", response_model=list[StudentRow])
async def students(user: dict = Depends(require_teacher)):
    c = await load_class(user["uid"])
    rows = []
    for uid, u in c["users"].items():
        es = [e for e in c["enrolls"] if e["uid"] == uid]
        prog = {p["topicId"]: float(p.get("percentWatched", 0)) for p in c["progs"] if p["uid"] == uid}
        atts = sorted((a for a in c["attempts"] if a["uid"] == uid), key=lambda a: _sort_time(a, "createdAt"), reverse=True)
        fl = [f for f in c["flags"] if f["uid"] == uid]
        trusted = _trusted(atts)
        latest = trusted[0] if trusted else None
        rows.append(
            StudentRow(
                uid=uid,
                name=u.get("name", "Student"),
                email=u.get("email", ""),
                topicsEnrolled=len(es),
                avgVideoProgress=round(sum(prog.get(e["topicId"], 0) for e in es) / len(es), 1) if es else 0,
                latestSignal=latest.get("signal") if latest else None,
                latestTopicTitle=c["by_id"].get(latest["topicId"], {}).get("title") if latest else None,
                latestAt=latest.get("createdAt") if latest else None,
                attemptsCount=len(atts),
                flagsCount=len(fl),
                pendingFlags=sum(1 for f in fl if f.get("review", "pending") == "pending"),
                pendingReviews=sum(1 for a in atts if a.get("status") in ("submitted", "terminated") and not a.get("review")),
                liveTesting=any(a.get("status") == "in_progress" for a in atts),
                needsHelp=any(e.get("needsHelp") for e in es),
            )
        )
    rows.sort(key=lambda r: r.name.lower())
    return rows


@router.get("/students/{student_uid}", response_model=StudentReport)
async def student_report(student_uid: str, user: dict = Depends(require_teacher)):
    c = await load_class(user["uid"])
    student = c["users"].get(student_uid)
    if not student:
        raise HTTPException(status_code=404, detail="This student isn't enrolled in any of your topics.")
    by_id = c["by_id"]
    es = {e["topicId"]: e for e in c["enrolls"] if e["uid"] == student_uid}
    prog = {p["topicId"]: p for p in c["progs"] if p["uid"] == student_uid}
    states = states_by_topic([k for k in c["kms"] if k["uid"] == student_uid])
    mastered = {tid for tid, e in es.items() if e.get("status") in ("completed", "mastered")}
    flags = sorted((f for f in c["flags"] if f["uid"] == student_uid), key=lambda f: _sort_time(f, "time"), reverse=True)
    flags_by_attempt: dict[str, list[dict]] = {}
    for f in flags:
        flags_by_attempt.setdefault(f.get("attemptId", ""), []).append(f)
    atts = sorted((a for a in c["attempts"] if a["uid"] == student_uid), key=lambda a: _sort_time(a, "createdAt"), reverse=True)
    topic_rows = [
        ReportTopicRow(
            topicId=t["id"],
            title=t["title"],
            status="completed" if es[t["id"]].get("status") == "mastered" else es[t["id"]].get("status"),
            state=states.get(t["id"], NOT_STARTED),
            percentWatched=float(prog.get(t["id"], {}).get("percentWatched", 0)),
            watchedSeconds=float(prog.get(t["id"], {}).get("watchedSeconds", 0)),
            retryCount=int(es[t["id"]].get("retryCount", 0)),
            attemptsCount=int(es[t["id"]].get("attemptsCount", 0)),
            needsHelp=bool(es[t["id"]].get("needsHelp", False)),
            weakPrerequisite=topic_ref(weak_prerequisite_id(t, states, by_id), by_id, states),
            videoSkipped=bool(es[t["id"]].get("videoSkipped", False)),
        )
        for t in c["topics"]
        if t["id"] in es
    ]
    return StudentReport(
        student=Profile(**{**student, "uid": student_uid}),
        topics=topic_rows,
        attempts=[attempt_view(a, by_id, states, flags_by_attempt.get(a["id"], [])) for a in atts],
        map=build_map(c["topics"], states, mastered),
        flags=[_flag_view(f, by_id) for f in flags],
    )


@router.get("/heatmap", response_model=ConceptHeatmap)
async def concept_heatmap(user: dict = Depends(require_teacher)):
    """Key points x students: how often each key point was missed, and whether the latest attempt still misses it."""
    c = await load_class(user["uid"])
    students = sorted(
        (HeatmapStudent(uid=uid, name=u.get("name", "Student")) for uid, u in c["users"].items()),
        key=lambda s_: s_.name.lower(),
    )
    attempts = sorted(_trusted(c["attempts"]), key=lambda a: _sort_time(a, "createdAt"))
    by_pair: dict[tuple[str, str], list[dict]] = {}
    for a in attempts:
        by_pair.setdefault((a["uid"], a["topicId"]), []).append(a)
    rows = []
    for t in sorted(c["topics"], key=lambda t_: int(t_.get("order", 0))):
        for kp in t.get("keyPoints", []):
            cells, missed_now, attempted = [], 0, 0
            for st in students:
                atts = by_pair.get((st.uid, t["id"]), [])
                misses = sum(1 for a in atts if kp["id"] in a.get("missedKeyPointIds", []))
                if not atts:
                    status = "unattempted"
                else:
                    attempted += 1
                    latest_missed = kp["id"] in atts[-1].get("missedKeyPointIds", [])
                    status = "missed" if latest_missed else ("recovered" if misses else "solid")
                    missed_now += 1 if latest_missed else 0
                cells.append(HeatmapCell(uid=st.uid, status=status, missedCount=misses, attempts=len(atts)))
            rows.append(
                HeatmapRow(
                    topicId=t["id"],
                    topicTitle=t["title"],
                    keyPointId=kp["id"],
                    text=kp["text"],
                    missedStudents=missed_now,
                    attemptedStudents=attempted,
                    missRate=round(missed_now / attempted * 100, 1) if attempted else 0.0,
                    cells=cells,
                )
            )
    return ConceptHeatmap(students=students, rows=rows)


@router.get("/reviews", response_model=list[ReviewQueueItem])
async def review_queue(user: dict = Depends(require_teacher)):
    c = await load_class(user["uid"])
    pending = [a for a in c["attempts"] if a.get("status") in ("submitted", "terminated") and not a.get("review")]
    pending.sort(key=lambda a: _sort_time(a, "createdAt"), reverse=True)
    progress = {(p["uid"], p["topicId"]): p for p in c["progs"]}
    flags_by_attempt: dict[str, list[dict]] = {}
    for flag in c["flags"]:
        flags_by_attempt.setdefault(flag.get("attemptId", ""), []).append(flag)
    return [
        ReviewQueueItem(
            attempt=attempt_view(a, c["by_id"], flags=flags_by_attempt.get(a["id"], [])),
            studentName=c["users"].get(a["uid"], {}).get("name", "Student"),
            studentUid=a["uid"],
            topicTitle=c["by_id"].get(a["topicId"], {}).get("title", "Topic"),
            videoPercent=float(progress.get((a["uid"], a["topicId"]), {}).get("percentWatched", 0)),
            videoSkipped=bool(a.get("videoSkipped", False)),
        )
        for a in pending
    ]


@router.get("/live-tests", response_model=list[ReviewQueueItem])
async def live_tests(user: dict = Depends(require_teacher)):
    c = await load_class(user["uid"])
    live = [a for a in c["attempts"] if a.get("status") == "in_progress"]
    progress = {(p["uid"], p["topicId"]): p for p in c["progs"]}
    return [
        ReviewQueueItem(
            attempt=attempt_view(a, c["by_id"]),
            studentName=c["users"].get(a["uid"], {}).get("name", "Student"),
            studentUid=a["uid"],
            topicTitle=c["by_id"].get(a["topicId"], {}).get("title", "Topic"),
            videoPercent=float(progress.get((a["uid"], a["topicId"]), {}).get("percentWatched", 0)),
            videoSkipped=bool(a.get("videoSkipped", False)),
        )
        for a in live
    ]


@router.post("/attempts/{attempt_id}/review", response_model=AttemptResult)
async def decide_attempt(attempt_id: str, body: TeacherAttemptDecision, background: BackgroundTasks, user: dict = Depends(require_teacher)):
    att = await get("attempts", attempt_id)
    if not att or att.get("teacherId") != user["uid"]:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    if att.get("status") not in ("submitted", "terminated") or att.get("review"):
        raise HTTPException(status_code=409, detail="This attempt has already been reviewed.")
    uid, topic_id = att["uid"], att["topicId"]
    enr_id = f"{uid}_{topic_id}"
    topics = await all_topics()
    by_id = {t["id"]: t for t in topics}
    topic = by_id.get(topic_id)
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")
    enrollment, kms, enrolls, flags = await asyncio.gather(
        get("enrollments", enr_id), where("knowledgeMap", "uid", uid), where("enrollments", "uid", uid),
        where("integrityFlags", "attemptId", attempt_id),
    )
    enrollment = enrollment or {}
    now = utcnow()
    review = {"decision": body.decision, "comment": body.comment.strip(), "reviewedBy": user["uid"], "reviewedAt": now}
    att_update: dict = {"status": "reviewed", "review": review}
    enr_update: dict = {"reviewAttemptId": None}
    states = states_by_topic(kms)
    terminated = att.get("status") == "terminated"
    if terminated:
        if body.decision == "retry":
            att_update["nextAction"] = "retest"
            enr_update.update(status="testing", inProgressAttemptId=None)
        else:
            att_update["nextAction"] = "terminated"
            enr_update.update(status="terminated", inProgressAttemptId=None)
    else:
        outcome = compute_review_outcome(topic, topics, enrollment, kms, enrolls, body.decision, now)
        att_update.update(outcome["attempt"])
        enr_update.update(outcome["enr"])
    batch = Batch()
    batch.update("attempts", attempt_id, att_update)
    batch.set("enrollments", enr_id, enr_update, merge=True)
    if not terminated and body.decision == "retry":
        outcome = compute_review_outcome(topic, topics, enrollment, kms, enrolls, body.decision, now)
        if outcome["reset_video"]:
            add_video_reset(batch, enr_id, uid, topic_id, now)
    await batch.commit()
    if not terminated and body.decision == "approved":
        prior_retries = int(enrollment.get("retryCount", 0))
        badges = ["First Topic"]
        if int(att.get("attemptNo", 1)) == 1:
            badges.append("Fast Learner")
        if int(att.get("warningCount", 0)) == 0:
            badges.append("No Warnings")
        if prior_retries > 0:
            badges.append("Comeback")
        await award(uid, f"completion-{attempt_id}", "teacher_approved", 50, topic_id, badges)
    if not terminated and body.decision == "retry" and outcome["stuck"]:
        student = await get("users", uid) or {}
        background.add_task(
            alert_stuck, user["uid"], uid, student.get("name", "A student"), topic["title"], attempt_id, outcome["weak_title"]
        )
    return attempt_view({**att, **att_update, "id": attempt_id}, by_id, states, flags)


@router.post("/attempts/{attempt_id}/end", response_model=EndTestResult)
async def end_live_test(attempt_id: str, user: dict = Depends(require_teacher)):
    att = await get("attempts", attempt_id)
    if not att or att.get("teacherId") != user["uid"]:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    if att.get("status") != "in_progress":
        raise HTTPException(status_code=409, detail="This student is no longer taking the test.")
    now = utcnow()
    await asyncio.gather(
        update_doc("attempts", attempt_id, {"status": "terminated", "terminatedAt": now, "terminatedBy": "teacher", "needsReview": True, "nextAction": "terminated"}),
        update_doc("enrollments", f"{att['uid']}_{att['topicId']}", {"status": "terminated", "inProgressAttemptId": None, "reviewAttemptId": attempt_id}),
    )
    return EndTestResult(attemptId=attempt_id, status="terminated")


@router.patch("/flags/{flag_id}", response_model=FlagOut)
async def review_flag(flag_id: str, body: FlagReviewUpdate, user: dict = Depends(require_teacher)):
    flag = await get("integrityFlags", flag_id)
    if not flag or flag.get("teacherId") != user["uid"]:
        raise HTTPException(status_code=404, detail="Flag not found.")
    await update_doc("integrityFlags", flag_id, {"review": body.review})
    by_id = {t["id"]: t for t in await all_topics()}
    return _flag_view({**flag, "review": body.review}, by_id)


@router.get("/requests", response_model=list[AltRequest])
async def alt_requests(user: dict = Depends(require_teacher)):
    topics = {t["id"]: t for t in await all_topics()}
    enrolls = [e for e in await where("enrollments", "teacherId", user["uid"]) if e.get("altTestStatus", "none") != "none"]
    users = {u["id"]: u for u in await get_many("users", [e["uid"] for e in enrolls])}
    out = [
        AltRequest(
            enrollmentId=e["id"],
            uid=e["uid"],
            studentName=users.get(e["uid"], {}).get("name", "Student"),
            topicId=e["topicId"],
            topicTitle=topics.get(e["topicId"], {}).get("title", "Topic"),
            status=e["altTestStatus"],
            requestedAt=e.get("altRequestedAt"),
        )
        for e in enrolls
    ]
    out.sort(key=lambda r: (r.status != "requested", r.studentName.lower()))
    return out


@router.post("/requests/{enrollment_id}", response_model=AltRequest)
async def decide_request(enrollment_id: str, body: AltDecision, user: dict = Depends(require_teacher)):
    e = await get("enrollments", enrollment_id)
    if not e or e.get("teacherId") != user["uid"]:
        raise HTTPException(status_code=404, detail="Request not found.")
    status = "approved" if body.approve else "declined"
    await update_doc("enrollments", enrollment_id, {"altTestStatus": status, "altDecidedAt": utcnow()})
    student = await get("users", e["uid"]) or {}
    topic = await get("topics", e["topicId"]) or {}
    await notify(e["uid"], "alt_decision", user["uid"],
                 f"{'approved' if body.approve else 'declined'} your no-camera test for {topic.get('title', 'a topic')}",
                 f"/student/topics/{e['topicId']}/test")
    return AltRequest(
        enrollmentId=enrollment_id,
        uid=e["uid"],
        studentName=student.get("name", "Student"),
        topicId=e["topicId"],
        topicTitle=topic.get("title", "Topic"),
        status=status,
        requestedAt=e.get("altRequestedAt"),
    )


# ---------- topics ----------

def _topic_view(t: dict, question_count: int) -> TeacherTopic:
    return TeacherTopic(
        id=t["id"],
        title=t["title"],
        subject=t.get("subject", ""),
        videoId=t.get("videoId", ""),
        isPlaceholder=is_placeholder(t.get("videoId")),
        durationSec=t.get("durationSec"),
        prerequisites=t.get("prerequisites", []),
        keyPoints=[KeyPoint(**kp) for kp in t.get("keyPoints", [])],
        order=int(t.get("order", 0)),
        questionCount=question_count,
    )


@router.get("/topics", response_model=list[TeacherTopic])
async def my_topics(user: dict = Depends(require_teacher)):
    mine = [t for t in await all_topics(force=True) if t.get("teacherId") == user["uid"]]
    questions = await where_in("questions", "topicId", [t["id"] for t in mine])
    counts = Counter(q["topicId"] for q in questions)
    return [_topic_view(t, counts.get(t["id"], 0)) for t in mine]


@router.post("/youtube/check", response_model=YoutubeCheck)
async def youtube_check(body: YoutubeCheckRequest, user: dict = Depends(require_teacher)):
    return await check_embeddable(body.url)


def _merge_key_points(texts: list[str], existing: list[dict]) -> list[dict]:
    by_text = {kp["text"].strip().lower(): kp for kp in existing}
    used = {kp["id"] for kp in existing}
    out, n = [], 1
    for text in [t.strip() for t in texts if t.strip()]:
        match = by_text.get(text.lower())
        if match:
            out.append(match)
            continue
        while f"kp{n}" in used:
            n += 1
        used.add(f"kp{n}")
        out.append({"id": f"kp{n}", "text": text})
    return out


def _creates_cycle(topic_id: str, prereqs: list[str], by_id: dict) -> bool:
    graph = {tid: list(t.get("prerequisites", [])) for tid, t in by_id.items()}
    graph[topic_id] = prereqs
    stack, seen = list(prereqs), set()
    while stack:
        node = stack.pop()
        if node == topic_id:
            return True
        if node in seen:
            continue
        seen.add(node)
        stack.extend(graph.get(node, []))
    return False


async def _save_topic(body: TopicUpsert, teacher_id: str, existing: dict | None) -> TeacherTopic:
    topics = await all_topics(force=True)
    mine = {t["id"]: t for t in topics if t.get("teacherId") == teacher_id}
    topic_id = existing["id"] if existing else (
        re.sub(r"[^a-z0-9]+", "-", body.title.lower()).strip("-")[:40] + "-" + secrets.token_hex(3)
    )
    prereqs = list(dict.fromkeys(p for p in body.prerequisites if p != topic_id))
    unknown = [p for p in prereqs if p not in mine]
    if unknown:
        raise HTTPException(status_code=400, detail="Prerequisites must be your own existing topics.")
    if _creates_cycle(topic_id, prereqs, mine):
        raise HTTPException(status_code=400, detail="Those prerequisites would create a loop between topics.")

    video_id = existing.get("videoId") if existing else None
    duration = existing.get("durationSec") if existing else None
    if body.youtubeUrl.strip():
        check = await check_embeddable(body.youtubeUrl)
        if not check.embeddable or not check.videoId:
            raise HTTPException(status_code=400, detail=check.reason or "This video can't be embedded.")
        if check.videoId != video_id:
            duration = None
        video_id = check.videoId
    if body.durationSec:
        duration = round(body.durationSec, 1)
    if not video_id:
        video_id = "PLACEHOLDER_" + re.sub(r"[^A-Z0-9]+", "_", body.title.upper()).strip("_")[:30]

    same_subject = [t for t in topics if t.get("subject") == body.subject.strip()]
    order = existing.get("order") if existing else max([int(t.get("order", 0)) for t in same_subject] or [0]) + 1
    doc = {
        "title": body.title.strip(),
        "subject": body.subject.strip(),
        "teacherId": teacher_id,
        "videoId": video_id,
        "durationSec": duration,
        "prerequisites": prereqs,
        "keyPoints": _merge_key_points(body.keyPoints, existing.get("keyPoints", []) if existing else []),
        "order": order,
        "updatedAt": utcnow(),
    }
    await set_doc("topics", topic_id, doc, merge=True)
    invalidate_topics()
    questions = await where("questions", "topicId", topic_id)
    return _topic_view({**doc, "id": topic_id}, len(questions))


@router.post("/topics", response_model=TeacherTopic)
async def create_topic(body: TopicUpsert, user: dict = Depends(require_teacher)):
    return await _save_topic(body, user["uid"], None)


@router.put("/topics/{topic_id}", response_model=TeacherTopic)
async def update_topic(topic_id: str, body: TopicUpsert, user: dict = Depends(require_teacher)):
    existing = await get("topics", topic_id)
    if not existing or existing.get("teacherId") != user["uid"]:
        raise HTTPException(status_code=404, detail="You can only edit your own topics.")
    return await _save_topic(body, user["uid"], existing)
