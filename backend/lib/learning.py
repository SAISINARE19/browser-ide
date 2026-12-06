"""Pure learning logic: watch ranges, unlocks, weak prerequisites, signals, basic checking."""

import re
from datetime import datetime, timezone

PLACEHOLDER_PREFIX = "PLACEHOLDER_"
PASS_PERCENT = 80.0
QUESTIONS_PER_TEST = 5
MAX_RETRIES = 3
TIME_LIMIT_SEC = 15 * 60
NOT_STARTED = "not started"
WARNING_LIMIT = 3
WARNING_TYPES = {"tab_switch", "window_blur", "fullscreen_exit", "camera_off", "no_face", "multiple_faces", "paste_attempt"}
RANK = {"red": 0, "yellow": 1, NOT_STARTED: 2, "green": 3}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def is_placeholder(video_id: str | None) -> bool:
    return not video_id or str(video_id).startswith(PLACEHOLDER_PREFIX)


# ---------- watch ranges ----------

def merge_ranges(ranges: list[dict]) -> list[dict]:
    spans = sorted(
        [float(r["start"]), float(r["end"])] for r in ranges if float(r["end"]) > float(r["start"])
    )
    merged: list[list[float]] = []
    for start, end in spans:
        if merged and start <= merged[-1][1] + 0.75:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return [{"start": round(s, 2), "end": round(e, 2)} for s, e in merged]


def covered_seconds(ranges: list[dict]) -> float:
    return sum(r["end"] - r["start"] for r in ranges)


def percent_watched(ranges: list[dict], duration: float | None) -> float:
    if not duration or duration <= 0:
        return 0.0
    return round(min(100.0, covered_seconds(ranges) / duration * 100), 1)


# ---------- map + unlocks ----------

def states_by_topic(km_docs: list[dict]) -> dict[str, str]:
    return {d["topicId"]: d.get("state", NOT_STARTED) for d in km_docs}


def is_unlocked(topic: dict, mastered: set[str], topics_by_id: dict[str, dict]) -> bool:
    prereqs = [p for p in topic.get("prerequisites", []) if p in topics_by_id]
    return not prereqs or topic["id"] in mastered or any(p in mastered for p in prereqs)


def weak_prerequisite_id(topic: dict, states: dict[str, str], topics_by_id: dict[str, dict]) -> str | None:
    """For a yellow/red topic: the direct prerequisite with the lowest state (red, yellow, grey)."""
    if states.get(topic["id"], NOT_STARTED) not in ("yellow", "red"):
        return None
    prereqs = [p for p in topic.get("prerequisites", []) if p in topics_by_id]
    if not prereqs:
        return None
    weakest = min(prereqs, key=lambda p: (RANK[states.get(p, NOT_STARTED)], topics_by_id[p].get("order", 0)))
    return None if states.get(weakest, NOT_STARTED) == "green" else weakest


# ---------- scoring ----------

def signal_for(mcq_pct: float, conclusion_score: float) -> tuple[int, str]:
    score = round(0.6 * mcq_pct + 0.4 * conclusion_score)
    if score >= 75 and mcq_pct >= 60 and conclusion_score >= 50:
        return score, "green"
    if score < 45:
        return score, "red"
    return score, "yellow"


def illusion_reasons(mcq_pct: float, conclusion_score: float) -> list[str]:
    if mcq_pct >= 80 and conclusion_score < 50:
        return ["Your multiple-choice score was high, but the written conclusion was too weak or generic to show the same understanding."]
    return []


STOPWORDS = set(
    "the a an and or of to in on for is are be by with as at it its this that from into than then so "
    "each any all can must when which while because only also more most every same other such their "
    "they them there these those using used use time like have has does not no but way just your you".split()
)


def _stems(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9]+", text.lower())
    return {w[:6] for w in words if len(w) >= 3 and w not in STOPWORDS}


def keyword_grade(conclusion: str, key_points: list[dict]) -> tuple[int, list[str], list[str]]:
    """Basic checking: a key point counts as covered when ~40% of its keywords appear."""
    if not key_points:
        return 0, [], []
    answer = _stems(conclusion)
    covered, missed = [], []
    for kp in key_points:
        words = _stems(kp["text"])
        hit = len(words & answer) / max(1, len(words))
        (covered if hit >= 0.4 else missed).append(kp["id"])
    length_factor = min(1.0, len(conclusion.split()) / 25)
    score = round(len(covered) / len(key_points) * 100 * (0.5 + 0.5 * length_factor))
    return score, covered, missed


def fallback_explanation(missed: list[dict], signal: str) -> str:
    if not missed:
        return "Good work — review the questions you got wrong and try again."
    lines = []
    for kp in missed:
        line = f"• {kp['text']}"
        if signal == "red" and kp.get("example"):
            line += f" Example: {kp['example']}"
        lines.append(line)
    intro = "Let's go over the ideas you missed, one at a time:" if signal == "red" else "Review these points:"
    return intro + "\n" + "\n".join(lines)
