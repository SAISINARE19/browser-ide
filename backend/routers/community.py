"""Explore, badges, public profiles, follows, kudos, XP shop, daily discovery and Hall of Fame."""

import asyncio
import hashlib
import random
from collections import Counter, defaultdict
from datetime import timedelta
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from lib import badges as B
import re

from lib.activity import activity_view, card, class_member_ids, ensure_username, is_test_account, notify, recent_activity, relation, visible_users
from lib.auth import _profile_cache, current_profile, require_student
from lib.db import db
from lib.gemini import GeminiUnavailable, generate_json
from lib.learning import aware, is_unlocked, states_by_topic, utcnow
from lib.rewards import award
from lib.store import DELETE as B_DELETE, ArrayUnion, Increment, all_topics, find_update, get, get_many, insert_new, set_doc, update_doc, where, where_in
from lib.views import build_map

router = APIRouter(prefix="/community")

SECTIONS = ["stats", "badges", "topics", "activity", "certificates"]
KUDOS = ["clap", "fire", "star", "heart"]
SHOP: list[dict] = [
    {"id": "theme-sunrise", "slot": "theme", "name": "Sunrise", "price": 0, "preview": "linear-gradient(135deg,#FDBA74,#F97316)"},
    {"id": "theme-ocean", "slot": "theme", "name": "Ocean", "price": 80, "preview": "linear-gradient(135deg,#67E8F9,#2563EB)"},
    {"id": "theme-forest", "slot": "theme", "name": "Forest", "price": 80, "preview": "linear-gradient(135deg,#86EFAC,#15803D)"},
    {"id": "theme-candy", "slot": "theme", "name": "Candy", "price": 120, "preview": "linear-gradient(135deg,#F9A8D4,#A855F7)"},
    {"id": "theme-galaxy", "slot": "theme", "name": "Galaxy", "price": 150, "preview": "linear-gradient(135deg,#312E81,#0F172A)"},
    {"id": "frame-none", "slot": "frame", "name": "No frame", "price": 0},
    {"id": "frame-gold", "slot": "frame", "name": "Gold ring", "price": 100},
    {"id": "frame-sparkle", "slot": "frame", "name": "Sparkle ring", "price": 150},
    {"id": "frame-flame", "slot": "frame", "name": "Flame ring", "price": 200},
    {"id": "outfit-none", "slot": "outfit", "name": "Just Byte", "price": 0},
    {"id": "outfit-cap", "slot": "outfit", "name": "Graduation cap", "price": 60},
    {"id": "outfit-headphones", "slot": "outfit", "name": "Headphones", "price": 90},
    {"id": "outfit-wizard", "slot": "outfit", "name": "Wizard hat", "price": 180},
    {"id": "outfit-crown", "slot": "outfit", "name": "Crown", "price": 250},
]
SHOP_BY_ID = {i["id"]: i for i in SHOP}
FREE = {i["id"] for i in SHOP if i["price"] == 0}
DEFAULT_EQUIP = {"theme": "theme-sunrise", "frame": "frame-none", "outfit": "outfit-none"}


def _balance(u: dict) -> int:
    return int(u.get("xp", 0)) - int(u.get("xpSpent", 0))


def _equipped(u: dict) -> dict:
    return {**DEFAULT_EQUIP, **(u.get("equipped") or {})}


async def _me(profile: dict) -> dict:
    user = await get("users", profile["uid"])
    if not user:
        raise HTTPException(status_code=404, detail="profile_missing")
    await ensure_username(user)
    return user


# ---------- my profile settings ----------

class ProfileSettings(BaseModel):
    bio: Optional[str] = Field(default=None, max_length=160)
    visibility: Optional[Literal["class", "public", "private"]] = None
    hiddenSections: Optional[list[str]] = None
    pinnedBadges: Optional[list[str]] = Field(default=None, max_length=3)
    equipped: Optional[dict[str, str]] = None


def _settings(u: dict) -> dict:
    return {
        "username": u.get("username"),
        "bio": u.get("bio", ""),
        "visibility": u.get("visibility", "class"),
        "hiddenSections": u.get("hiddenSections", []),
        "pinnedBadges": u.get("pinnedBadges", []),
        "equipped": _equipped(u),
        "owned": sorted(FREE | set(u.get("owned", []))),
        "balance": _balance(u),
    }


@router.get("/me")
async def my_settings(profile: dict = Depends(current_profile)):
    return _settings(await _me(profile))


@router.patch("/me")
async def update_settings(body: ProfileSettings, profile: dict = Depends(current_profile)):
    user = await _me(profile)
    upd: dict = {}
    if body.bio is not None:
        upd["bio"] = body.bio.strip()
    if body.visibility:
        upd["visibility"] = body.visibility
    if body.hiddenSections is not None:
        upd["hiddenSections"] = [s for s in body.hiddenSections if s in SECTIONS]
    if body.pinnedBadges is not None:
        upd["pinnedBadges"] = [b for b in body.pinnedBadges if b in user.get("badges", [])][:3]
    if body.equipped:
        owned = FREE | set(user.get("owned", []))
        for slot, item in body.equipped.items():
            if slot not in DEFAULT_EQUIP or item not in owned or SHOP_BY_ID[item]["slot"] != slot:
                raise HTTPException(status_code=400, detail="You don't own that item yet.")
            upd[f"equipped.{slot}"] = item
    if upd:
        await update_doc("users", user["id"], upd)
        _profile_cache.pop(user["id"], None)
    return _settings(await get("users", user["id"]))


# ---------- badges ----------

@router.get("/badges")
async def badge_collection(profile: dict = Depends(current_profile)):
    uid = profile["uid"]
    if profile.get("role") == "student":
        await B.evaluate(uid)
    user = await get("users", uid) or {}
    owned = set(user.get("badges", []))
    m = await B.metrics(uid)
    counts, total = await B.ownership()
    out = []
    for b in B.catalog():
        tier, pct = B.rarity(counts.get(b["name"], 0), total)
        current = 1 if b["name"] in owned and b["kind"] == "event" else m.get(b.get("metric", ""), 0)
        out.append({
            "name": b["name"], "desc": b["desc"], "icon": b["icon"], "rarity": tier, "ownedPct": pct,
            "owned": b["name"] in owned, "progress": min(current, b["target"]), "target": b["target"],
            "seasonal": bool(b.get("seasonal")), "endsAt": b.get("endsAt"),
        })
    return {"badges": out, "season": B.season()}


# ---------- profiles ----------

def _heatmap(events: list[dict], days: int = 182) -> list[dict]:
    today = utcnow().date()
    counts = Counter((aware(e.get("createdAt")) or utcnow()).date().isoformat() for e in events)
    return [{"date": (today - timedelta(days=i)).isoformat(), "count": counts.get((today - timedelta(days=i)).isoformat(), 0)} for i in range(days - 1, -1, -1)]


async def _student_sections(u: dict, rel: str, viewer_uid: str) -> dict:
    uid = u["id"]
    topics = await all_topics()
    kms, enrolls, events, acts, attempts = await asyncio.gather(
        where("knowledgeMap", "uid", uid), where("enrollments", "uid", uid), where("rewardEvents", "uid", uid),
        recent_activity([uid], 12), where("attempts", "uid", uid),
    )
    states = states_by_topic(kms)
    completed = {e["topicId"]: e for e in enrolls if e.get("status") in ("completed", "mastered")}
    subjects: dict[str, dict] = {}
    for t in topics:
        s = subjects.setdefault(t.get("subject", "General"), {"subject": t.get("subject", "General"), "understood": 0, "total": 0})
        s["total"] += 1
        s["understood"] += 1 if states.get(t["id"]) == "green" else 0
    understood = [{"id": t["id"], "title": t["title"], "subject": t.get("subject", "")} for t in topics if states.get(t["id"]) == "green"]
    certificates = []
    for s in subjects.values():
        subj_topics = [t for t in topics if t.get("subject", "General") == s["subject"]]
        if subj_topics and all(t["id"] in completed for t in subj_topics):
            issued = max((aware(completed[t["id"]].get("completedAt")) for t in subj_topics if completed[t["id"]].get("completedAt")), default=None)
            certificates.append({"subject": s["subject"], "topics": len(subj_topics), "issuedAt": issued})
    counts, total = await B.ownership()
    out = {
        "subjects": list(subjects.values()),
        "understoodTopics": understood,
        "badges": B.describe(u.get("badges", []), counts, total),
        "pinnedBadges": B.describe([b for b in u.get("pinnedBadges", []) if b in u.get("badges", [])], counts, total),
        "heatmap": _heatmap(events),
        "certificates": certificates,
        "activity": await activity_view(acts, viewer_uid, {uid: u}),
    }
    if rel == "teacher":
        done = [a for a in attempts if a.get("status") in ("submitted", "reviewed", "completed")]
        out["teacherInsights"] = {
            "attempts": len(done),
            "avgScore": round(sum(int(a.get("score", 0)) for a in done) / len(done)) if done else None,
            "warnings": sum(int(a.get("warningCount", 0)) for a in attempts),
            "needsHelp": [t["title"] for t in topics if any(e.get("needsHelp") and e["topicId"] == t["id"] for e in enrolls)],
            "lastActive": u.get("lastActiveDate"),
        }
    return out


@router.get("/profiles/{username}")
async def public_profile(username: str, profile: dict = Depends(current_profile)):
    found = await where("users", "username", username)
    if not found and username == "me":
        found = [await _me(profile)]
    if not found:
        raise HTTPException(status_code=404, detail="We couldn't find that learner.")
    target = found[0]
    rel = await relation(profile, target)
    if rel is None:
        raise HTTPException(status_code=403, detail="This profile is private.")
    hidden = set(target.get("hiddenSections", [])) if rel not in ("self", "teacher") else set()
    if rel == "limited":
        hidden = set(SECTIONS)
    followers, following, is_following = await asyncio.gather(
        db.follows.count_documents({"followee": target["id"]}),
        db.follows.count_documents({"follower": target["id"]}),
        db.follows.count_documents({"_id": f"{profile['uid']}_{target['id']}"}),
    )
    base = {
        **card(target),
        "bio": target.get("bio", ""),
        "joinedAt": target.get("createdAt"),
        "bestStreak": max(int(target.get("bestStreak", 0)), int(target.get("streak", 0))),
        "kudosReceived": int(target.get("kudosReceived", 0)),
        "visibility": target.get("visibility", "class"),
        "equipped": _equipped(target),
        "relation": rel,
        "followers": followers,
        "following": following,
        "isFollowing": bool(is_following),
        "hiddenSections": sorted(hidden) if rel == "self" else [],
    }
    if rel == "self":
        base["hiddenSections"] = target.get("hiddenSections", [])
    if rel == "limited":
        base.update(xp=None, level=target.get("level"), streak=None, bestStreak=None, joinedAt=None)
        return {**base, "subjects": None, "understoodTopics": None, "badges": None, "pinnedBadges": None,
                "heatmap": None, "certificates": None, "activity": None, "limited": True}
    if target.get("role") == "teacher":
        topics = await all_topics()
        base["teacherTopics"] = sum(1 for t in topics if t.get("teacherId") == target["id"])
        return base
    sections = await _student_sections(target, rel, profile["uid"])
    if "stats" in hidden:
        base.update(xp=None, level=None, streak=None, bestStreak=None)
    for key, section in (("badges", "badges"), ("pinnedBadges", "badges"), ("subjects", "topics"), ("understoodTopics", "topics"),
                         ("heatmap", "activity"), ("activity", "activity"), ("certificates", "certificates")):
        if section in hidden:
            sections[key] = None
    return {**base, **sections}


@router.get("/people")
async def people(q: str = "", profile: dict = Depends(current_profile)):
    """Directory of learners the viewer may open: class members (not private) + public profiles."""
    uid = profile["uid"]
    users = await visible_users(uid, profile.get("role", "student"))
    members = await class_member_ids(uid, profile.get("role", "student"))
    following = {f["followee"] for f in await where("follows", "follower", uid)}
    followers = {f["follower"] for f in await where("follows", "followee", uid)}
    needle = q.strip().lower().lstrip("@")
    pool = dict(users)
    related = (following | followers) - set(pool)
    viewer_test = is_test_account(users.get(uid, {}))
    for u in await get_many("users", list(related)):
        if (u.get("visibility", "class") != "private" or u["id"] in followers) and (viewer_test or not is_test_account(u)):
            pool[u["id"]] = u
    if len(needle) >= 2:
        pat = re.escape(needle)
        found = await db.users.find({
            "visibility": {"$ne": "private"},
            "$or": [{"username": {"$regex": pat, "$options": "i"}}, {"name": {"$regex": pat, "$options": "i"}}],
        }).limit(30).to_list(30)
        for d in found:
            if viewer_test or not is_test_account(d):
                pool.setdefault(str(d["_id"]), {**d, "id": str(d.pop("_id"))})
    out = []
    for u in pool.values():
        if u["id"] == uid:
            continue
        await ensure_username(u)
        if needle and needle not in u.get("name", "").lower() and needle not in u["username"]:
            continue
        pinned = [b for b in u.get("pinnedBadges", []) if b in u.get("badges", [])]
        out.append({
            **card(u),
            "bio": u.get("bio", ""),
            "pinnedBadges": pinned if "badges" not in u.get("hiddenSections", []) else [],
            "classmate": u["id"] in members,
            "isPublic": u.get("visibility", "class") == "public",
            "limited": u["id"] not in users and u["id"] not in members,
            "isFollowing": u["id"] in following,
            "followsYou": u["id"] in followers,
        })
    out.sort(key=lambda c: (not c["isFollowing"], not c["classmate"], -c["xp"], c["name"].lower()))
    return out


# ---------- follows + kudos ----------

@router.post("/follow/{uid}")
async def follow(uid: str, profile: dict = Depends(current_profile)):
    if uid == profile["uid"]:
        raise HTTPException(status_code=400, detail="You can't follow yourself.")
    target = await get("users", uid)
    follows_me = bool(await db.follows.count_documents({"_id": f"{uid}_{profile['uid']}"}))
    if not target or (await relation(profile, target) is None and not follows_me):
        raise HTTPException(status_code=404, detail="We couldn't find that learner.")
    if await insert_new("follows", f"{profile['uid']}_{uid}", {"follower": profile["uid"], "followee": uid, "createdAt": utcnow()}):
        me = await get("users", profile["uid"]) or {}
        back = await db.follows.count_documents({"_id": f"{uid}_{profile['uid']}"})
        await notify(uid, "follow", profile["uid"], "followed you back" if back else "started following you", f"/u/{me.get('username', '')}", doc_id=f"follow_{profile['uid']}_{uid}")
    await B.evaluate(profile["uid"])
    return {"following": True}


@router.delete("/follow/{uid}")
async def unfollow(uid: str, profile: dict = Depends(current_profile)):
    await db.follows.delete_one({"_id": f"{profile['uid']}_{uid}"})
    return {"following": False}


class KudosBody(BaseModel):
    emoji: Literal["clap", "fire", "star", "heart"]


@router.post("/activity/{activity_id}/kudos")
async def kudos(activity_id: str, body: KudosBody, profile: dict = Depends(current_profile)):
    act = await get("activity", activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Activity not found.")
    owner = await get("users", act["uid"])
    if not owner or await relation(profile, owner) in (None, "limited"):
        raise HTTPException(status_code=404, detail="Activity not found.")
    if act["uid"] == profile["uid"]:
        raise HTTPException(status_code=400, detail="You can't send kudos to yourself.")
    key = f"kudos.{profile['uid']}"
    previous = (act.get("kudos") or {}).get(profile["uid"])
    if previous == body.emoji:
        await update_doc("activity", activity_id, {key: B_DELETE})
        await update_doc("users", act["uid"], {"kudosReceived": Increment(-1)})
        mine = None
    else:
        await update_doc("activity", activity_id, {key: body.emoji})
        if previous is None:
            await update_doc("users", act["uid"], {"kudosReceived": Increment(1)})
            await notify(act["uid"], "kudos", profile["uid"], f"sent you kudos for: {act.get('text', '')}", "/explore")
            await B.evaluate(act["uid"])
        mine = body.emoji
    fresh = await get("activity", activity_id) or act
    counts = Counter((fresh.get("kudos") or {}).values())
    return {"kudos": dict(counts), "myKudos": mine}



# ---------- XP shop ----------

@router.get("/shop")
async def shop(profile: dict = Depends(current_profile)):
    user = await _me(profile)
    owned = FREE | set(user.get("owned", []))
    eq = _equipped(user)
    return {
        "balance": _balance(user),
        "items": [{**i, "owned": i["id"] in owned, "equipped": eq.get(i["slot"]) == i["id"]} for i in SHOP],
    }


@router.post("/shop/{item_id}/buy")
async def buy(item_id: str, profile: dict = Depends(require_student)):
    item = SHOP_BY_ID.get(item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found.")
    if item["price"] == 0:
        return await shop(profile)
    query = {
        "_id": profile["uid"],
        "owned": {"$ne": item_id},
        "$expr": {"$gte": [{"$subtract": ["$xp", {"$ifNull": ["$xpSpent", 0]}]}, item["price"]]},
    }
    done = await find_update("users", query, {"xpSpent": Increment(item["price"]), "owned": ArrayUnion([item_id])})
    if not done:
        user = await get("users", profile["uid"]) or {}
        if item_id in user.get("owned", []):
            raise HTTPException(status_code=409, detail="You already own this.")
        raise HTTPException(status_code=400, detail=f"You need {item['price'] - _balance(user)} more XP for this.")
    await update_doc("users", profile["uid"], {f"equipped.{item['slot']}": item_id})
    _profile_cache.pop(profile["uid"], None)
    return await shop(profile)


# ---------- daily discovery ----------

QUIZ_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "fact": {"type": "STRING"},
        "questions": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "text": {"type": "STRING"},
                    "options": {"type": "ARRAY", "items": {"type": "STRING"}},
                    "correctIndex": {"type": "INTEGER"},
                    "explanation": {"type": "STRING"},
                },
                "required": ["text", "options", "correctIndex", "explanation"],
            },
        },
    },
    "required": ["fact", "questions"],
}


def _valid_quiz(data: dict) -> bool:
    qs = data.get("questions") or []
    return bool(data.get("fact")) and len(qs) >= 3 and all(
        len(q.get("options", [])) == 4 and 0 <= int(q.get("correctIndex", -1)) < 4 for q in qs[:3]
    )


async def _daily_quiz() -> dict:
    today = utcnow().date().isoformat()
    existing = await get("dailyQuiz", today)
    if existing:
        return existing
    topics = await all_topics()
    if not topics:
        raise HTTPException(status_code=404, detail="No topics yet.")
    topic = topics[int(hashlib.sha256(today.encode()).hexdigest(), 16) % len(topics)]
    points = "\n".join(f"- {kp['text']}" for kp in topic.get("keyPoints", []))
    doc: dict = {"date": today, "topicId": topic["id"], "topicTitle": topic["title"], "subject": topic.get("subject", "")}
    try:
        data = await generate_json(
            f"Create a fun daily discovery quiz for students about '{topic['title']}' ({topic.get('subject', '')}).\n"
            f"Key points:\n{points}\n"
            "Return: 'fact' = one surprising real-world use of this idea (max 2 sentences, everyday example), and "
            "'questions' = exactly 3 short multiple-choice questions, each with 4 options, the correctIndex (0-3) and a one-sentence explanation.",
            QUIZ_SCHEMA, temperature=0.7, timeout=25,
        )
        if not _valid_quiz(data):
            raise GeminiUnavailable("invalid quiz")
        doc.update(fact=data["fact"], questions=data["questions"][:3], source="ai")
    except GeminiUnavailable:
        bank = await where("questions", "topicId", topic["id"])
        random.Random(today).shuffle(bank)
        kps = topic.get("keyPoints", [])
        doc.update(
            fact=(kps[0].get("example") or kps[0]["text"]) if kps else f"Today's topic is {topic['title']}.",
            questions=[{"text": q["text"], "options": q["options"], "correctIndex": int(q["correctIndex"]), "explanation": ""} for q in bank[:3]],
            source="bank",
        )
    await insert_new("dailyQuiz", today, doc)
    return await get("dailyQuiz", today) or doc


def _public_quiz(quiz: dict) -> dict:
    return {
        "date": quiz["date"], "topicId": quiz["topicId"], "topicTitle": quiz["topicTitle"], "subject": quiz.get("subject", ""),
        "fact": quiz["fact"], "questions": [{"text": q["text"], "options": q["options"]} for q in quiz["questions"]],
    }


@router.get("/daily")
async def daily(profile: dict = Depends(current_profile)):
    quiz = await _daily_quiz()
    answer = await get("dailyAnswers", f"{profile['uid']}_{quiz['date']}")
    return {**_public_quiz(quiz), "result": answer.get("result") if answer else None}


class DailyAnswer(BaseModel):
    answers: list[int] = Field(min_length=1, max_length=5)


@router.post("/daily/answer")
async def answer_daily(body: DailyAnswer, profile: dict = Depends(require_student)):
    quiz = await _daily_quiz()
    doc_id = f"{profile['uid']}_{quiz['date']}"
    existing = await get("dailyAnswers", doc_id)
    if existing:
        return {**_public_quiz(quiz), "result": existing["result"]}
    review = []
    for i, q in enumerate(quiz["questions"]):
        chosen = body.answers[i] if i < len(body.answers) else -1
        review.append({"chosen": chosen, "correctIndex": int(q["correctIndex"]), "correct": chosen == int(q["correctIndex"]), "explanation": q.get("explanation", "")})
    correct = sum(1 for r in review if r["correct"])
    xp = 15 if correct >= 2 else 5
    result = {"correct": correct, "total": len(review), "xp": xp, "review": review}
    if await insert_new("dailyAnswers", doc_id, {"uid": profile["uid"], "date": quiz["date"], "result": result, "createdAt": utcnow()}):
        await award(profile["uid"], f"daily-{doc_id}", "daily_quiz", xp, quiz["topicId"])
    return {**_public_quiz(quiz), "result": result}


# ---------- explore ----------

def _paths(enrolls: list[dict], by_id: dict) -> list[dict]:
    per_user: dict[str, list] = defaultdict(list)
    for e in enrolls:
        if e.get("status") in ("completed", "mastered") and e.get("completedAt") and e["topicId"] in by_id:
            per_user[e["uid"]].append((aware(e["completedAt"]), e["topicId"]))
    pairs: Counter = Counter()
    starts: Counter = Counter()
    for seq in per_user.values():
        order = [tid for _, tid in sorted(seq)]
        if order:
            starts[order[0]] += 1
        pairs.update(zip(order, order[1:]))
    paths = []
    for start, n in starts.most_common(3):
        chain, cur = [start], start
        while len(chain) < 4:
            nxt = [(b, c) for (a, b), c in pairs.most_common() if a == cur and b not in chain]
            if not nxt:
                break
            cur = nxt[0][0]
            chain.append(cur)
        if len(chain) > 1:
            paths.append({"steps": [{"id": t, "title": by_id[t]["title"]} for t in chain], "learners": n, "suggested": False})
    if not paths:
        ordered = sorted(by_id.values(), key=lambda t: (t.get("subject", ""), t.get("order", 0)))
        if ordered:
            paths.append({"steps": [{"id": t["id"], "title": t["title"]} for t in ordered[:4]], "learners": 0, "suggested": True})
    return paths


@router.get("/explore")
async def explore(profile: dict = Depends(require_student)):
    uid = profile["uid"]
    now = utcnow()
    week_ago = now - timedelta(days=7)
    topics = await all_topics()
    by_id = {t["id"]: t for t in topics}
    my_enrolls, my_kms, all_enrolls, all_kms, users = await asyncio.gather(
        where("enrollments", "uid", uid), where("knowledgeMap", "uid", uid),
        where_in("enrollments", "topicId", list(by_id)), where_in("knowledgeMap", "topicId", list(by_id)),
        visible_users(uid, "student"),
    )
    states = states_by_topic(my_kms)
    enr = {e["topicId"]: e for e in my_enrolls}
    completed = {tid for tid, e in enr.items() if e.get("status") in ("completed", "mastered")}

    learners, trending, attempted, green = Counter(), Counter(), Counter(), Counter()
    for e in all_enrolls:
        learners[e["topicId"]] += 1
        if (aware(e.get("enrolledAt")) or now.replace(year=2000)) >= week_ago:
            trending[e["topicId"]] += 1
    for k in all_kms:
        if k.get("state") in ("green", "yellow", "red"):
            attempted[k["topicId"]] += 1
            green[k["topicId"]] += 1 if k["state"] == "green" else 0

    def topic_card(t: dict) -> dict:
        rate = round(green[t["id"]] / attempted[t["id"]] * 100) if attempted[t["id"]] else None
        updated = aware(t.get("createdAt") or t.get("updatedAt"))
        return {
            "id": t["id"], "title": t["title"], "subject": t.get("subject", ""), "durationSec": float(t.get("durationSec") or 0),
            "learners": learners[t["id"]], "trending": trending[t["id"]], "understoodRate": rate,
            "isNew": bool(updated and updated >= now - timedelta(days=14)),
            "state": states.get(t["id"], "not started"), "enrolled": t["id"] in enr,
            "unlocked": is_unlocked(t, completed, by_id), "xpReward": 70, "keyPointCount": len(t.get("keyPoints", [])),
            "videoId": t.get("videoId", ""),
        }

    cards = [topic_card(t) for t in topics]
    by_card = {c["id"]: c for c in cards}
    in_progress = sorted(
        [e for e in my_enrolls if e.get("status") not in ("completed", "mastered")],
        key=lambda e: aware(e.get("lastAttemptAt") or e.get("enrolledAt")) or now, reverse=True,
    )
    recommended = [
        c for c in cards
        if not c["enrolled"] and c["unlocked"]
        and all(states.get(p) == "green" or p in completed for p in by_id[c["id"]].get("prerequisites", []) if p in by_id)
    ][:4]
    weak = [by_card[tid] for tid, s in states.items() if s in ("yellow", "red") and tid in by_card][:4]
    toughest = sorted([c for c in cards if c["understoodRate"] is not None], key=lambda c: c["understoodRate"])[:4]
    most_understood = sorted([c for c in cards if c["understoodRate"] is not None], key=lambda c: -c["understoodRate"])[:4]

    # badges to chase
    await B.evaluate(uid)
    me = await get("users", uid) or {}
    owned = set(me.get("badges", []))
    m = await B.metrics(uid)
    counts, total = await B.ownership()
    chase = []
    for b in B.catalog():
        if b["name"] in owned:
            continue
        tier, pct = B.rarity(counts.get(b["name"], 0), total)
        cur = m.get(b.get("metric", ""), 0)
        chase.append({"name": b["name"], "desc": b["desc"], "icon": b["icon"], "rarity": tier, "ownedPct": pct,
                      "progress": min(cur, b["target"]), "target": b["target"], "seasonal": bool(b.get("seasonal"))})
    chase.sort(key=lambda b: (not b["seasonal"], -(b["progress"] / b["target"])))

    # community
    vis_ids = [u for u in users if u != uid]
    events = await db.rewardEvents.find({"uid": {"$in": list(users)}, "createdAt": {"$gte": week_ago}}).to_list(5000)
    week_xp = Counter()
    for ev in events:
        week_xp[ev["uid"]] += int(ev.get("xp", 0))
    explorers = []
    for u_id, xp in week_xp.most_common(5):
        u = users[u_id]
        await ensure_username(u)
        explorers.append({**card(u), "weekXp": xp})
    acts = await activity_view(await recent_activity(vis_ids, 15), uid, users)

    s = B.season()
    return {
        "forYou": {
            "continue": [by_card[e["topicId"]] for e in in_progress if e["topicId"] in by_card][:3],
            "recommended": recommended,
            "weakSpots": weak,
        },
        "topics": cards,
        "trending": sorted([c for c in cards if c["trending"]], key=lambda c: -c["trending"])[:4],
        "toughest": toughest,
        "mostUnderstood": most_understood,
        "newTopics": [c for c in cards if c["isNew"]][:4],
        "map": build_map(topics, states, completed).model_dump(),
        "badgesToChase": chase[:6],
        "season": {"name": s["name"], "desc": s["desc"], "progress": min(m["season"], s["target"]), "target": s["target"], "endsAt": s["endsAt"], "owned": s["name"] in owned},
        "topExplorers": explorers,
        "recentAchievements": acts,
        "learningPaths": _paths(all_enrolls, by_id),
    }


# ---------- hall of fame ----------

@router.get("/hall-of-fame")
async def hall_of_fame(profile: dict = Depends(current_profile)):
    users = {k: v for k, v in (await visible_users(profile["uid"], profile.get("role", "student"))).items() if v.get("role") == "student"}
    for u in users.values():
        await ensure_username(u)
    ids = list(users)
    week_ago = utcnow() - timedelta(days=7)
    events, kms = await asyncio.gather(
        db.rewardEvents.find({"uid": {"$in": ids}, "createdAt": {"$gte": week_ago}}).to_list(5000),
        where_in("knowledgeMap", "uid", ids),
    )
    week_xp, green = Counter(), Counter()
    for ev in events:
        week_xp[ev["uid"]] += int(ev.get("xp", 0))
    for k in kms:
        green[k["uid"]] += 1 if k.get("state") == "green" else 0
    counts, total = await B.ownership()
    rarest = []
    for u in users.values():
        owned = u.get("badges", [])
        if not owned:
            continue
        best = min(owned, key=lambda n: counts.get(n, 0))
        tier, pct = B.rarity(counts.get(best, 0), total)
        rarest.append({**card(u), "badge": best, "rarity": tier, "ownedPct": pct})
    rarest.sort(key=lambda r: r["ownedPct"])
    streaks = sorted(users.values(), key=lambda u: -max(int(u.get("streak", 0)), int(u.get("bestStreak", 0))))
    return {
        "topExplorers": [{**card(users[i]), "value": xp} for i, xp in week_xp.most_common(5)],
        "rarestBadges": rarest[:5],
        "longestStreaks": [{**card(u), "value": max(int(u.get("streak", 0)), int(u.get("bestStreak", 0)))} for u in streaks[:5] if max(int(u.get("streak", 0)), int(u.get("bestStreak", 0))) > 0],
        "mostUnderstood": [{**card(users[i]), "value": n} for i, n in green.most_common(5) if n > 0],
        "scope": "class" if await class_member_ids(profile["uid"], profile.get("role", "student")) else "public",
    }


# ---------- notifications ----------

@router.get("/notifications")
async def notifications(profile: dict = Depends(current_profile)):
    uid = profile["uid"]
    docs = await db.notifications.find({"uid": uid}).sort("createdAt", -1).limit(40).to_list(40)
    actors = {u["id"]: u for u in await get_many("users", list({d["actor"] for d in docs if d.get("actor")}))}
    following = {f["followee"] for f in await where("follows", "follower", uid)}
    viewer_test = is_test_account(await get("users", uid) or {})
    out = []
    for d in docs:
        actor = actors.get(d.get("actor") or "")
        if d.get("actor") and (not actor or (is_test_account(actor) and not viewer_test)):
            continue
        if actor:
            await ensure_username(actor)
        out.append({
            "id": str(d["_id"]), "type": d["type"], "text": d["text"], "link": d.get("link"), "read": d.get("read", False),
            "createdAt": d.get("createdAt"), "actor": card(actor) if actor else None,
            "isFollowingActor": bool(actor and actor["id"] in following),
        })
    return {"items": out, "unread": sum(1 for n in out if not n["read"])}


@router.post("/notifications/read")
async def mark_read(profile: dict = Depends(current_profile)):
    await db.notifications.update_many({"uid": profile["uid"], "read": False}, {"$set": {"read": True}})
    return {"unread": 0}
