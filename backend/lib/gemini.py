"""Gemini via the Emergent universal key (EMERGENT_LLM_KEY), JSON output only.

Any failure — missing key, timeout, provider error, malformed JSON — raises
GeminiUnavailable so callers can fall back to keyword-based "basic checking".
"""

import asyncio
import json
import logging
import os
import re
import uuid

from emergentintegrations.llm.chat import LlmChat, UserMessage

logger = logging.getLogger(__name__)


class GeminiUnavailable(Exception):
    pass


def _models() -> list[str]:
    primary = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash")
    backup = os.environ.get("GEMINI_FALLBACK_MODEL", "gemini-3-flash-preview")
    return list(dict.fromkeys([m for m in (primary, backup) if m]))


def _parse(text: str) -> dict:
    text = text.strip()
    fence = re.search(r"```(?:json)?\s*(.*?)```", text, re.S)
    if fence:
        text = fence.group(1).strip()
    start, end = text.find("{"), text.rfind("}")
    return json.loads(text[start : end + 1] if start >= 0 else text)


async def generate_json(prompt: str, schema: dict, temperature: float = 0.2, timeout: float = 20) -> dict:
    key = os.environ.get("EMERGENT_LLM_KEY", "").strip()
    if not key:
        raise GeminiUnavailable("EMERGENT_LLM_KEY is not set")
    full = (
        f"{prompt}\n\nRespond with ONLY a single JSON object (no markdown, no prose) that matches this JSON schema:\n"
        f"{json.dumps(schema)}"
    )
    last_error = "unknown"
    for model in _models():
        try:
            chat = (
                LlmChat(api_key=key, session_id=str(uuid.uuid4()), system_message="You return strict JSON only.")
                .with_model("gemini", model)
                .with_params(temperature=temperature)
            )
            text = await asyncio.wait_for(chat.send_message(UserMessage(text=full)), timeout=timeout + 15)
            return _parse(str(text))
        except Exception as exc:  # provider/timeout/parse errors all fall back
            last_error = f"{model}: {type(exc).__name__}"
    logger.warning("Gemini unavailable (%s) - using basic checking", last_error)
    raise GeminiUnavailable(last_error)
