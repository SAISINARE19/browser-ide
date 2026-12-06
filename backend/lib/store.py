"""Thin async document helpers over MongoDB (string `_id` = document id, exposed as `id`)."""

import asyncio
import time
import uuid
from typing import Any

from pymongo import ReturnDocument

from lib.db import db


class Delete:
    """Sentinel: remove the field on update."""


DELETE = Delete()


class ArrayUnion:
    def __init__(self, values: list):
        self.values = list(values)


class Increment:
    def __init__(self, amount: int | float):
        self.amount = amount


def _to(doc: dict | None) -> dict | None:
    if doc is None:
        return None
    data = dict(doc)
    data["id"] = str(data.pop("_id"))
    return data


def _ops(data: dict, merge: bool) -> dict:
    sets, unset, add, inc = {}, {}, {}, {}
    for key, value in data.items():
        if isinstance(value, Delete):
            unset[key] = ""
        elif isinstance(value, ArrayUnion):
            add[key] = {"$each": value.values}
        elif isinstance(value, Increment):
            inc[key] = value.amount
        else:
            sets[key] = value
    ops: dict = {}
    if sets:
        ops["$set"] = sets
    if unset:
        ops["$unset"] = unset
    if add:
        ops["$addToSet"] = add
    if inc:
        ops["$inc"] = inc
    return ops


def db_configured() -> bool:
    return True


def new_id(col: str = "") -> str:
    return uuid.uuid4().hex[:20]


async def get(col: str, doc_id: str) -> dict | None:
    return _to(await db[col].find_one({"_id": doc_id}))


async def get_many(col: str, ids: list[str]) -> list[dict]:
    ids = [i for i in dict.fromkeys(ids) if i]
    if not ids:
        return []
    found = {d["id"]: d for d in [_to(x) async for x in db[col].find({"_id": {"$in": ids}})]}
    return [found[i] for i in ids if i in found]


_OPS = {"==": "$eq", "!=": "$ne", "<": "$lt", "<=": "$lte", ">": "$gt", ">=": "$gte", "in": "$in"}


async def where(col: str, field: str, value: Any, op: str = "==") -> list[dict]:
    key = "_id" if field == "id" else field
    return [_to(d) async for d in db[col].find({key: {_OPS[op]: value}})]


async def where_in(col: str, field: str, values: list[Any]) -> list[dict]:
    values = list(dict.fromkeys(values))
    if not values:
        return []
    return await where(col, field, values, "in")


async def set_doc(col: str, doc_id: str, data: dict, merge: bool = False) -> None:
    if merge:
        ops = _ops(data, True)
        if ops:
            await db[col].update_one({"_id": doc_id}, ops, upsert=True)
        return
    clean = {k: v for k, v in data.items() if not isinstance(v, (Delete, ArrayUnion, Increment))}
    await db[col].replace_one({"_id": doc_id}, clean, upsert=True)


async def update_doc(col: str, doc_id: str, data: dict) -> None:
    ops = _ops(data, False)
    if ops:
        await db[col].update_one({"_id": doc_id}, ops)


async def find_update(col: str, query: dict, data: dict) -> dict | None:
    """Atomic conditional update; returns the updated doc or None when nothing matched."""
    doc = await db[col].find_one_and_update(query, _ops(data, False), return_document=ReturnDocument.AFTER)
    return _to(doc)


async def insert_new(col: str, doc_id: str, data: dict) -> bool:
    """Insert only if the id is new (idempotency); returns False for a duplicate."""
    res = await db[col].update_one({"_id": doc_id}, {"$setOnInsert": data}, upsert=True)
    return res.upserted_id is not None


class Batch:
    def __init__(self):
        self._writes: list = []

    def set(self, col: str, doc_id: str, data: dict, merge: bool = False) -> None:
        self._writes.append(set_doc(col, doc_id, data, merge))

    def update(self, col: str, doc_id: str, data: dict) -> None:
        self._writes.append(update_doc(col, doc_id, data))

    async def commit(self) -> None:
        await asyncio.gather(*self._writes)


# Topics are read on almost every request and change rarely: keep a short cache.
_topics_cache: dict[str, Any] = {"at": 0.0, "data": None}


async def all_topics(force: bool = False) -> list[dict]:
    fresh = time.time() - _topics_cache["at"] < 30
    if not force and _topics_cache["data"] is not None and fresh:
        return _topics_cache["data"]
    data = [_to(d) async for d in db.topics.find({})]
    data.sort(key=lambda t: (t.get("subject", ""), t.get("order", 0), t.get("title", "")))
    _topics_cache.update(at=time.time(), data=data)
    return data


def invalidate_topics() -> None:
    _topics_cache["data"] = None
