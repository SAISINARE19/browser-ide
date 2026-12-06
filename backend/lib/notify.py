"""Teacher alert emails (Emergent managed email).

Recipients always come from the teacher's Firestore profile, never from a request; every interpolated
value is escaped (G4). Sends run as background tasks so a mail problem never blocks a student.
"""

import logging
import os
from datetime import datetime
from html import escape

from emailer import EMAIL_FROM_NAME, send_email
from lib.store import get

logger = logging.getLogger(__name__)


def _app_link(path: str) -> str | None:
    """Only link when the app's own public https URL is configured (G3); otherwise give directions."""
    base = (os.environ.get("PUBLIC_APP_URL") or "").strip().rstrip("/")
    return f"{base}{path}" if base.startswith("https://") else None


def _layout(title: str, body_html: str, cta_path: str, cta_label: str) -> str:
    link = _app_link(cta_path)
    if link:
        cta = (
            f'<p style="margin:24px 0"><a href="{escape(link)}" style="background:#F59E0B;color:#0F172A;'
            f'padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">{escape(cta_label)}</a></p>'
        )
    else:
        cta = (
            f'<p style="margin:24px 0;color:#475569">Open {escape(EMAIL_FROM_NAME)} and go to your '
            f"Teacher dashboard to follow up.</p>"
        )
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FBFBF9;padding:24px 0">'
        '<tr><td align="center">'
        '<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#FFFFFF;'
        'border:1px solid #E2E8F0;border-radius:16px;font-family:Arial,Helvetica,sans-serif;color:#0F172A">'
        '<tr><td style="padding:28px 32px">'
        f'<p style="margin:0 0 8px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#B45309;'
        f'font-weight:bold">{escape(EMAIL_FROM_NAME)} &middot; Teacher alert</p>'
        f'<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">{escape(title)}</h1>'
        f"{body_html}{cta}"
        f'<p style="margin:24px 0 0;font-size:12px;color:#64748B">Sent by {escape(EMAIL_FROM_NAME)} because a '
        "student in your class needs your attention. We never ask for your password by email.</p>"
        "</td></tr></table></td></tr></table>"
    )


def _p(text_html: str) -> str:
    return f'<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#334155">{text_html}</p>'


async def _send(teacher_id: str, subject: str, html: str, key: str) -> None:
    try:
        teacher = await get("users", teacher_id) if teacher_id else None
        to = ((teacher or {}).get("email") or "").strip()
        if not to or (teacher or {}).get("role") != "teacher":
            return
        await send_email(to=[to], subject=subject, html=html, idempotency_key=key)
        logger.info("Teacher alert sent: %s", key)
    except Exception as exc:  # never let an alert failure surface to the student
        logger.warning("Teacher alert not sent (%s): %s", key, getattr(exc, "detail", exc))


async def alert_alt_request(teacher_id: str, student_name: str, topic_title: str, enrollment_id: str, requested_at: datetime) -> None:
    body = _p(
        f"<strong>{escape(student_name)}</strong> did not consent to camera monitoring for "
        f"<strong>{escape(topic_title)}</strong> and is asking you to approve a no-camera version of the test."
    ) + _p("The student can't take this test until you approve or decline the request.")
    html = _layout(f"{student_name} asked for a no-camera test", body, "/teacher?tab=requests", "Review the request")
    await _send(
        teacher_id,
        f"No-camera test request: {student_name} · {topic_title}",
        html,
        f"alt-{enrollment_id}-{int(requested_at.timestamp())}",
    )


async def alert_stuck(teacher_id: str, student_uid: str, student_name: str, topic_title: str, attempt_id: str, weak_title: str | None) -> None:
    hint = (
        f"The weakest prerequisite is <strong>{escape(weak_title)}</strong>, so the app has asked the student to revise it first."
        if weak_title
        else "The app has asked the student to rewatch the video before testing again."
    )
    body = _p(
        f"<strong>{escape(student_name)}</strong> has not understood <strong>{escape(topic_title)}</strong> "
        "after 3 retests, so their retry count was reset."
    ) + _p(hint) + _p("A short conversation or an extra example could help them get unstuck.")
    html = _layout(f"{student_name} is stuck on {topic_title}", body, f"/teacher/students/{student_uid}", "Open the student report")
    await _send(teacher_id, f"Needs extra help: {student_name} · {topic_title}", html, f"stuck-{attempt_id}")


async def alert_terminated(teacher_id: str, student_uid: str, student_name: str, topic_title: str, attempt_id: str) -> None:
    body = _p(
        f"<strong>{escape(student_name)}</strong>'s test on <strong>{escape(topic_title)}</strong> ended after "
        "the third integrity violation. The attempt was not scored red."
    ) + _p("Review the violation log, then choose Allow retake or Keep terminated.")
    html = _layout(f"{student_name}'s test was terminated", body, "/teacher?tab=reviews", "Review the attempt")
    await _send(teacher_id, f"Test terminated: {student_name} · {topic_title}", html, f"terminated-{attempt_id}")
