"""Teacher-review outcome logic. AI signals update the map on submit; teachers control completion."""

from lib.learning import MAX_RETRIES, is_unlocked, states_by_topic, weak_prerequisite_id


def compute_review_outcome(topic: dict, topics: list[dict], enrollment: dict, kms: list[dict], enrolls: list[dict], decision: str, now) -> dict:
    by_id = {t["id"]: t for t in topics}
    states = states_by_topic(kms)
    completed = {e["topicId"] for e in enrolls if e.get("status") in ("completed", "mastered")}
    retry = int(enrollment.get("retryCount", 0))
    next_topic_id, weak_id, reset_video, stuck = None, None, False, False
    enr: dict = {}
    if decision == "approved":
        unlocked_before = {t["id"] for t in topics if is_unlocked(t, completed, by_id)}
        completed.add(topic["id"])
        candidates = [t for t in topics if t["id"] not in completed and is_unlocked(t, completed, by_id)]
        candidates.sort(key=lambda t: (t["id"] in unlocked_before, t.get("order", 0)))
        next_topic_id = candidates[0]["id"] if candidates else None
        next_action, retry_after = ("next_topic" if next_topic_id else "all_done"), 0
        enr.update(status="completed", retryCount=0, needsHelp=False, mustRewatch=False, completedAt=now)
    else:
        retry += 1
        weak_id = weak_prerequisite_id(topic, states, by_id)
        if retry >= MAX_RETRIES:
            retry_after, reset_video, stuck = 0, True, True
            next_action = "revise_prerequisite" if weak_id else "rewatch"
            enr.update(retryCount=0, needsHelp=True, mustRewatch=True, videoSkipped=False)
            enr["status"] = "watching"
        else:
            retry_after, next_action = retry, "retest"
            enr.update(retryCount=retry, status="testing")
    return {
        "enr": enr,
        "states": states,
        "reset_video": reset_video,
        "stuck": stuck,
        "weak_title": by_id.get(weak_id, {}).get("title") if weak_id else None,
        "attempt": {
            "retryCountAfter": retry_after,
            "nextAction": next_action,
            "nextTopicId": next_topic_id,
            "weakPrerequisiteId": weak_id,
        },
    }


def add_signal_write(batch, enr_id: str, uid: str, topic_id: str, signal: str, now) -> None:
    batch.set(
        "knowledgeMap", enr_id,
        {"uid": uid, "topicId": topic_id, "state": signal, "updatedAt": now},
    )
def add_video_reset(batch, enr_id: str, uid: str, topic_id: str, now) -> None:
    batch.set(
        "videoProgress", enr_id,
        {"uid": uid, "topicId": topic_id, "watchedSeconds": 0, "watchedRanges": [], "percentWatched": 0,
         "completed": False, "videoSkipped": False, "lastPosition": 0, "updatedAt": now},
        merge=True,
    )
