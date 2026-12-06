"""Student tests: session creation, integrity violations, termination and server-side scoring."""

import asyncio
import random
from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from lib import ai
from lib.auth import require_student
from lib.store import DELETE, ArrayUnion, Batch, Increment, all_topics, find_update, get, get_many, new_id, set_doc, update_doc, where
from lib.gemini import GeminiUnavailable
from lib.learning import (
    QUESTIONS_PER_TEST,
    TIME_LIMIT_SEC,
    WARNING_LIMIT,
    WARNING_TYPES,
    aware,
    fallback_explanation,
    illusion_reasons,
    keyword_grade,
    signal_for,
    states_by_topic,
    utcnow,
)
from lib.outcome import add_signal_write
from lib.notify import alert_terminated
from lib.rewards import award
from lib.views import attempt_view
from models.learntrace import (
    AttemptResult,
    FlagAck,
    FlagCreate,
    FlagEnd,
    FlagEnded,
    SubmitRequest,
    TestQuestion,
    TestSession,
    TestStartRequest,
)

router = APIRouter()


def _session(att: dict, topic: dict, questions: list[dict]) -> TestSession:
    order = {qid: i for i, qid in enumerate(att["questionIds"])}
    questions = sorted(questions, key=lambda q: order.get(q["id"], 99))
    return TestSession(
        attemptId=att["id"],
        topicId=topic["id"],
        topicTitle=topic["title"],
        attemptNo=int(att.get("attemptNo", 1)),
        mode=att.get("mode", "integrity"),
        questions=[TestQuestion(id=q["id"], text=q["text"], options=q["options"]) for q in questions],
        timeLimitSec=TIME_LIMIT_SEC,
        startedAt=att["startedAt"],
        consentAt=att["consentAt"],
        tabSwitches=int(att.get("tabSwitches", 0)),
        needsReview=bool(att.get("needsReview", False)),
        isRetest=bool(att.get("isRetest", False)),
        repeatedQuestions=bool(att.get("repeatedQuestions", False)),
        generatedCount=int(att.get("generatedCount", 0)),
        warningCount=int(att.get("warningCount", 0)),
        warningLimit=WARNING_LIMIT,
        terminated=att.get("status") == "terminated",
    )


@router.post("/tests/start", response_model=TestSession)
async def start_test(body: TestStartRequest, user: dict = Depends(require_student)):
    uid = user["uid"]
    by_id = {t["id"]: t for t in await all_topics()}
    topic = by_id.get(body.topicId)
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")
    enr_id = f"{uid}_{topic['id']}"
    enrollment = await get("enrollments", enr_id)
    if not enrollment:
        raise HTTPException(status_code=403, detail="Enroll in this topic first.")
    if enrollment.get("status") == "submitted":
        raise HTTPException(status_code=403, detail="Your submission is waiting for teacher review.")
    if enrollment.get("status") == "terminated":
        raise HTTPException(status_code=403, detail="This test was terminated and is waiting for your teacher's decision.")
    if enrollment.get("status") == "completed":
        raise HTTPException(status_code=403, detail="This topic is already completed.")
    if body.mode == "alternative" and enrollment.get("altTestStatus") != "approved":
        raise HTTPException(status_code=403, detail="Your teacher hasn't approved a no-camera test yet.")

    open_id = enrollment.get("inProgressAttemptId")
    if open_id:
        att = await get("attempts", open_id)
        if att and att.get("uid") == uid and att.get("status") == "in_progress" and att.get("mode") == body.mode:
            return _session(att, topic, await get_many("questions", att["questionIds"]))

    now = utcnow()
    questions = await where("questions", "topicId", topic["id"])
    used = set(enrollment.get("usedQuestionIds", []))
    focus = enrollment.get("lastMissedKeyPointIds", [])
    unused = [q for q in questions if q["id"] not in used]
    random.shuffle(unused)
    unused.sort(key=lambda q: 0 if q.get("keyPointId") in focus else 1)
    selected = unused[:QUESTIONS_PER_TEST]
    generated_count, repeated = 0, False
    if len(selected) < QUESTIONS_PER_TEST:
        try:
            generated = await ai.generate_questions(topic, QUESTIONS_PER_TEST - len(selected), focus, [q["text"] for q in questions])
            batch = Batch()
            for generated_question in generated:
                qid = new_id("questions")
                doc = {**generated_question, "topicId": topic["id"], "generated": True, "createdAt": now}
                batch.set("questions", qid, doc)
                selected.append({**doc, "id": qid})
            await batch.commit()
            generated_count = len(generated)
        except GeminiUnavailable:
            pass
        if len(selected) < QUESTIONS_PER_TEST:
            chosen = {q["id"] for q in selected}
            pool = [q for q in questions if q["id"] not in chosen]
            random.shuffle(pool)
            extra = pool[: QUESTIONS_PER_TEST - len(selected)]
            repeated = bool(extra)
            selected += extra
    if not selected:
        raise HTTPException(status_code=503, detail="We couldn't prepare questions right now. Please try again in a minute.")

    attempt_id = new_id("attempts")
    attempt = {
        "uid": uid,
        "topicId": topic["id"],
        "teacherId": topic.get("teacherId", ""),
        "attemptNo": int(enrollment.get("attemptsCount", 0)) + 1,
        "status": "in_progress",
        "mode": body.mode,
        "questionIds": [q["id"] for q in selected],
        "consentAt": now,
        "parentConsent": body.parentConsent,
        "startedAt": now,
        "tabSwitches": 0,
        "needsReview": False,
        "warningCount": 0,
        "openFlags": {},
        "isRetest": int(enrollment.get("attemptsCount", 0)) > 0,
        "repeatedQuestions": repeated,
        "generatedCount": generated_count,
        "videoSkipped": bool(enrollment.get("videoSkipped", False)),
    }
    await asyncio.gather(
        set_doc("attempts", attempt_id, attempt),
        update_doc("enrollments", enr_id, {
            "usedQuestionIds": ArrayUnion([q["id"] for q in selected]),
            "inProgressAttemptId": attempt_id,
            "status": "testing",
        }),
    )
    return _session({**attempt, "id": attempt_id}, topic, selected)


@router.post("/tests/{attempt_id}/flags", response_model=FlagAck)
async def log_flag(attempt_id: str, body: FlagCreate, background: BackgroundTasks, user: dict = Depends(require_student)):
    uid = user["uid"]
    now = utcnow()
    flag_id = new_id("integrityFlags")

    att = await get("attempts", attempt_id)
    if not att or att.get("uid") != uid:
        raise HTTPException(status_code=404, detail="Test session not found.")
    if att.get("status") == "terminated":
        return FlagAck(
            id=flag_id,
            tabSwitches=int(att.get("tabSwitches", 0)),
            needsReview=True,
            warningCount=int(att.get("warningCount", WARNING_LIMIT)),
            warningLimit=WARNING_LIMIT,
            counted=False,
            duplicate=True,
            terminated=True,
        )
    if att.get("status") != "in_progress":
        raise HTTPException(status_code=409, detail="This test session has already ended.")
    open_flags = att.get("openFlags") or {}
    warnings = int(att.get("warningCount", 0))
    tabs = int(att.get("tabSwitches", 0))
    if body.type in open_flags:
        return FlagAck(
            id=open_flags[body.type], tabSwitches=tabs, needsReview=False, warningCount=warnings,
            warningLimit=WARNING_LIMIT, counted=False, duplicate=True, terminated=False,
        )
    counted = body.type in WARNING_TYPES
    started = aware(att.get("startedAt")) or now
    when = aware(body.time)
    if when > now or when < started - timedelta(minutes=1):
        when = now
    is_open = body.durationSec <= 0
    upd: dict = {}
    if is_open:
        upd[f"openFlags.{body.type}"] = flag_id
    if counted:
        upd["warningCount"] = Increment(1)
    if body.type in ("tab_switch", "window_blur"):
        upd["tabSwitches"] = Increment(1)
    # Only apply when the attempt is still live and this flag type isn't already open (atomic guard).
    guard = {"_id": attempt_id, "status": "in_progress", f"openFlags.{body.type}": {"$exists": False}}
    updated = await find_update("attempts", guard, upd) if upd else att
    if updated is None:
        fresh = await get("attempts", attempt_id) or att
        return FlagAck(
            id=(fresh.get("openFlags") or {}).get(body.type, flag_id), tabSwitches=int(fresh.get("tabSwitches", 0)),
            needsReview=fresh.get("status") == "terminated", warningCount=int(fresh.get("warningCount", 0)),
            warningLimit=WARNING_LIMIT, counted=False, duplicate=True, terminated=fresh.get("status") == "terminated",
        )
    warnings = int(updated.get("warningCount", 0))
    tabs = int(updated.get("tabSwitches", 0))
    terminated = counted and warnings >= WARNING_LIMIT
    writes = [set_doc("integrityFlags", flag_id, {
        "uid": uid,
        "topicId": att["topicId"],
        "attemptId": attempt_id,
        "teacherId": att.get("teacherId", ""),
        "type": body.type,
        "time": when,
        "durationSec": round(body.durationSec, 1),
        "open": is_open,
        "counted": counted,
        "warningNo": warnings if counted else None,
        "review": "pending",
        "createdAt": now,
    })]
    if terminated:
        writes.append(update_doc("attempts", attempt_id, {"status": "terminated", "terminatedAt": now, "terminatedBy": "integrity", "needsReview": True}))
        writes.append(set_doc("enrollments", f"{uid}_{att['topicId']}", {"status": "terminated", "inProgressAttemptId": None, "reviewAttemptId": attempt_id}, merge=True))
    await asyncio.gather(*writes)
    result = FlagAck(
        id=flag_id, tabSwitches=tabs, needsReview=terminated, warningCount=warnings,
        warningLimit=WARNING_LIMIT, counted=counted, terminated=terminated,
    )
    if result.terminated and result.counted:
        att = await get("attempts", attempt_id)
        topic = await get("topics", att["topicId"]) if att else None
        if att and topic:
            background.add_task(
                alert_terminated,
                att.get("teacherId", ""),
                user["uid"],
                user.get("name", "A student"),
                topic.get("title", "a topic"),
                attempt_id,
            )
    return result


@router.patch("/tests/{attempt_id}/flags/{flag_id}", response_model=FlagEnded)
async def end_flag(attempt_id: str, flag_id: str, body: FlagEnd, user: dict = Depends(require_student)):
    flag = await get("integrityFlags", flag_id)
    if not flag or flag.get("uid") != user["uid"] or flag.get("attemptId") != attempt_id:
        raise HTTPException(status_code=404, detail="Violation record not found.")
    if not flag.get("open"):
        return FlagEnded(id=flag_id, durationSec=float(flag.get("durationSec", 0)))
    began = aware(flag.get("time")) or utcnow()
    duration = round(min(body.durationSec, max(0.0, (utcnow() - began).total_seconds()) + 5), 1)
    writes = [update_doc("integrityFlags", flag_id, {"durationSec": duration, "open": False})]
    att = await get("attempts", attempt_id)
    if att and (att.get("openFlags") or {}).get(flag["type"]) == flag_id:
        writes.append(update_doc("attempts", attempt_id, {f"openFlags.{flag['type']}": DELETE}))
    await asyncio.gather(*writes)
    return FlagEnded(id=flag_id, durationSec=duration)


async def _close_open_flags(att: dict, now) -> None:
    open_flags = att.get("openFlags") or {}
    flags = await get_many("integrityFlags", list(open_flags.values())) if open_flags else []
    await asyncio.gather(*[
        update_doc("integrityFlags", flag["id"], {
            "durationSec": round(max(0.0, (now - (aware(flag.get("time")) or now)).total_seconds()), 1),
            "open": False,
        })
        for flag in flags if flag.get("open")
    ])


@router.post("/tests/{attempt_id}/terminate", response_model=AttemptResult)
async def terminate_test(attempt_id: str, body: SubmitRequest, user: dict = Depends(require_student)):
    att = await get("attempts", attempt_id)
    if not att or att.get("uid") != user["uid"]:
        raise HTTPException(status_code=404, detail="Test session not found.")
    if att.get("status") not in ("in_progress", "terminated"):
        raise HTTPException(status_code=409, detail="This test session has already ended.")
    now = utcnow()
    update = {
        "status": "terminated",
        "terminatedAt": att.get("terminatedAt") or now,
        "terminatedBy": att.get("terminatedBy") or "integrity",
        "selectedAnswers": [answer.model_dump() for answer in body.answers],
        "conclusionText": body.conclusionText.strip(),
        "createdAt": now,
        "nextAction": "terminated",
        "needsReview": True,
    }
    await asyncio.gather(
        update_doc("attempts", attempt_id, update),
        update_doc("enrollments", f"{user['uid']}_{att['topicId']}", {
            "status": "terminated", "inProgressAttemptId": None, "reviewAttemptId": attempt_id,
        }),
    )
    await _close_open_flags(att, now)
    topics = {topic["id"]: topic for topic in await all_topics()}
    flags = await where("integrityFlags", "attemptId", attempt_id)
    return attempt_view({**att, **update, "id": attempt_id}, topics, flags=flags)


@router.post("/tests/{attempt_id}/submit", response_model=AttemptResult)
async def submit_test(attempt_id: str, body: SubmitRequest, user: dict = Depends(require_student)):
    uid = user["uid"]
    att = await get("attempts", attempt_id)
    if not att or att.get("uid") != uid:
        raise HTTPException(status_code=404, detail="Test session not found.")
    topics = await all_topics()
    by_id = {topic["id"]: topic for topic in topics}
    if att.get("status") in ("submitted", "reviewed", "terminated"):
        flags = await where("integrityFlags", "attemptId", attempt_id)
        return attempt_view(att, by_id, flags=flags)
    if att.get("status") != "in_progress":
        raise HTTPException(status_code=409, detail="This test session was replaced by a newer one.")
    topic = by_id.get(att["topicId"])
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found.")
    enr_id = f"{uid}_{topic['id']}"
    enrollment, questions, kms = await asyncio.gather(
        get("enrollments", enr_id), get_many("questions", att["questionIds"]), where("knowledgeMap", "uid", uid),
    )
    enrollment = enrollment or {}
    key_points = topic.get("keyPoints", [])
    kp_by_id = {kp["id"]: kp for kp in key_points}
    qmap = {question["id"]: question for question in questions}
    given = {answer.questionId: answer for answer in body.answers}
    results = []
    for qid in att["questionIds"]:
        question = qmap.get(qid)
        if not question:
            continue
        answer = given.get(qid)
        selected = answer.selectedIndex if answer else None
        if selected is not None and selected >= len(question["options"]):
            selected = None
        results.append({
            "questionId": qid,
            "text": question["text"],
            "options": question["options"],
            "selectedIndex": selected,
            "correctIndex": int(question["correctIndex"]),
            "correct": selected == int(question["correctIndex"]),
            "keyPointId": question.get("keyPointId"),
            "keyPoint": kp_by_id.get(question.get("keyPointId"), {}).get("text"),
            "selectedText": question["options"][selected] if selected is not None else None,
        })
    total = len(results)
    correct = sum(1 for result in results if result["correct"])
    mcq_pct = correct / total * 100 if total else 0
    conclusion = body.conclusionText.strip()
    basic = False
    try:
        graded = await ai.grade(topic, results, conclusion)
        conclusion_score, missed_in_conclusion, feedback = graded["conclusionScore"], graded["missed"], graded["feedback"]
    except GeminiUnavailable:
        basic = True
        conclusion_score, _, missed_in_conclusion = keyword_grade(conclusion, key_points)
        feedback = "Basic checking was used because the AI evaluator was unavailable: your conclusion was compared with the topic's key points."
    score, signal = signal_for(mcq_pct, conclusion_score)
    wrong_kps = [result["keyPointId"] for result in results if not result["correct"] and result["keyPointId"]]
    missed_ids = [key for key in dict.fromkeys(wrong_kps + missed_in_conclusion) if key in kp_by_id]
    missed_kps = [kp_by_id[key] for key in missed_ids]
    reasons = illusion_reasons(mcq_pct, conclusion_score)
    explanation, style = "", "none"
    if signal != "green":
        style = "simple" if signal == "red" else "standard"
        if basic:
            explanation = fallback_explanation(missed_kps, signal)
        else:
            try:
                explanation = await ai.explain(topic, missed_kps or key_points[:2], signal, [r["text"] for r in results if not r["correct"]])
            except GeminiUnavailable:
                explanation = fallback_explanation(missed_kps, signal)
    now = utcnow()
    answers = [{key: result[key] for key in ("questionId", "text", "options", "selectedIndex", "correctIndex", "correct", "keyPoint")} for result in results]
    attempt_update = {
        "status": "submitted",
        "answers": answers,
        "conclusionText": conclusion,
        "signal": signal,
        "score": score,
        "mcqScore": round(mcq_pct),
        "conclusionScore": conclusion_score,
        "correctCount": correct,
        "totalQuestions": total,
        "missedPoints": [kp["text"] for kp in missed_kps],
        "missedKeyPointIds": missed_ids,
        "aiFeedback": feedback,
        "explanation": explanation,
        "explanationStyle": style,
        "basicChecking": basic,
        "illusionAlert": bool(reasons),
        "illusionReasons": reasons,
        "createdAt": now,
        "nextAction": "teacher_review",
        "retryCountAfter": int(enrollment.get("retryCount", 0)),
        "videoSkipped": bool(enrollment.get("videoSkipped", False)),
    }
    batch = Batch()
    batch.update("attempts", attempt_id, attempt_update)
    batch.set("enrollments", enr_id, {
        "status": "submitted",
        "attemptsCount": Increment(1),
        "inProgressAttemptId": None,
        "reviewAttemptId": attempt_id,
        "lastAttemptId": attempt_id,
        "lastAttemptNo": int(att.get("attemptNo", 1)),
        "lastSignal": signal,
        "lastScore": score,
        "lastAttemptAt": now,
        "lastMissedKeyPointIds": missed_ids,
    }, merge=True)
    add_signal_write(batch, enr_id, uid, topic["id"], signal, now)
    await batch.commit()
    await _close_open_flags(att, now)
    await award(uid, f"submit-{attempt_id}", "test_submitted", 20, topic["id"])
    if signal == "green":
        badges = ["Perfect Score"] if round(mcq_pct) == 100 else []
        await award(uid, f"green-{attempt_id}", "green_signal", 20, topic["id"], badges)
    flags = await where("integrityFlags", "attemptId", attempt_id)
    return attempt_view({**att, **attempt_update, "id": attempt_id}, by_id, states_by_topic(kms), flags)


@router.get("/student/attempts/{attempt_id}", response_model=AttemptResult)
async def get_attempt(attempt_id: str, user: dict = Depends(require_student)):
    att = await get("attempts", attempt_id)
    if not att or att.get("uid") != user["uid"]:
        raise HTTPException(status_code=404, detail="Attempt not found.")
    topics, kms, flags = await asyncio.gather(
        all_topics(), where("knowledgeMap", "uid", user["uid"]), where("integrityFlags", "attemptId", attempt_id),
    )
    return attempt_view(att, {topic["id"]: topic for topic in topics}, states_by_topic(kms), flags)


@router.get("/student/topics/{topic_id}/attempts", response_model=list[AttemptResult])
async def topic_attempts(topic_id: str, user: dict = Depends(require_student)):
    topics, attempts = await asyncio.gather(all_topics(), where("attempts", "uid", user["uid"]))
    by_id = {topic["id"]: topic for topic in topics}
    mine = [attempt for attempt in attempts if attempt.get("topicId") == topic_id and attempt.get("status") in ("submitted", "reviewed", "terminated")]
    mine.sort(key=lambda attempt: aware(attempt.get("createdAt")) or utcnow(), reverse=True)
    flags = await where("integrityFlags", "uid", user["uid"])
    by_attempt: dict[str, list[dict]] = {}
    for flag in flags:
        by_attempt.setdefault(flag.get("attemptId", ""), []).append(flag)
    return [attempt_view(attempt, by_id, flags=by_attempt.get(attempt["id"], [])) for attempt in mine]

@router.get("/tests/{attempt_id}/status")
async def attempt_status(attempt_id: str, user: dict = Depends(require_student)):
    """Lightweight poll so the student sees a teacher's remote "End test" without refreshing."""
    att = await get("attempts", attempt_id)
    if not att or att.get("uid") != user["uid"]:
        raise HTTPException(status_code=404, detail="Test session not found.")
    return {"status": att.get("status")}
