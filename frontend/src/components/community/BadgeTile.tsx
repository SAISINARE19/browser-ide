import {
  Award, BadgeCheck, BookCheck, Brain, Compass, Crown, Flame, Heart, Map, Radio, RefreshCcw, ShieldCheck,
  Sparkles, Target, Trophy, Users, Zap, Lock, type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import type { BadgeInfo, Rarity } from "@/lib/community";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  Award, BadgeCheck, BookCheck, Brain, Compass, Crown, Flame, Heart, Map, Radio, RefreshCcw, ShieldCheck, Sparkles, Target, Trophy, Users, Zap,
};

export const RARITY_STYLE: Record<Rarity, { ring: string; text: string; glow: string; chip: string }> = {
  Common: { ring: "from-slate-200 to-slate-300", text: "text-slate-700", glow: "", chip: "bg-slate-100 text-slate-700" },
  Rare: { ring: "from-sky-300 to-blue-500", text: "text-blue-700", glow: "shadow-[0_0_18px_rgba(59,130,246,0.35)]", chip: "bg-blue-50 text-blue-700" },
  Epic: { ring: "from-fuchsia-300 to-purple-600", text: "text-purple-700", glow: "shadow-[0_0_22px_rgba(168,85,247,0.4)]", chip: "bg-purple-50 text-purple-700" },
  Legendary: { ring: "from-amber-300 via-orange-400 to-rose-500", text: "text-orange-700", glow: "shadow-[0_0_26px_rgba(249,115,22,0.5)]", chip: "bg-orange-50 text-orange-700" },
};

export function BadgeIcon({ badge, locked = false, size = "md" }: { badge: Pick<BadgeInfo, "icon" | "rarity" | "name">; locked?: boolean; size?: "sm" | "md" | "lg" }) {
  const Icon = ICONS[badge.icon] ?? Award;
  const style = RARITY_STYLE[badge.rarity] ?? RARITY_STYLE.Common;
  const box = size === "lg" ? "size-24" : size === "sm" ? "size-10" : "size-16";
  const icon = size === "lg" ? "size-10" : size === "sm" ? "size-4" : "size-7";
  return (
    <span className={cn("relative grid shrink-0 place-items-center rounded-full bg-gradient-to-br p-[3px]", locked ? "from-slate-200 to-slate-200" : style.ring, !locked && style.glow, box)}>
      <span className={cn("grid size-full place-items-center rounded-full", locked ? "bg-slate-100" : "bg-white")}>
        {locked ? <Lock className={cn(icon, "text-slate-300")} /> : <Icon className={cn(icon, style.text)} strokeWidth={1.8} />}
      </span>
    </span>
  );
}

export function BadgeTile({ badge, onClick, selected }: { badge: BadgeInfo; onClick?: () => void; selected?: boolean }) {
  const locked = badge.owned === false;
  const style = RARITY_STYLE[badge.rarity] ?? RARITY_STYLE.Common;
  const pct = badge.target ? Math.round(((badge.progress ?? 0) / badge.target) * 100) : 0;
  return (
    <motion.button
      type="button"
      whileHover={{ y: -3 }}
      onClick={onClick}
      className={cn(
        "flex w-full flex-col items-center gap-3 rounded-2xl border bg-white p-4 text-center shadow-[0_8px_24px_rgba(234,88,12,0.06)] transition-[border-color,box-shadow] duration-200",
        selected ? "border-orange-400 ring-2 ring-orange-200" : "border-amber-100 hover:border-amber-300",
        !onClick && "cursor-default",
      )}
      data-testid={`badge-tile-${badge.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
    >
      <BadgeIcon badge={badge} locked={locked} />
      <div>
        <p className={cn("font-heading text-sm font-bold", locked ? "text-slate-500" : "text-ink")}>{badge.name}</p>
        <p className="mt-1 text-xs leading-snug text-slate-500">{badge.desc}</p>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-center gap-1.5">
        <span className={cn("rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider", style.chip)}>{badge.rarity}</span>
        <span className="font-mono text-[10px] text-slate-400">{badge.ownedPct}% own</span>
      </div>
      {locked && badge.target !== undefined && badge.target > 1 && (
        <div className="w-full">
          <div className="h-1.5 overflow-hidden rounded-full bg-amber-100"><div className="h-full rounded-full bg-orange-400" style={{ width: `${pct}%` }} /></div>
          <p className="mt-1 font-mono text-[10px] text-slate-500">{badge.progress}/{badge.target}</p>
        </div>
      )}
    </motion.button>
  );
}
