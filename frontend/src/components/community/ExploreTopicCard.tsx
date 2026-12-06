import { Link } from "react-router-dom";
import { Flame, Lock, Play, Sparkles, Users } from "lucide-react";
import type { ExploreTopic } from "@/lib/community";
import { cn } from "@/lib/utils";

const STATE: Record<string, { label: string; cls: string }> = {
  green: { label: "Understood", cls: "bg-emerald-500 text-white" },
  yellow: { label: "Partial", cls: "bg-amber-400 text-amber-950" },
  red: { label: "Not yet", cls: "bg-rose-500 text-white" },
  "not started": { label: "New to you", cls: "bg-white/95 text-slate-700" },
};

export default function ExploreTopicCard({ topic, highlight }: { topic: ExploreTopic; highlight?: string }) {
  const st = topic.enrolled && topic.state === "not started" ? { label: "In progress", cls: "bg-orange-500 text-white" } : STATE[topic.state] ?? STATE["not started"];
  const mins = Math.max(1, Math.round(topic.durationSec / 60));
  const open = topic.unlocked || topic.enrolled;
  return (
    <Link
      to={open ? `/student/topics/${topic.id}` : "#"}
      onClick={(e) => { if (!open) e.preventDefault(); }}
      className={cn(
        "group flex h-full flex-col overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-[0_8px_26px_rgba(234,88,12,0.06)] transition-[border-color,box-shadow,transform] duration-200",
        open ? "hover:-translate-y-1 hover:border-amber-300 hover:shadow-[0_14px_36px_rgba(234,88,12,0.12)]" : "cursor-not-allowed opacity-80",
      )}
      data-testid={`explore-topic-${topic.id}`}
    >
      <div className="relative aspect-video overflow-hidden bg-orange-50">
        {topic.videoId && (
          <img
            src={`https://i.ytimg.com/vi/${topic.videoId}/hqdefault.jpg`}
            alt={`${topic.title} video thumbnail`}
            loading="lazy"
            className={cn("size-full object-cover transition-transform duration-500 group-hover:scale-105", !open && "grayscale")}
            data-testid={`explore-topic-thumb-${topic.id}`}
          />
        )}
        <span className="absolute inset-0 bg-gradient-to-t from-slate-900/50 via-transparent to-transparent" />
        <span className={cn("absolute left-2.5 top-2.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold shadow-sm", st.cls)}>{st.label}</span>
        <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-orange-600 shadow-lg transition-transform duration-200 group-hover:scale-110">
          {open ? <Play className="ml-0.5 size-5 fill-current" /> : <Lock className="size-4" />}
        </span>
        <span className="absolute bottom-2.5 right-2.5 rounded-md bg-slate-900/80 px-1.5 py-0.5 font-mono text-[10px] text-white">{mins} min</span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-amber-700">{topic.subject}</p>
        <h3 className="mt-1.5 line-clamp-2 font-heading text-base font-bold leading-snug text-ink group-hover:text-orange-700">{topic.title}</h3>
        {highlight && <p className="mt-1 text-xs font-semibold text-orange-600">{highlight}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-amber-50 pt-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1"><Users className="size-3" />{topic.learners}</span>
          {topic.understoodRate !== null && <span className="inline-flex items-center gap-1"><Flame className="size-3" />{topic.understoodRate}%</span>}
          <span className="ml-auto inline-flex items-center gap-1 font-semibold text-orange-600"><Sparkles className="size-3" />+{topic.xpReward} XP</span>
        </div>
      </div>
    </Link>
  );
}
