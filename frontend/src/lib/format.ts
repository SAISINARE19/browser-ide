import { format, formatDistanceToNowStrict } from "date-fns";
import type { FlagType, MapState, WatchedRange } from "./types";

export const SIGNAL_META: Record<
  MapState,
  { label: string; short: string; hex: string; badge: string; text: string; dot: string; border: string; glow: string }
> = {
  green: {
    label: "Understood",
    short: "Green",
    hex: "#10B981",
    badge: "bg-emerald-50 border-emerald-200 text-emerald-700",
    text: "text-emerald-700",
    dot: "bg-emerald-500",
    border: "border-emerald-400",
    glow: "shadow-[0_0_24px_rgba(16,185,129,0.25)]",
  },
  yellow: {
    label: "Partly understood",
    short: "Yellow",
    hex: "#F59E0B",
    badge: "bg-orange-50 border-orange-200 text-orange-700",
    text: "text-orange-700",
    dot: "bg-orange-400",
    border: "border-orange-400",
    glow: "shadow-[0_0_24px_rgba(245,158,11,0.25)]",
  },
  red: {
    label: "Not understood",
    short: "Red",
    hex: "#EF4444",
    badge: "bg-red-50 border-red-200 text-red-700",
    text: "text-red-700",
    dot: "bg-red-500",
    border: "border-red-400",
    glow: "shadow-[0_0_24px_rgba(239,68,68,0.25)]",
  },
  "not started": {
    label: "Not started",
    short: "Grey",
    hex: "#71717A",
    badge: "bg-slate-100 border-slate-300 text-slate-600",
    text: "text-slate-600",
    dot: "bg-slate-400",
    border: "border-slate-300",
    glow: "",
  },
};

export const FLAG_LABEL: Record<FlagType, string> = {
  tab_switch: "Switched tabs",
  window_blur: "Left the test window",
  fullscreen_exit: "Left full screen",
  no_face: "No face for 10s+",
  multiple_faces: "More than one face",
  camera_off: "Camera off",
  paste_attempt: "Paste attempt",
  looked_away: "Looked away (legacy event)",
};

/** What the student is told when a warning is recorded. */
export const WARNING_TEXT: Record<FlagType, string> = {
  tab_switch: "You switched to another tab.",
  window_blur: "You left the test window.",
  fullscreen_exit: "You left full screen.",
  camera_off: "Your camera was turned off, blocked or disconnected.",
  no_face: "Your face wasn't visible for 10 seconds.",
  multiple_faces: "More than one face was in view.",
  paste_attempt: "You tried to paste into the conclusion.",
  looked_away: "You looked away from the screen.",
};


export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : format(d, "d MMM yyyy, HH:mm");
}

export function formatAgo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : `${formatDistanceToNowStrict(d)} ago`;
}

export function mergeRanges(ranges: WatchedRange[]): WatchedRange[] {
  const sorted = ranges.filter((r) => r.end > r.start).sort((a, b) => a.start - b.start);
  const out: WatchedRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end + 0.75) last.end = Math.max(last.end, r.end);
    else out.push({ start: r.start, end: r.end });
  }
  return out;
}

export const coveredSeconds = (ranges: WatchedRange[]) => ranges.reduce((sum, r) => sum + (r.end - r.start), 0);
