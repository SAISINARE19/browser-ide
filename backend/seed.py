"""Idempotent seed: Data Structures starter topics + questions (MongoDB).

Runs automatically at backend startup when there are no topics yet; also runnable by hand:
    cd /app/backend && python seed.py
Topics start unowned (teacherId "") and the first teacher who signs up takes them over.
"""

import asyncio

from lib.learning import utcnow
from lib.store import get, invalidate_topics, set_doc
from seed_data import SUBJECT, TOPICS


async def seed_topics() -> int:
    now = utcnow()
    created = 0
    for t in TOPICS:
        if await get("topics", t["id"]):
            continue
        await set_doc("topics", t["id"], {
            "title": t["title"],
            "subject": SUBJECT,
            "teacherId": "",
            "videoId": t["videoId"],
            "durationSec": float(t["durationSec"]),
            "prerequisites": t["prerequisites"],
            "keyPoints": t["keyPoints"],
            "order": t["order"],
            "updatedAt": now,
        })
        for i, question in enumerate(t["questions"], start=1):
            await set_doc("questions", f"{t['id']}-q{i}", {**question, "topicId": t["id"], "generated": False, "createdAt": now})
        created += 1
    invalidate_topics()
    return created


if __name__ == "__main__":
    print(f"Seeded {asyncio.run(seed_topics())} new topics.")
