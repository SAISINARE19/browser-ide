import asyncio
import hashlib

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from lib.auth import require_student
from lib.activity import notify
from lib.store import all_topics, get, get_many, invalidate_topics, set_doc, update_doc, where, where_in
from lib.learning import (
    PASS_PERCENT,
    aware,
    covered_seconds,
    is_placeholder,
    is_unlocked,
    merge_ranges,
    percent_watched,
    states_by_topic,
    utcnow,
)
from lib.notify import alert_alt_request
from lib.rewards import award, reward_summary
from lib.views import build_map, progress_view, topic_summary
from models.learntrace import (
    AltRequestStatus,
    Certificate,
    CertificateTopic,
    LatestAttempt,
    ProgressUpdate,
    StudentDashboard,
    StudentStats,
    TopicDetail,
    VideoProgress,
    VideoSkip,
    LeaderboardEntry,
    RewardSummary,
)

router = APIRouter(prefix="/student")


async def load_student(uid: str):
    topics, enrolls, progs, kms = await asyncio.gather(
        all_topics(),
        where("enrollments", "uid", uid),
        where("videoProgress", "uid", uid),
        where("knowledgeMap", "uid", uid),
    )
    by_id = {t["id"]: t for t in topics}
    enr = {e["topicId"]: e for e in enrolls}
    prog = {p["topicId"]: p for p in progs}
    states = states_by_topic(kms)
    completed = {tid for tid, e in enr.items() if e.get("status") in ("completed", "mastered")}
    return topics, by_id, enr, prog, states, completed


def build_detail(topic, enrollment, progress, by_id, states, completed) -> TopicDetail:
    summary = topic_summary(topic, enrollment, progress, by_id, states, completed)
    reason = None
    under_review = bool(enrollment and enrollment.get("status") == "submitted")
    if not enrollment:
        reason = "Enroll in this topic to start."
    elif under_review:
        reason = "Submitted, waiting for teacher review."
    elif enrollment and enrollment.get("status") == "terminated":
        reason = "This test was terminated and is waiting for your teacher's decision."
    elif enrollment and enrollment.get("status") in ("completed", "mastered"):
        reason = "This topic is completed."
    latest = None
    if enrollment and enrollment.get("lastAttemptId"):
        latest = LatestAttempt(
            id=enrollment["lastAttemptId"],
            attemptNo=int(enrollment.get("lastAttemptNo", 1)),
            signal=enrollment.get("lastSignal", "red"),
            score=int(enrollment.get("lastScore", 0)),
            createdAt=enrollment.get("lastAttemptAt"),
        )
    return TopicDetail(
        summary=summary,
        videoId=topic.get("videoId", ""),
        keyPoints=[kp["text"] for kp in topic.get("keyPoints", [])],
        progress=progress_view(progress),
        latestAttempt=latest,
        canTakeTest=reason is None,
        testBlockedReason=reason,
        mustRewatch=bool(enrollment.get("mustRewatch")) if enrollment else False,
        needsHelp=bool(enrollment.get("needsHelp")) if enrollment else False,
        altTestStatus=enrollment.get("altTestStatus", "none") if enrollment else "none",
        inProgressAttemptId=enrollment.get("inProgressAttemptId") if enrollment else None,
        underReview=under_review,
    )


@router.get("/dashboard", response_model=StudentDashboard)
async def dashboard(user: dict = Depends(require_student)):
    topics, by_id, enr, prog, states, completed = await load_student(user["uid"])
    summaries = [topic_summary(t, enr.get(t["id"]), prog.get(t["id"]), by_id, states, completed) for t in topics]
    stats = StudentStats(
        total=len(topics),
        mastered=len(completed),
        inProgress=sum(1 for e in enr.values() if e.get("status") not in ("completed", "mastered")),
        attempts=sum(int(e.get("attemptsCount", 0)) for e in enr.values()),
    )
    me = await get("users", user["uid"]) or user
    teacher_ids = sorted({e.get("teacherId") for e in enr.values() if e.get("teacherId")})
    class_enrolls = await where_in("enrollments", "teacherId", teacher_ids)
    class_uids = sorted({e["uid"] for e in class_enrolls})
    classmates = await get_many("users", class_uids)
    classmates.sort(key=lambda u: (-int(u.get("xp", 0)), u.get("name", "").lower()))
    leaderboard = [
        LeaderboardEntry(
            rank=i + 1,
            name=u.get("name", "Student"),
            xp=int(u.get("xp", 0)),
            level=u.get("level", "Beginner"),
            isCurrentUser=u["id"] == user["uid"],
        )
        for i, u in enumerate(classmates[:10])
    ]
    return StudentDashboard(
        topics=summaries,
        map=build_map(topics, states, completed),
        stats=stats,
        rewards=RewardSummary(**reward_summary(me)),
        leaderboard=leaderboard,
    )


@router.get("/topics/{topic_id}", response_model=TopicDetail)
async def topic_detail(topic_id: str, user: dict = Depends(require_student)):
    topics, by_id, enr, prog, states, completed = await load_student(user["uid"])
    topic = by_id.get(topic_id)
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")
    return build_detail(topic, enr.get(topic_id), prog.get(topic_id), by_id, states, completed)


@router.post("/topics/{topic_id}/enroll", response_model=TopicDetail)
async def enroll(topic_id: str, user: dict = Depends(require_student)):
    uid = user["uid"]
    topics, by_id, enr, prog, states, completed = await load_student(uid)
    topic = by_id.get(topic_id)
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")
    if topic_id not in enr:
        if not is_unlocked(topic, completed, by_id):
            names = ", ".join(by_id[p]["title"] for p in topic.get("prerequisites", []) if p in by_id)
            raise HTTPException(status_code=403, detail=f"This topic unlocks after you master: {names}.")
        now = utcnow()
        doc = {
            "uid": uid,
            "topicId": topic_id,
            "teacherId": topic.get("teacherId", ""),
            "status": "enrolled",
            "retryCount": 0,
            "usedQuestionIds": [],
            "enrolledAt": now,
            "attemptsCount": 0,
            "altTestStatus": "none",
            "needsHelp": False,
            "mustRewatch": False,
        }
        await asyncio.gather(
            set_doc("enrollments", f"{uid}_{topic_id}", doc),
            set_doc("knowledgeMap", f"{uid}_{topic_id}", {"uid": uid, "topicId": topic_id, "state": "not started", "updatedAt": now}),
        )
        enr[topic_id] = {**doc, "id": f"{uid}_{topic_id}"}
    return build_detail(topic, enr.get(topic_id), prog.get(topic_id), by_id, states, completed)


@router.post("/topics/{topic_id}/progress", response_model=VideoProgress)
async def save_progress(topic_id: str, body: ProgressUpdate, user: dict = Depends(require_student)):
    uid = user["uid"]
    doc_id = f"{uid}_{topic_id}"
    topic, enrollment, prog = await asyncio.gather(
        get("topics", topic_id), get("enrollments", doc_id), get("videoProgress", doc_id)
    )
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")
    if not enrollment:
        raise HTTPException(status_code=403, detail="Enroll in this topic first.")
    if is_placeholder(topic.get("videoId")):
        raise HTTPException(status_code=409, detail="This topic still has a placeholder video.")

    duration = float(topic.get("durationSec") or 0)
    if duration <= 0 and body.duration:
        duration = float(body.duration)
        await update_doc("topics", topic_id, {"durationSec": round(duration, 1)})
        invalidate_topics()

    now = utcnow()
    last_at = aware(prog.get("updatedAt")) if prog else aware(enrollment.get("enrolledAt"))
    elapsed = (now - last_at).total_seconds() if last_at else 60.0
    budget = max(0.0, elapsed) * 2.1 + 15  # up to 2x playback, plus network/timer grace

    old_ranges = prog.get("watchedRanges", []) if prog else []
    ranges = merge_ranges(old_ranges)
    gained = 0.0
    for seg in sorted(body.segments, key=lambda s: s.start):
        end = min(seg.end, duration + 1) if duration else seg.end
        if end - seg.start <= 0 or end - seg.start > budget:
            continue
        candidate = merge_ranges(ranges + [{"start": seg.start, "end": end}])
        gain = covered_seconds(candidate) - covered_seconds(ranges)
        if gained + gain > budget + 1:
            break
        ranges, gained = candidate, gained + gain
    ranges = ranges[:500]

    pct = percent_watched(ranges, duration)
    data = {
        "uid": uid,
        "topicId": topic_id,
        "watchedSeconds": round(covered_seconds(ranges), 1),
        "lastPosition": round(min(body.lastPosition, duration) if duration else body.lastPosition, 1),
        "percentWatched": pct,
        "watchedRanges": ranges,
        "completed": pct >= PASS_PERCENT,
        "videoSkipped": bool(enrollment.get("videoSkipped", False)),
        "updatedAt": now,
    }
    writes = [set_doc("videoProgress", doc_id, data)]
    enr_update = {}
    if enrollment.get("status") == "enrolled":
        enr_update["status"] = "watching"
    if enrollment.get("mustRewatch") and pct >= PASS_PERCENT:
        enr_update["mustRewatch"] = False
    earned_video = pct >= PASS_PERCENT and not enrollment.get("videoRewarded") and not enrollment.get("videoSkipped")
    if earned_video:
        enr_update["videoRewarded"] = True
    if enr_update:
        writes.append(update_doc("enrollments", doc_id, enr_update))
    await asyncio.gather(*writes)
    if earned_video:
        await award(uid, f"video-{doc_id}", "video_watched", 10, topic_id)
    return progress_view(data)


@router.post("/topics/{topic_id}/skip-video", response_model=VideoSkip)
async def skip_video(topic_id: str, user: dict = Depends(require_student)):
    doc_id = f"{user['uid']}_{topic_id}"
    enrollment = await get("enrollments", doc_id)
    if not enrollment:
        raise HTTPException(status_code=403, detail="Enroll in this topic first.")
    if enrollment.get("status") in ("submitted", "completed", "terminated"):
        raise HTTPException(status_code=409, detail="The video choice can't be changed for this attempt.")
    await update_doc("enrollments", doc_id, {"videoSkipped": True, "status": "watching"})
    return VideoSkip(videoSkipped=True)


@router.post("/topics/{topic_id}/alt-request", response_model=AltRequestStatus)
async def request_alternative(topic_id: str, background: BackgroundTasks, user: dict = Depends(require_student)):
    doc_id = f"{user['uid']}_{topic_id}"
    enrollment, topic = await asyncio.gather(get("enrollments", doc_id), get("topics", topic_id))
    if not enrollment or not topic:
        raise HTTPException(status_code=403, detail="Enroll in this topic first.")
    status = enrollment.get("altTestStatus", "none")
    if status in ("requested", "approved"):
        return AltRequestStatus(altTestStatus=status)
    now = utcnow()
    teacher_id = topic.get("teacherId", "")
    await update_doc("enrollments", doc_id, {"altTestStatus": "requested", "altRequestedAt": now, "teacherId": teacher_id})
    await notify(teacher_id, "alt_request", user["uid"], f"asked for a no-camera test for {topic['title']}", "/teacher?tab=requests")
    background.add_task(
        alert_alt_request, teacher_id, user.get("name", "A student"), topic["title"], doc_id, now
    )
    return AltRequestStatus(altTestStatus="requested")


@router.get("/certificate", response_model=Certificate)
async def certificate(user: dict = Depends(require_student)):
    """Unlocked when every topic on the student's Knowledge Map is green."""
    topics, by_id, enr, prog, states, completed = await load_student(user["uid"])
    ordered = sorted(topics, key=lambda t: (t.get("subject", ""), int(t.get("order", 0))))
    green = [t for t in ordered if t["id"] in completed]
    eligible = bool(ordered) and len(green) == len(ordered)
    subjects = sorted({t.get("subject", "") for t in ordered if t.get("subject")})
    issued = max((aware(enr[t["id"]].get("masteredAt")) for t in green if t["id"] in enr and enr[t["id"]].get("masteredAt")), default=None)
    cert_id = None
    if eligible:
        digest = hashlib.sha256(f"{user['uid']}|{'|'.join(t['id'] for t in ordered)}".encode()).hexdigest().upper()
        cert_id = f"LT-{digest[:4]}-{digest[4:8]}-{digest[8:12]}"
    return Certificate(
        eligible=eligible,
        studentName=user.get("name", "Student"),
        subject=subjects[0] if len(subjects) == 1 else "All subjects",
        total=len(ordered),
        mastered=len(green),
        topics=[
            CertificateTopic(
                id=t["id"],
                title=t["title"],
                score=enr.get(t["id"], {}).get("lastScore") if t["id"] in completed else None,
                masteredAt=enr.get(t["id"], {}).get("completedAt"),
            )
            for t in ordered
        ],
        issuedAt=(issued or utcnow()) if eligible else None,
        certificateId=cert_id,
    )
