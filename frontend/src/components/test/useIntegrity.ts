import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import type { FlagType } from "@/lib/types";

/** A suspicious event that has just started. One continuous event = one start + one end. */
export interface IntegrityStart {
  key: string;
  type: FlagType;
  startedAt: Date;
}

export interface IntegrityEnd {
  key: string;
  type: FlagType;
  durationSec: number;
}

export type FaceStatus = "loading" | "ok" | "no_face" | "multiple" | "unavailable";
/** Why the student is "away" from the test (all three pause the test and count as ONE warning). */
export type AwayReason = "tab_switch" | "window_blur" | "fullscreen_exit";

type Category = "away" | "camera_off" | "no_face" | "multiple_faces";

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// How long a condition must last before it becomes an event, and how long it must be gone before it ends.
const START_AFTER_MS = { no_face: 10000, multiple_faces: 1000 } as const;
const CLEAR_AFTER_MS = 1500;

type Landmark = { x: number; y: number; z: number };

// Head pose from landmark geometry: nose tip (1) vs outer eye corners (33, 263) and chin (152).
function isLookingAway(lm: Landmark[]): boolean {
  const nose = lm[1];
  const left = lm[33];
  const right = lm[263];
  const chin = lm[152];
  if (!nose || !left || !right) return false;
  const span = right.x - left.x;
  if (Math.abs(span) < 1e-3) return true;
  const yaw = (nose.x - left.x) / span;
  const eyeY = (left.y + right.y) / 2;
  const pitch = chin ? (nose.y - eyeY) / Math.max(1e-3, chin.y - eyeY) : 0.45;
  return yaw < 0.22 || yaw > 0.78 || pitch < 0.1 || pitch > 0.8;
}

function trackLive(stream: MediaStream | null): boolean {
  const track = stream?.getVideoTracks()[0];
  return !!track && track.readyState === "live" && track.enabled && !track.muted;
}

export const fullscreenSupported = (): boolean =>
  typeof document !== "undefined" && !!document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === "function";

/**
 * Integrity Mode, all on-device: camera state, leaving the test (tab, window, full screen) and MediaPipe face checks.
 * Only event type, start time and duration leave the browser (via onStart / onEnd). Video is never recorded.
 * Each continuous condition produces exactly one event, so it can never be counted as two warnings.
 */
export function useIntegrity({
  active,
  stream,
  videoRef,
  requireFullscreen,
  onStart,
  onEnd,
}: {
  active: boolean;
  stream: MediaStream | null;
  videoRef: RefObject<HTMLVideoElement | null>;
  requireFullscreen: boolean;
  onStart: (e: IntegrityStart) => void;
  onEnd: (e: IntegrityEnd) => void;
}) {
  const [cameraOn, setCameraOn] = useState(() => trackLive(stream));
  const [away, setAway] = useState<AwayReason | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(() => typeof document !== "undefined" && !!document.fullscreenElement);
  const [face, setFace] = useState<FaceStatus>("loading");
  const open = useRef<Partial<Record<Category, { key: string; type: FlagType; at: number }>>>({});
  const seen = useRef<Partial<Record<"no_face" | "multiple_faces", { since: number | null; clearSince: number | null }>>>({});
  const suppressUntil = useRef(0);
  const pausedRef = useRef(false);
  const seq = useRef(0);
  const cb = useRef({ onStart, onEnd });

  useEffect(() => {
    cb.current = { onStart, onEnd };
  });

  const openEvent = useCallback((cat: Category, type: FlagType, at = Date.now()) => {
    if (open.current[cat]) return false; // already inside this continuous event
    const key = `${cat}-${++seq.current}`;
    open.current[cat] = { key, type, at };
    cb.current.onStart({ key, type, startedAt: new Date(at) });
    return true;
  }, []);

  const closeEvent = useCallback((cat: Category) => {
    const ev = open.current[cat];
    if (!ev) return;
    delete open.current[cat];
    cb.current.onEnd({ key: ev.key, type: ev.type, durationSec: Math.max(0, (Date.now() - ev.at) / 1000) });
  }, []);

  const resetFace = useCallback(() => {
    (["no_face", "multiple_faces"] as const).forEach((c) => closeEvent(c));
    seen.current = {};
  }, [closeEvent]);

  const closeAll = useCallback(() => {
    (Object.keys(open.current) as Category[]).forEach(closeEvent);
    seen.current = {};
  }, [closeEvent]);

  const suppress = useCallback((ms: number) => {
    suppressUntil.current = Date.now() + ms;
  }, []);

  // ---- camera: track events + 1s polling + device changes (unplugged, blocked, taken by another app)
  useEffect(() => {
    if (!active) return;
    const track = stream?.getVideoTracks()[0];
    const check = () => {
      const on = trackLive(stream);
      setCameraOn(on);
      if (on) closeEvent("camera_off");
      else openEvent("camera_off", "camera_off");
    };
    check();
    const poll = window.setInterval(check, 1000);
    track?.addEventListener("ended", check);
    track?.addEventListener("mute", check);
    track?.addEventListener("unmute", check);
    navigator.mediaDevices?.addEventListener?.("devicechange", check);
    return () => {
      window.clearInterval(poll);
      track?.removeEventListener("ended", check);
      track?.removeEventListener("mute", check);
      track?.removeEventListener("unmute", check);
      navigator.mediaDevices?.removeEventListener?.("devicechange", check);
    };
  }, [active, stream, openEvent, closeEvent]);

  // ---- leaving the test: tab hidden, window blurred, full screen exited -> one "away" event until Resume
  useEffect(() => {
    if (!active) return;
    const leave = (reason: AwayReason) => {
      if (Date.now() < suppressUntil.current) return;
      if (openEvent("away", reason)) setAway(reason);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leave("tab_switch");
    };
    const onBlur = () => leave("window_blur");
    const onFullscreen = () => {
      const fs = !!document.fullscreenElement;
      setIsFullscreen(fs);
      if (!fs && requireFullscreen) leave("fullscreen_exit");
    };
    setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [active, requireFullscreen, openEvent]);

  /** Called from the Resume button (a user gesture). Returns false if the student still isn't back. */
  const resume = useCallback(async (): Promise<boolean> => {
    if (requireFullscreen && !document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        return false;
      }
    }
    if (document.visibilityState !== "visible") return false;
    setIsFullscreen(!!document.fullscreenElement);
    closeEvent("away");
    setAway(null);
    return true;
  }, [requireFullscreen, closeEvent]);

  const needsFullscreen = active && requireFullscreen && !isFullscreen && !away;
  const paused = active && (!!away || !cameraOn || needsFullscreen);

  // Face checks don't run while the test is paused (that time is already one event).
  useEffect(() => {
    pausedRef.current = paused;
    if (paused) resetFace();
  }, [paused, resetFace]);

  const evaluate = useCallback(
    (faces: Landmark[][]) => {
      if (pausedRef.current) return;
      const now = Date.now();
      const conditions = {
        no_face: faces.length === 0,
        multiple_faces: faces.length > 1,
      } as const;
      (Object.keys(conditions) as (keyof typeof conditions)[]).forEach((cat) => {
        const st = (seen.current[cat] ??= { since: null, clearSince: null });
        if (conditions[cat]) {
          st.clearSince = null;
          st.since ??= now;
          if (now - st.since >= START_AFTER_MS[cat]) openEvent(cat, cat, st.since);
        } else {
          st.since = null;
          if (open.current[cat]) {
            st.clearSince ??= now;
            if (now - st.clearSince >= CLEAR_AFTER_MS) {
              closeEvent(cat);
              st.clearSince = null;
            }
          }
        }
      });
      const status: FaceStatus = open.current.multiple_faces
        ? "multiple"
          : open.current.no_face
            ? "no_face"
            : "ok";
      setFace((prev) => (prev === status ? prev : status));
    },
    [openEvent, closeEvent],
  );

  // ---- MediaPipe Face Landmarker, ~4 checks per second, GPU with CPU fallback
  useEffect(() => {
    if (!active || !stream) return;
    let cancelled = false;
    let timer = 0;
    let landmarker: FaceLandmarker | null = null;
    setFace("loading");
    (async () => {
      try {
        const vision = await import("@mediapipe/tasks-vision");
        const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
        const make = (delegate: "GPU" | "CPU") =>
          vision.FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate },
            runningMode: "VIDEO",
            numFaces: 3,
          });
        const lm = await make("GPU").catch(() => make("CPU"));
        if (cancelled) {
          lm.close();
          return;
        }
        landmarker = lm;
        let lastTime = -1;
        const loop = () => {
          if (cancelled || !landmarker) return;
          const v = videoRef.current;
          if (v && v.readyState >= 2 && v.currentTime !== lastTime) {
            lastTime = v.currentTime;
            try {
              evaluate(landmarker.detectForVideo(v, performance.now()).faceLandmarks as Landmark[][]);
            } catch {
              // skip this frame
            }
          }
          timer = window.setTimeout(loop, 250);
        };
        loop();
      } catch {
        if (!cancelled) setFace("unavailable");
      }
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      landmarker?.close();
      landmarker = null;
    };
  }, [active, stream, videoRef, evaluate]);

  return { cameraOn, away, needsFullscreen, paused, face, resume, closeAll, suppress };
}
