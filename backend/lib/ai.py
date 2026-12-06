"""Gemini-powered rubric grading, missed-point explanations and retest question generation."""

import json

from lib.gemini import GeminiUnavailable, generate_json

GRADE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "conclusionScore": {"type": "INTEGER"},
        "coveredKeyPointIds": {"type": "ARRAY", "items": {"type": "STRING"}},
        "missedKeyPointIds": {"type": "ARRAY", "items": {"type": "STRING"}},
        "feedback": {"type": "STRING"},
    },
    "required": ["conclusionScore", "coveredKeyPointIds", "missedKeyPointIds", "feedback"],
}

EXPLAIN_SCHEMA = {
    "type": "OBJECT",
    "properties": {"explanation": {"type": "STRING"}},
    "required": ["explanation"],
}

QUESTIONS_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "questions": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "text": {"type": "STRING"},
                    "options": {"type": "ARRAY", "items": {"type": "STRING"}},
                    "correctIndex": {"type": "INTEGER"},
                    "difficulty": {"type": "STRING", "enum": ["easy", "medium", "hard"]},
                    "keyPointId": {"type": "STRING"},
                },
                "required": ["text", "options", "correctIndex", "difficulty", "keyPointId"],
            },
        }
    },
    "required": ["questions"],
}


def _rubric(key_points: list[dict]) -> str:
    return "\n".join(f"- {kp['id']}: {kp['text']}" for kp in key_points)


async def grade(topic: dict, answer_results: list[dict], conclusion: str) -> dict:
    key_points = topic.get("keyPoints", [])
    mcq_lines = "\n".join(
        f"- Q: {a['text']} | student chose: {a['selectedText'] or 'no answer'} | "
        f"{'correct' if a['correct'] else 'WRONG'}"
        for a in answer_results
    )
    prompt = f"""You are a strict but fair teacher checking whether a student truly understands "{topic['title']}" ({topic.get('subject', '')}).

Rubric (key points, id: text):
{_rubric(key_points)}

Multiple-choice results:
{mcq_lines}

Student's conclusion written in their own words:
\"\"\"{conclusion.strip() or '(empty)'}\"\"\"

Score ONLY the written conclusion from 0 to 100 against the rubric: credit correct explanations of key points in the student's own words; give little credit for vague, copied-looking, off-topic or incorrect statements; an empty conclusion scores 0.
Return coveredKeyPointIds (points explained correctly) and missedKeyPointIds (points missing or wrong), using only the ids above.
feedback: 2 short sentences addressed to the student ("you"), naming what they understood and what is missing."""
    data = await generate_json(prompt, GRADE_SCHEMA, temperature=0.1)
    valid = {kp["id"] for kp in key_points}
    try:
        score = max(0, min(100, int(data["conclusionScore"])))
    except (KeyError, TypeError, ValueError):
        raise GeminiUnavailable("bad grade payload")
    return {
        "conclusionScore": score,
        "covered": [i for i in data.get("coveredKeyPointIds", []) if i in valid],
        "missed": [i for i in data.get("missedKeyPointIds", []) if i in valid],
        "feedback": str(data.get("feedback", "")).strip()[:800],
    }


async def explain(topic: dict, missed: list[dict], signal: str, wrong_questions: list[str]) -> str:
    style = (
        "The student did NOT understand (red). Use very simple words, short sentences, and give one concrete everyday example for each point."
        if signal == "red"
        else "The student partly understood (yellow). Be concise: 1-2 clear sentences per point."
    )
    prompt = f"""You are a friendly tutor. A student studying "{topic['title']}" missed these key points:
{json.dumps([kp['text'] for kp in missed])}
Questions they got wrong: {json.dumps(wrong_questions)}
{style}
Explain ONLY the missed points, addressed to the student ("you"). Use one bullet ("• ") per point, under 160 words total, plain text, no markdown headings."""
    data = await generate_json(prompt, EXPLAIN_SCHEMA, temperature=0.4)
    text = str(data.get("explanation", "")).strip()
    if not text:
        raise GeminiUnavailable("empty explanation")
    return text[:2000]


async def generate_questions(topic: dict, count: int, focus_ids: list[str], avoid_texts: list[str]) -> list[dict]:
    key_points = topic.get("keyPoints", [])
    if not key_points:
        raise GeminiUnavailable("topic has no key points")
    focus = [kp["text"] for kp in key_points if kp["id"] in focus_ids]
    prompt = f"""Write {count} NEW multiple-choice questions that test real understanding (not memorisation) of "{topic['title']}" ({topic.get('subject', '')}).
Key points (id: text):
{_rubric(key_points)}
{('Focus especially on: ' + json.dumps(focus)) if focus else ''}
Do not repeat or paraphrase these existing questions: {json.dumps(avoid_texts[-40:])}
Each question: exactly 4 options, exactly one correct, correctIndex 0-3, a difficulty, and keyPointId set to the id of the key point it tests."""
    data = await generate_json(prompt, QUESTIONS_SCHEMA, temperature=0.7, timeout=30)
    valid = {kp["id"] for kp in key_points}
    out = []
    for q in data.get("questions", []):
        options = [str(o).strip() for o in q.get("options", []) if str(o).strip()]
        idx = q.get("correctIndex")
        if len(options) != 4 or not isinstance(idx, int) or not 0 <= idx < 4 or not str(q.get("text", "")).strip():
            continue
        out.append(
            {
                "text": str(q["text"]).strip(),
                "options": options,
                "correctIndex": idx,
                "difficulty": q.get("difficulty") if q.get("difficulty") in ("easy", "medium", "hard") else "medium",
                "keyPointId": q.get("keyPointId") if q.get("keyPointId") in valid else key_points[0]["id"],
            }
        )
    if not out:
        raise GeminiUnavailable("no valid questions generated")
    return out[:count]
