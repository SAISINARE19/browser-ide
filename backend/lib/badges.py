"""Badge catalog, progress evaluation and rarity. Badges are stored on users.badges by name."""

from datetime import datetime

from lib.db import db
from lib.learning import aware, utcnow
from lib.store import ArrayUnion, get, update_doc, where

# kind "event": granted by a specific moment (teacher approval, perfect test); others are counted.
CATALOG: list[dict] = [
    {"name": "First Signal", "desc": "Finish your first test", "icon": "Radio", "kind": "count", "metric": "submitted", "target": 1},
    {"name": "First Topic", "desc": "Get your first topic approved by your teacher", "icon": "BookCheck", "kind": "event", "target": 1},
    {"name": "Fast Learner", "desc": "Topic approved on your first attempt", "icon": "Zap", "kind": "event", "target": 1},
    {"name": "Perfect Score", "desc": "Score 100% on the multiple-choice part", "icon": "Target", "kind": "event", "target": 1},
    {"name": "Deep Thinker", "desc": "Write 3 conclusions the AI rates 80% or higher", "icon": "Brain", "kind": "count", "metric": "deep", "target": 3},
    {"name": "Comeback", "desc": "Turn a retry into an approved topic", "icon": "RefreshCcw", "kind": "event", "target": 1},
    {"name": "No Warnings", "desc": "Get a topic approved with zero integrity warnings", "icon": "ShieldCheck", "kind": "event", "target": 1},
    {"name": "Honest Learner", "desc": "Finish 5 tests with zero integrity warnings", "icon": "BadgeCheck", "kind": "count", "metric": "honest", "target": 5},
    {"name": "Map Maker", "desc": "Understand 5 topics (green signal)", "icon": "Map", "kind": "count", "metric": "green", "target": 5},
    {"name": "Explorer", "desc": "Enroll in 5 different topics", "icon": "Compass", "kind": "count", "metric": "enrolled", "target": 5},
    {"name": "Daily Discoverer", "desc": "Finish 5 daily discovery quizzes", "icon": "Sparkles", "kind": "count", "metric": "daily", "target": 5},
    {"name": "Social Butterfly", "desc": "Follow 3 classmates", "icon": "Users", "kind": "count", "metric": "following", "target": 3},
    {"name": "Crowd Favorite", "desc": "Receive 10 kudos from classmates", "icon": "Heart", "kind": "count", "metric": "kudos", "target": 10},
    {"name": "7-Day Streak", "desc": "Learn 7 days in a row", "icon": "Flame", "kind": "count", "metric": "streak", "target": 7},
    {"name": "30-Day Streak", "desc": "Learn 30 days in a row", "icon": "Flame", "kind": "count", "metric": "streak", "target": 30},
    {"name": "100-Day Streak", "desc": "Learn 100 days in a row", "icon": "Crown", "kind": "count", "metric": "streak", "target": 100},
]
SEASON_TARGET = 3


def season(now: datetime | None = None) -> dict:
    now = now or utcnow()
    label = now.strftime("%B %Y")
    nxt = now.replace(year=now.year + 1, month=1, day=1) if now.month == 12 else now.replace(month=now.month + 1, day=1)
    return {
        "name": f"{label} Champion",
        "desc": f"Understand {SEASON_TARGET} topics during {label}",
        "icon": "Trophy",
        "kind": "count",
        "metric": "season",
        "target": SEASON_TARGET,
        "seasonal": True,
        "endsAt": nxt.replace(hour=0, minute=0, second=0, microsecond=0),
    }


def catalog() -> list[dict]:
    return [*CATALOG, season()]


async def metrics(uid: str) -> dict:
    user = await get("users", uid) or {}
    attempts = await where("attempts", "uid", uid)
    done = [a for a in attempts if a.get("status") in ("submitted", "reviewed", "completed")]
    kms = await where("knowledgeMap", "uid", uid)
    month_start = utcnow().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    green = [k for k in kms if k.get("state") == "green"]
    return {
        "submitted": len(done),
        "deep": sum(1 for a in done if float(a.get("conclusionScore") or 0) >= 80),
        "honest": sum(1 for a in done if int(a.get("warningCount", 0)) == 0),
        "green": len(green),
        "season": sum(1 for k in green if (aware(k.get("updatedAt")) or month_start.replace(year=2000)) >= month_start),
        "enrolled": await db.enrollments.count_documents({"uid": uid}),
        "daily": await db.dailyAnswers.count_documents({"uid": uid}),
        "following": await db.follows.count_documents({"follower": uid}),
        "kudos": int(user.get("kudosReceived", 0)),
        "streak": max(int(user.get("streak", 0)), int(user.get("bestStreak", 0))),
    }


async def evaluate(uid: str) -> list[str]:
    """Grant every counted badge whose target is reached; returns newly earned names."""
    user = await get("users", uid)
    if not user or user.get("role") != "student":
        return []
    owned = set(user.get("badges", []))
    m = await metrics(uid)
    new = [b["name"] for b in catalog() if b["kind"] == "count" and b["name"] not in owned and m[b["metric"]] >= b["target"]]
    if new:
        await update_doc("users", uid, {"badges": ArrayUnion(new)})
        from lib.activity import add_activity, notify
        from lib.auth import _profile_cache

        _profile_cache.pop(uid, None)  # /api/me must reflect new badges right away (unlock overlay)

        for name in new:
            await add_activity(uid, "badge", f"earned the {name} badge", badge=name)
            await notify(uid, "badge", None, f"You earned the {name} badge!", "/badges")
    return new


async def ownership() -> tuple[dict[str, int], int]:
    total = await db.users.count_documents({"role": "student"})
    rows = db.users.aggregate([{"$match": {"role": "student"}}, {"$unwind": "$badges"}, {"$group": {"_id": "$badges", "n": {"$sum": 1}}}])
    return {r["_id"]: r["n"] async for r in rows}, total


def rarity(owners: int, total: int) -> tuple[str, float]:
    pct = round(owners / total * 100, 1) if total else 0.0
    tier = "Legendary" if pct <= 5 else "Epic" if pct <= 20 else "Rare" if pct <= 50 else "Common"
    return tier, pct


def describe(names: list[str], counts: dict[str, int], total: int) -> list[dict]:
    by_name = {b["name"]: b for b in catalog()}
    out = []
    for name in names:
        b = by_name.get(name) or {"name": name, "desc": "Special badge", "icon": "Award"}
        tier, pct = rarity(counts.get(name, 0), total)
        out.append({"name": name, "desc": b["desc"], "icon": b["icon"], "rarity": tier, "ownedPct": pct, "seasonal": bool(b.get("seasonal") or name.endswith("Champion"))})
    return out
