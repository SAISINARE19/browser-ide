"""Clerk session verification + the app's own user profile (role lives in MongoDB)."""

import os
import time

import requests
from fastapi import Depends, HTTPException
from starlette.concurrency import run_in_threadpool

from clerk_auth import require_user
from lib.store import get

_profile_cache: dict[str, tuple[float, dict]] = {}
PROFILE_TTL = 60


async def current_claims(user: dict = Depends(require_user)) -> dict:
    return {"uid": user["user_id"], **user["claims"]}


def _fetch_clerk_user(uid: str) -> dict:
    r = requests.get(
        f"https://api.clerk.com/v1/users/{uid}",
        timeout=10,
        headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "learntrace-app"},
    )
    r.raise_for_status()
    data = r.json()
    primary = data.get("primary_email_address_id")
    emails = data.get("email_addresses") or []
    email = next((e["email_address"] for e in emails if e.get("id") == primary), emails[0]["email_address"] if emails else "")
    name = " ".join(p for p in (data.get("first_name"), data.get("last_name")) if p).strip()
    return {"email": email, "name": name, "picture": data.get("image_url") if data.get("has_image") else None}


async def clerk_identity(uid: str) -> dict:
    try:
        return await run_in_threadpool(_fetch_clerk_user, uid)
    except requests.RequestException:
        raise HTTPException(status_code=503, detail="We couldn't reach the sign-in service. Please try again in a moment.")


def cache_profile(uid: str, profile: dict) -> None:
    _profile_cache[uid] = (time.time(), profile)


async def current_profile(claims: dict = Depends(current_claims)) -> dict:
    uid = claims["uid"]
    cached = _profile_cache.get(uid)
    if cached and time.time() - cached[0] < PROFILE_TTL:
        return cached[1]
    user = await get("users", uid)
    if not user:
        raise HTTPException(status_code=404, detail="profile_missing")
    profile = {**user, "uid": uid}
    cache_profile(uid, profile)
    return profile


def _require(role: str):
    async def dependency(profile: dict = Depends(current_profile)) -> dict:
        if profile.get("role") != role:
            raise HTTPException(status_code=403, detail=f"This area is only for {role}s.")
        return profile

    return dependency


require_student = _require("student")
require_teacher = _require("teacher")
