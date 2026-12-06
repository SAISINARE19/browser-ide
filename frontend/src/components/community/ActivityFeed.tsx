import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Award, BookCheck, Flame, Heart, Sparkles, Star, ThumbsUp, TrendingUp, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { apiPost, errorMessage } from "@/lib/api";
import type { ActivityItem, KudosEmoji } from "@/lib/community";
import { cn } from "@/lib/utils";
import BuddyAvatar from "./BuddyAvatar";

export const KUDOS: { id: KudosEmoji; label: string; Icon: LucideIcon; color: string }[] = [
  { id: "clap", label: "Nice work", Icon: ThumbsUp, color: "text-sky-500" },
  { id: "fire", label: "On fire", Icon: Flame, color: "text-orange-500" },
  { id: "star", label: "Star", Icon: Star, color: "text-amber-500" },
  { id: "heart", label: "Love it", Icon: Heart, color: "text-rose-500" },
];

const TYPE_ICON = { badge: Award, level: TrendingUp, green_signal: Sparkles, teacher_approved: BookCheck } as const;

export function timeAgo(iso: string | null) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function KudosBar({ item, invalidate, self }: { item: ActivityItem; invalidate: unknown[]; self: boolean }) {
  const qc = useQueryClient();
  const send = useMutation({
    mutationFn: (emoji: KudosEmoji) => apiPost(`/community/activity/${item.id}/kudos`, { emoji }),
    onSuccess: () => invalidate.forEach((key) => void qc.invalidateQueries({ queryKey: key as unknown[] })),
    onError: (err) => toast.error(errorMessage(err)),
  });
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {KUDOS.map((k) => {
        const n = item.kudos[k.id] ?? 0;
        const mine = item.myKudos === k.id;
        if (self && !n) return null;
        return (
          <button
            key={k.id}
            type="button"
            disabled={self || send.isPending}
            onClick={() => send.mutate(k.id)}
            title={self ? `${n} ${k.label}` : k.label}
            aria-label={`${k.label}${n ? ` (${n})` : ""}`}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-[background-color,border-color,transform] duration-150",
              mine ? "border-orange-300 bg-orange-50" : "border-amber-100 bg-white hover:-translate-y-0.5 hover:border-amber-300",
              self && "cursor-default hover:translate-y-0",
            )}
            data-testid={`kudos-${k.id}-${item.id}`}
          >
            <k.Icon className={cn("size-3.5", k.color, mine && "fill-current")} />{n > 0 && <span className="font-mono text-[11px] text-slate-600">{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

export default function ActivityFeed({ items, invalidate, selfUid, empty }: { items: ActivityItem[]; invalidate: unknown[]; selfUid?: string; empty: string }) {
  if (!items.length) return <p className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/50 p-5 text-center text-sm text-slate-500" data-testid="activity-empty">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3" data-testid="activity-feed">
      {items.map((item) => {
        const Icon = TYPE_ICON[item.type as keyof typeof TYPE_ICON] ?? Sparkles;
        return (
          <li key={item.id} className="flex gap-3 rounded-2xl border border-amber-100 bg-white p-3 shadow-[0_6px_20px_rgba(234,88,12,0.05)]" data-testid={`activity-${item.id}`}>
            <Link to={`/u/${item.user.username}`} className="shrink-0"><BuddyAvatar equipped={item.user.equipped} photo={item.user.photoURL} size={44} /></Link>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-slate-700">
                <Link to={`/u/${item.user.username}`} className="font-semibold text-ink hover:underline">{item.user.name}</Link> {item.text}
              </p>
              <p className="mt-0.5 flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-slate-400"><Icon className="size-3 text-orange-400" /> {timeAgo(item.createdAt)}</p>
              <KudosBar item={item} invalidate={invalidate} self={item.user.uid === selfUid} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
