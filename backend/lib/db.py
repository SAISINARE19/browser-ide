"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url, tz_aware=True)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)


def _idx(*fields: str) -> list[IndexModel]:
    return [IndexModel([(f, 1)], name=f"{f}_1") for f in fields]


# One entry per collection: every field a route filters on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "enrollments": _idx("uid", "teacherId"),
    "attempts": _idx("uid", "teacherId"),
    "integrityFlags": _idx("uid", "teacherId", "attemptId"),
    "questions": _idx("topicId"),
    "knowledgeMap": _idx("uid"),
    "videoProgress": _idx("uid"),
    "rewardEvents": _idx("uid", "createdAt"),
    "users": _idx("username", "visibility", "role"),
    "activity": _idx("uid", "createdAt"),
    "follows": _idx("follower", "followee"),
    "dailyAnswers": _idx("uid"),
    "notifications": _idx("uid", "createdAt"),
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
