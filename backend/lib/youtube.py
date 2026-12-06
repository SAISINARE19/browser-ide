"""YouTube link parsing + embeddability check (oEmbed: 401/403 = embedding disabled)."""

import re

import httpx

from models.learntrace import YoutubeCheck

ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
URL_RE = re.compile(r"(?:v=|/embed/|/shorts/|youtu\.be/|/live/|/v/)([A-Za-z0-9_-]{11})")


def parse_video_id(url: str) -> str | None:
    value = url.strip()
    if ID_RE.match(value):
        return value
    match = URL_RE.search(value)
    return match.group(1) if match else None


async def check_embeddable(url: str) -> YoutubeCheck:
    video_id = parse_video_id(url)
    if not video_id:
        return YoutubeCheck(embeddable=False, reason="That doesn't look like a YouTube video link.")
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            res = await client.get(
                "https://www.youtube.com/oembed",
                params={"url": f"https://www.youtube.com/watch?v={video_id}", "format": "json"},
            )
    except httpx.HTTPError:
        return YoutubeCheck(videoId=video_id, embeddable=False, reason="Couldn't reach YouTube to verify the video. Please try again.")
    if res.status_code == 200:
        return YoutubeCheck(videoId=video_id, embeddable=True, title=res.json().get("title"))
    if res.status_code in (401, 403):
        return YoutubeCheck(videoId=video_id, embeddable=False, reason="The owner has disabled embedding for this video.")
    return YoutubeCheck(videoId=video_id, embeddable=False, reason="Video not found, private, or removed.")
