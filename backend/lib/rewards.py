"""Server-only XP, levels, streaks and badge awards."""

from datetime import timedelta

from lib.auth import _profile_cache
from lib.learning import utcnow
from lib.store import ArrayUnion, Increment, find_update, get, insert_new, update_doc

LEVELS = [(0, "Beginner"), (100, "Explorer"), (250, "Achiever"), (500, "Master")]
ACTIVITY_TEXT = {"green_signal": "understood {topic}", "teacher_approved": "completed {topic}"}


def level_for(xp: int) -> str:
    return next(name for threshold, name in reversed(LEVELS) if xp >= threshold)


def reward_summary(user: dict) -> dict:
    xp = int(user.get("xp", 0))
    level = level_for(xp)
    idx = next(i for i, (_, name) in enumerate(LEVELS) if name == level)
    current_floor = LEVELS[idx][0]
    nxt = LEVELS[idx + 1] if idx + 1 < len(LEVELS) else None
    pct = 100.0 if not nxt else round((xp - current_floor) / max(1, nxt[0] - current_floor) * 100, 1)
    return {
        "xp": xp,
        "level": level,
        "nextLevel": nxt[1] if nxt else None,
        "nextLevelXp": nxt[0] if nxt else None,
        "progressPercent": max(0.0, min(100.0, pct)),
        "streak": int(user.get("streak", 0)),
        "badges": list(user.get("badges", [])),
    }


async def award(uid: str, event_id: str, event_type: str, xp: int, topic_id: str | None = None, badges: list[str] | None = None) -> bool:
    """Idempotently award XP/badges, maintain the daily streak and post to the activity feed."""
    from lib.activity import add_activity, notify
    from lib.badges import evaluate

    now = utcnow()
    today = now.date().isoformat()
    badges = badges or []
    user = await get("users", uid)
    if not user:
        return False
    if not await insert_new("rewardEvents", event_id, {"uid": uid, "type": event_type, "xp": xp, "topicId": topic_id, "createdAt": now}):
        return False
    last = user.get("lastActiveDate")
    streak = int(user.get("streak", 0))
    if last != today:
        yesterday = (now.date() - timedelta(days=1)).isoformat()
        streak = streak + 1 if last == yesterday else 1
    new_badges = [b for b in dict.fromkeys(badges) if b not in user.get("badges", [])]
    updated = await find_update("users", {"_id": uid}, {
        "xp": Increment(xp),
        "streak": streak,
        "bestStreak": max(streak, int(user.get("bestStreak", 0))),
        "lastActiveDate": today,
        "badges": ArrayUnion(badges),
    })
    new_xp = int((updated or {}).get("xp", 0))
    old_level, new_level = user.get("level", "Beginner"), level_for(new_xp)
    await update_doc("users", uid, {"level": new_level})
    _profile_cache.pop(uid, None)
    if event_type in ACTIVITY_TEXT and topic_id:
        topic = await get("topics", topic_id) or {}
        await add_activity(uid, event_type, ACTIVITY_TEXT[event_type].format(topic=topic.get("title", "a topic")), topicId=topic_id)
    for name in new_badges:
        await add_activity(uid, "badge", f"earned the {name} badge", badge=name)
        await notify(uid, "badge", None, f"You earned the {name} badge!", "/badges")
    if new_level != old_level:
        await add_activity(uid, "level", f"reached the {new_level} level")
    if streak == 3 and event_type != "streak_3":
        await award(uid, f"streak-3-{today}-{uid}", "streak_3", 30, badges=[])
    if event_type not in ("streak_3", "badge"):
        await evaluate(uid)
        _profile_cache.pop(uid, None)
    return True
