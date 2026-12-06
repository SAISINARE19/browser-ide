"""Builders that turn Firestore documents into API response models."""

from datetime import datetime, timezone

from lib.learning import NOT_STARTED, WARNING_LIMIT, aware, is_placeholder, is_unlocked, weak_prerequisite_id
from models.learntrace import (
    AnswerResult,
    AttemptResult,
    KnowledgeMapData,
    MapNode,
    TopicRef,
    TopicSummary,
    VideoProgress,
    WarningRecord,
)

_EPOCH = datetime(2000, 1, 1, tzinfo=timezone.utc)


def topic_ref(topic_id: str | None, topics_by_id: dict[str, dict], states: dict[str, str]) -> TopicRef | None:
    if not topic_id or topic_id not in topics_by_id:
        return None
    return TopicRef(id=topic_id, title=topics_by_id[topic_id]["title"], state=states.get(topic_id, NOT_STARTED))


def build_map(topics: list[dict], states: dict[str, str], mastered: set[str]) -> KnowledgeMapData:
    by_id = {t["id"]: t for t in topics}
    nodes, revise = [], []
    for t in topics:
        weak = weak_prerequisite_id(t, states, by_id)
        if weak and weak not in revise:
            revise.append(weak)
        nodes.append(
            MapNode(
                id=t["id"],
                title=t["title"],
                subject=t.get("subject", ""),
                order=int(t.get("order", 0)),
                prerequisites=[p for p in t.get("prerequisites", []) if p in by_id],
                state=states.get(t["id"], NOT_STARTED),
                unlocked=is_unlocked(t, mastered, by_id),
                mastered=t["id"] in mastered,
                weakPrerequisiteId=weak,
            )
        )
    return KnowledgeMapData(nodes=nodes, reviseFirstIds=revise)


def progress_view(doc: dict | None) -> VideoProgress | None:
    if not doc:
        return None
    return VideoProgress(
        topicId=doc["topicId"],
        watchedSeconds=float(doc.get("watchedSeconds", 0)),
        lastPosition=float(doc.get("lastPosition", 0)),
        percentWatched=float(doc.get("percentWatched", 0)),
        watchedRanges=doc.get("watchedRanges", []),
        completed=bool(doc.get("completed", False)),
        videoSkipped=bool(doc.get("videoSkipped", False)),
        updatedAt=doc.get("updatedAt"),
    )


def topic_summary(
    topic: dict,
    enrollment: dict | None,
    progress: dict | None,
    topics_by_id: dict[str, dict],
    states: dict[str, str],
    mastered: set[str],
) -> TopicSummary:
    prereqs = [p for p in topic.get("prerequisites", []) if p in topics_by_id]
    raw_status = enrollment.get("status") if enrollment else None
    status = "completed" if raw_status == "mastered" else raw_status
    return TopicSummary(
        id=topic["id"],
        title=topic["title"],
        subject=topic.get("subject", ""),
        order=int(topic.get("order", 0)),
        prerequisites=prereqs,
        prerequisiteTitles=[topics_by_id[p]["title"] for p in prereqs],
        isPlaceholder=is_placeholder(topic.get("videoId")),
        durationSec=topic.get("durationSec"),
        unlocked=is_unlocked(topic, mastered, topics_by_id),
        enrolled=enrollment is not None,
        status=status,
        state=states.get(topic["id"], NOT_STARTED),
        percentWatched=float(progress.get("percentWatched", 0)) if progress else 0.0,
        retryCount=int(enrollment.get("retryCount", 0)) if enrollment else 0,
        attemptsCount=int(enrollment.get("attemptsCount", 0)) if enrollment else 0,
        videoSkipped=bool(enrollment.get("videoSkipped", False)) if enrollment else False,
        weakPrerequisite=topic_ref(weak_prerequisite_id(topic, states, topics_by_id), topics_by_id, states),
    )


def attempt_view(
    att: dict,
    topics_by_id: dict[str, dict],
    states: dict[str, str] | None = None,
    flags: list[dict] | None = None,
) -> AttemptResult:
    states = states or {}
    flags = sorted(flags or [], key=lambda f: aware(f.get("time")) or aware(f.get("createdAt")) or _EPOCH)
    topic = topics_by_id.get(att["topicId"], {"title": "Deleted topic"})
    raw_status = att.get("status", "submitted")
    status = "reviewed" if raw_status == "completed" else "terminated" if raw_status == "abandoned" else raw_status
    return AttemptResult(
        id=att["id"],
        topicId=att["topicId"],
        topicTitle=topic["title"],
        attemptNo=int(att.get("attemptNo", 1)),
        status=status,
        mode=att.get("mode", "integrity"),
        signal=att.get("signal"),
        score=att.get("score"),
        mcqScore=att.get("mcqScore"),
        conclusionScore=att.get("conclusionScore"),
        correctCount=int(att.get("correctCount", 0)),
        totalQuestions=int(att.get("totalQuestions", len(att.get("questionIds", [])))),
        missedPoints=att.get("missedPoints", []),
        aiFeedback=att.get("aiFeedback", ""),
        explanation=att.get("explanation", ""),
        explanationStyle=att.get("explanationStyle", "none"),
        basicChecking=bool(att.get("basicChecking", False)),
        illusionAlert=bool(att.get("illusionAlert", False)),
        illusionReasons=att.get("illusionReasons", []),
        needsReview=bool(att.get("needsReview", False)),
        tabSwitches=int(att.get("tabSwitches", 0)),
        retryCount=int(att.get("retryCountAfter", 0)),
        nextAction=att.get("nextAction"),
        nextTopic=topic_ref(att.get("nextTopicId"), topics_by_id, states),
        weakPrerequisite=topic_ref(att.get("weakPrerequisiteId"), topics_by_id, states),
        answers=[AnswerResult(**a) for a in att.get("answers", [])],
        conclusionText=att.get("conclusionText", ""),
        consentAt=att.get("consentAt"),
        createdAt=att.get("createdAt") or att.get("startedAt"),
        flagsCount=len(flags),
        warningCount=int(att.get("warningCount", 0)),
        warningLimit=WARNING_LIMIT,
        review=att.get("review"),
        videoSkipped=bool(att.get("videoSkipped", False)),
        terminatedBy=att.get("terminatedBy"),
        violations=[
            WarningRecord(
                type=f["type"],
                time=f.get("time"),
                durationSec=float(f.get("durationSec", 0)),
                counted=bool(f.get("counted", False)),
            )
            for f in flags
        ],
    )
