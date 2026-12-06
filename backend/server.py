import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from clerk_auth import clerk_router  # noqa: E402
from lib.db import client, ensure_indexes  # noqa: E402
from routers import community, me, student, teacher, tests  # noqa: E402
from seed import seed_topics  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

app = FastAPI(title="LearnTrace AI API")
api_router = APIRouter(prefix="/api")


@api_router.get("/")
async def root():
    return {"message": "LearnTrace AI API"}


api_router.include_router(me.router)
api_router.include_router(student.router)
api_router.include_router(tests.router)
api_router.include_router(teacher.router)
api_router.include_router(community.router)


@app.on_event("startup")
async def startup():
    await ensure_indexes()
    created = await seed_topics()
    if created:
        logger.info("Seeded %s starter topics", created)
    from lib.activity import ensure_username
    from lib.db import db

    async for doc in db.users.find({"username": {"$exists": False}}):
        await ensure_username({**doc, "id": str(doc["_id"])})


@app.on_event("shutdown")
async def shutdown():
    client.close()


app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o.strip()],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(clerk_router)  # /api/clerk/config and /api/__clerk/*
# Include the router in the main app — keep this the last statement.
app.include_router(api_router)
