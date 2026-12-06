import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Play, RotateCcw, VideoOff } from "lucide-react";
import { apiPost } from "@/lib/api";
import { coveredSeconds, formatClock, mergeRanges } from "@/lib/format";
import type { ProgressUpdate, VideoProgress, WatchedRange } from "@/lib/types";
import { YT_STATE, loadYouTubeApi, safe, ytErrorMessage, type YTPlayer } from "@/lib/youtube";
import WatchProgressBar from "./WatchProgressBar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Props {
  topicId: string;
  videoId: string;
  durationSec: number | null;
  initial: VideoProgress | null;
  onSaved: (progress: VideoProgress) => void;
}

/**
 * In-app YouTube player that counts verified video-position movement from 0.5x through 2x.
 * Forward seeks are detected by comparing video movement with wall-clock time × playback rate.
 * Saves every 5s while playing, on pause/end, and on page hide/close (keepalive).
 */
export default function VideoPlayer({ topicId, videoId, durationSec, initial, onSaved }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const pending = useRef<{ segments: WatchedRange[]; media: number }>({ segments: [], media: 0 });
  const sample = useRef<{ video: number; wall: number } | null>(null);
  const lastSavedPos = useRef(initial?.lastPosition ?? 0);
  const saving = useRef(false);
  const onSavedRef = useRef(onSaved);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<number>(YT_STATE.UNSTARTED);
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(durationSec);
  const [ranges, setRanges] = useState<WatchedRange[]>(initial?.watchedRanges ?? []);
  const [speed, setSpeed] = useState("1");

  useEffect(() => {
    onSavedRef.current = onSaved;
  });

  const flush = useCallback(
    async (keepalive = false) => {
      const p = playerRef.current;
      if (!p) return;
      const pos = safe(() => p.getCurrentTime(), 0);
      const { segments, media } = pending.current;
      if (!segments.length && media < 0.5 && Math.abs(pos - lastSavedPos.current) < 2) return;
      if (saving.current && !keepalive) return;
      pending.current = { segments: [], media: 0 };
      const body: ProgressUpdate = {
        segments: mergeRanges(segments),
        mediaSeconds: Math.round(media * 10) / 10,
        lastPosition: Math.max(0, pos),
        duration: safe(() => p.getDuration(), 0) || undefined,
      };
      saving.current = true;
      try {
        const saved = await apiPost<VideoProgress>(`/student/topics/${topicId}/progress`, body, { keepalive });
        lastSavedPos.current = pos;
        setRanges(mergeRanges([...saved.watchedRanges, ...pending.current.segments]));
        onSavedRef.current(saved);
      } catch {
        // keep the unsaved time and retry on the next save
        pending.current.segments.push(...segments);
        pending.current.media += media;
      } finally {
        saving.current = false;
      }
    },
    [topicId],
  );

  // Create the player.
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setError(null);
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;
        const mount = document.createElement("div");
        hostRef.current.replaceChildren(mount);
        const resumeAt = initial?.lastPosition ?? 0;
        const total = durationSec ?? 0;
        const start = resumeAt > 3 && (!total || resumeAt < total - 5) ? Math.floor(resumeAt) : 0;
        playerRef.current = new YT.Player(mount, {
          videoId,
          host: "https://www.youtube-nocookie.com",
          width: "100%",
          height: "100%",
          playerVars: {
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            playsinline: 1,
            fs: 0,
            start,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              setReady(true);
              const d = safe(() => e.target.getDuration(), 0);
              if (d > 0) setDuration(d);
            },
            onStateChange: (e) => {
              setState(e.data);
              if (e.data !== YT_STATE.PLAYING) sample.current = null;
              if (e.data === YT_STATE.PAUSED || e.data === YT_STATE.ENDED) void flush();
              const d = safe(() => e.target.getDuration(), 0);
              if (d > 0) setDuration(d);
            },
            onPlaybackRateChange: () => {
              sample.current = null;
            },
            onError: (e) => setError(ytErrorMessage(e.data)),
          },
        });
      })
      .catch((err: Error) => setError(err.message));
    return () => {
      cancelled = true;
      void flush(true);
      safe(() => playerRef.current?.destroy(), undefined);
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  // Count verified media-position movement at any allowed speed; forward seeks never match elapsed × rate.
  useEffect(() => {
    if (!ready) return;
    const tick = window.setInterval(() => {
      const p = playerRef.current;
      if (!p || safe(() => p.getPlayerState(), -1) !== YT_STATE.PLAYING) {
        sample.current = null;
        return;
      }
      const t = safe(() => p.getCurrentTime(), 0);
      const now = performance.now();
      const rate = safe(() => p.getPlaybackRate(), 1);
      const prev = sample.current;
      if (prev) {
        const dv = t - prev.video;
        const dw = (now - prev.wall) / 1000;
        const expected = dw * rate;
        if (rate >= 0.5 && rate <= 2 && dv > 0 && Math.abs(dv - expected) < Math.max(0.8, expected * 0.45)) {
          const seg = { start: prev.video, end: t };
          pending.current.segments.push(seg);
          pending.current.media += dv;
          setRanges((r) => mergeRanges([...r, seg]));
        }
      }
      sample.current = { video: t, wall: now };
    }, 1000);
    const saver = window.setInterval(() => {
      if (safe(() => playerRef.current?.getPlayerState() ?? -1, -1) === YT_STATE.PLAYING) void flush();
    }, 5000);
    const onHidden = () => {
      if (document.visibilityState === "hidden") void flush(true);
    };
    const onLeave = () => void flush(true);
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(saver);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [ready, flush]);

  const percent = duration ? Math.min(100, (coveredSeconds(ranges) / duration) * 100) : (initial?.percentWatched ?? 0);
  const showOverlay =
    ready && !error && (state === YT_STATE.UNSTARTED || state === YT_STATE.CUED || state === YT_STATE.PAUSED || state === YT_STATE.ENDED);
  const resumeLabel =
    state === YT_STATE.ENDED ? "Replay" : (initial?.lastPosition ?? 0) > 3 && state !== YT_STATE.PAUSED
      ? `Resume from ${formatClock(initial?.lastPosition ?? 0)}`
      : state === YT_STATE.PAUSED ? "Continue watching" : "Play video";

  const play = () => {
    const p = playerRef.current;
    if (!p) return;
    if (state === YT_STATE.ENDED) safe(() => p.seekTo(0, true), undefined);
    safe(() => p.playVideo(), undefined);
  };

  return (
    <div className="flex flex-col gap-4" data-testid="video-player">
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-slate-200 bg-black shadow-2xl">
        <div ref={hostRef} className="absolute inset-0 [&>iframe]:h-full [&>iframe]:w-full" />
        {!ready && !error && (
          <div className="absolute inset-0 grid place-items-center bg-slate-100" data-testid="video-loading">
            <Loader2 className="size-6 animate-spin text-brand-deep" />
          </div>
        )}
        {error && (
          <div className="absolute inset-0 grid place-items-center bg-slate-100 p-6 text-center" data-testid="video-error">
            <div>
              <VideoOff className="mx-auto size-8 text-red-600" />
              <p className="mt-3 max-w-sm text-sm text-slate-700">{error}</p>
              <p className="mt-1 text-xs text-slate-500">Ask your teacher to replace the video link.</p>
            </div>
          </div>
        )}
        {showOverlay && (
          // Covers YouTube's pause/end screens so related videos and external links never show.
          <div className="absolute inset-0 grid place-items-center bg-gradient-to-t from-black via-black/80 to-black/60 backdrop-blur-[2px]" data-testid="video-overlay">
            <button
              type="button"
              onClick={play}
              className="group flex flex-col items-center gap-3"
              data-testid="video-play-button"
            >
              <span className="grid size-16 place-items-center rounded-full bg-brand text-ink shadow-[0_0_30px_rgba(245,158,11,0.35)] transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
                {state === YT_STATE.ENDED ? <RotateCcw className="size-7" /> : <Play className="ml-1 size-7 fill-current" />}
              </span>
              <span className="text-sm font-medium text-white">{resumeLabel}</span>
            </button>
          </div>
        )}
      </div>
      <WatchProgressBar ranges={ranges} duration={duration} percent={percent} />
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-slate-800">Playback speed</p>
          <p className="text-xs text-slate-500">Progress follows the video position, even at 2×.</p>
        </div>
        <Select value={speed} onValueChange={(value) => {
          setSpeed(value);
          safe(() => playerRef.current?.setPlaybackRate(Number(value)), undefined);
          sample.current = null;
        }}>
          <SelectTrigger className="w-24" data-testid="video-speed-selector"><SelectValue>{(value: string) => `${value}×`}</SelectValue></SelectTrigger>
          <SelectContent>
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => <SelectItem key={rate} value={String(rate)} data-testid={`video-speed-${rate}`}>{rate}×</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
