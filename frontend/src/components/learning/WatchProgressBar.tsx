import { formatClock } from "@/lib/format";
import type { WatchedRange } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function WatchProgressBar({
  ranges,
  duration,
  percent,
  className,
}: {
  ranges: WatchedRange[];
  duration: number | null;
  percent: number;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)} data-testid="watch-progress">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-slate-600">
          Watched video positions{" "}
          <span className="font-mono text-xs text-slate-500">(forward seeks over unwatched parts don't count)</span>
        </span>
        <span className="font-heading text-lg font-bold text-ink" data-testid="watch-progress-percent">
          {Math.floor(percent)}%
        </span>
      </div>
      <div className="relative h-3 overflow-hidden rounded-full border border-slate-200 bg-slate-100" data-testid="watch-progress-bar">
        {duration
          ? ranges.map((r) => (
              <span
                key={`${r.start}-${r.end}`}
                className="absolute inset-y-0 bg-brand/90 transition-[width] duration-500"
                style={{ left: `${(r.start / duration) * 100}%`, width: `${Math.max(0.4, ((r.end - r.start) / duration) * 100)}%` }}
              />
            ))
          : <span className="absolute inset-y-0 left-0 bg-brand/90" style={{ width: `${percent}%` }} />}
      </div>
      <div className="flex justify-between font-mono text-[11px] text-slate-500">
        <span>0:00</span>
        <span>Every watched section counts</span>
        <span>{duration ? formatClock(duration) : "--:--"}</span>
      </div>
    </div>
  );
}
