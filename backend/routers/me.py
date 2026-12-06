from fastapi import APIRouter, Depends

from lib.auth import cache_profile, clerk_identity, current_claims, current_profile
from lib.db import db
from lib.activity import ensure_username
from lib.store import db_configured, get, set_doc, update_doc, where
from lib.learning import utcnow
from models.learntrace import Health, Profile, ProfileCreate

router = APIRouter()


@router.get("/health", response_model=Health)
async def health():
    # Public on purpose: the frontend pings it to show "Waking up server" on cold starts.
    return Health(status="ok", database=db_configured())


@router.get("/me", response_model=Profile)
async def me(profile: dict = Depends(current_profile)):
    return Profile(**profile)


@router.get("/me/identity")
async def identity(claims: dict = Depends(current_claims)):
    """Name/email from the sign-in account, to prefill the finish-setup form."""
    ident = await clerk_identity(claims["uid"])
    return {"name": ident["name"], "email": ident["email"]}


async def _claim_unowned_topics(teacher_uid: str) -> None:
    """The seeded starter topics belong to no one until the first teacher joins."""
    for topic in await where("topics", "teacherId", ""):
        await update_doc("topics", topic["id"], {"teacherId": teacher_uid})
    await db.enrollments.update_many({"teacherId": ""}, {"$set": {"teacherId": teacher_uid}})
    await db.attempts.update_many({"teacherId": ""}, {"$set": {"teacherId": teacher_uid}})
    await db.integrityFlags.update_many({"teacherId": ""}, {"$set": {"teacherId": teacher_uid}})
    from lib.store import invalidate_topics

    invalidate_topics()


@router.post("/me/profile", response_model=Profile)
async def create_profile(body: ProfileCreate, claims: dict = Depends(current_claims)):
    uid = claims["uid"]
    existing = await get("users", uid)
    if existing:  # the role is fixed once chosen
        return Profile(**{**existing, "uid": uid})
    ident = await clerk_identity(uid)
    doc = {
        "name": body.name.strip(),
        "email": ident["email"],
        "role": body.role,
        "createdAt": utcnow(),
        "photoURL": ident["picture"],
        "xp": 0,
        "level": "Beginner",
        "streak": 0,
        "lastActiveDate": None,
        "badges": [],
    }
    await set_doc("users", uid, doc)
    await ensure_username({**doc, "id": uid})
    if body.role == "teacher":
        await _claim_unowned_topics(uid)
    cache_profile(uid, {**doc, "uid": uid})
    return Profile(uid=uid, **doc)
