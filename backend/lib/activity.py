"""Activity feed, usernames, class membership and profile visibility."""

import re

from lib.db import db
from lib.learning import utcnow
from lib.store import get, get_many, new_id, set_doc, update_doc, where, where_in


async def notify(uid: str, kind: str, actor: str | None, text: str, link: str | None = None, doc_id: str | None = None) -> None:
    if actor == uid:
        return
    await set_doc("notifications", doc_id or new_id(), {"uid": uid, "type": kind, "actor": actor, "text": text, "link": link, "read": False, "createdAt": utcnow()})


async def add_activity(uid: str, kind: str, text: str, **extra) -> None:
    await set_doc("activity", new_id(), {"uid": uid, "type": kind, "text": text, "kudos": {}, "createdAt": utcnow(), **extra})


def _slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:24] or "learner"


async def ensure_username(user: dict) -> str:
    if user.get("username"):
        return user["username"]
    uname = f"{_slug(user.get('name', ''))}-{user['id'][-4:].lower()}"
    await update_doc("users", user["id"], {"username": uname})
    user["username"] = uname
    return uname


async def class_teacher_ids(uid: str, role: str) -> set[str]:
    if role == "teacher":
        return {uid}
    return {e["teacherId"] for e in await where("enrollments", "uid", uid) if e.get("teacherId")}


async def class_member_ids(uid: str, role: str) -> set[str]:
    """Everyone sharing a class with this user (students of the same teacher, plus that teacher)."""
    teachers = await class_teacher_ids(uid, role)
    if not teachers:
        return set()
    students = {e["uid"] for e in await where_in("enrollments", "teacherId", list(teachers))}
    return students | teachers


async def visible_users(viewer_uid: str, role: str) -> dict[str, dict]:
    """Users whose community content the viewer may see: class members (not private) + public profiles + self."""
    members = await class_member_ids(viewer_uid, role)
    users = {u["id"]: u for u in await get_many("users", list(members | {viewer_uid}))}
    for u in await where("users", "visibility", "public"):
        users[u["id"]] = u
    viewer_test = is_test_account(users.get(viewer_uid, {}))
    own_students = {e["uid"] for e in await where("enrollments", "teacherId", viewer_uid)} if role == "teacher" else set()
    return {
        uid: u for uid, u in users.items()
        if uid == viewer_uid
        or ((u.get("visibility", "class") != "private" or uid in own_students) and (viewer_test or not is_test_account(u)))
    }


def is_test_account(u: dict) -> bool:
    """Automated QA accounts stay out of real users' community lists."""
    return "+clerk_test@" in (u.get("email") or "")


async def relation(viewer: dict, target: dict) -> str | None:
    """How the viewer may see the target's profile; 'limited' = name card only, None = hidden."""
    if viewer["uid"] == target["id"]:
        return "self"
    vis = target.get("visibility", "class")
    if viewer.get("role") == "teacher" and target.get("role") == "student":
        if viewer["uid"] in await class_teacher_ids(target["id"], "student"):
            return "teacher"
    if vis == "private":
        return None
    if target["id"] in await class_member_ids(viewer["uid"], viewer.get("role", "student")):
        return "classmate"
    return "public" if vis == "public" else "limited"


def card(u: dict) -> dict:
    return {
        "uid": u["id"],
        "username": u.get("username") or "",
        "name": u.get("name", "Student"),
        "photoURL": u.get("photoURL"),
        "role": u.get("role", "student"),
        "level": u.get("level", "Beginner"),
        "xp": int(u.get("xp", 0)),
        "streak": int(u.get("streak", 0)),
        "badgeCount": len(u.get("badges", [])),
        "equipped": u.get("equipped") or {},
    }


async def activity_view(docs: list[dict], viewer_uid: str, users: dict[str, dict]) -> list[dict]:
    out = []
    for a in docs:
        u = users.get(a["uid"])
        if not u:
            continue
        if not u.get("username"):
            await ensure_username(u)
        kudos = a.get("kudos") or {}
        counts: dict[str, int] = {}
        for emoji in kudos.values():
            counts[emoji] = counts.get(emoji, 0) + 1
        out.append({
            "id": a["id"],
            "type": a.get("type"),
            "text": a.get("text", ""),
            "badge": a.get("badge"),
            "createdAt": a.get("createdAt"),
            "user": card(u),
            "kudos": counts,
            "myKudos": kudos.get(viewer_uid),
        })
    return out


async def recent_activity(uids: list[str], limit: int = 20) -> list[dict]:
    if not uids:
        return []
    cursor = db.activity.find({"uid": {"$in": uids}}).sort("createdAt", -1).limit(limit)
    return [{**d, "id": str(d.pop("_id"))} async for d in cursor]
