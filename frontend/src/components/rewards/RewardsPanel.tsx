import { Award, Flame, Star } from "lucide-react";
import type { RewardSummary } from "@/lib/types";

export default function RewardsPanel({ rewards, compact = false }: { rewards: RewardSummary; compact?: boolean }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.05)]" data-testid="rewards-panel">
      <div className="grid grid-cols-3 divide-x divide-amber-100 bg-amber-50/70">
        <Metric icon={Star} label="XP" value={rewards.xp} testId="profile-xp-counter" />
        <Metric icon={Award} label="Level" value={rewards.level} testId="profile-level-badge" />
        <Metric icon={Flame} label="Streak" value={`${rewards.streak} day${rewards.streak === 1 ? "" : "s"}`} testId="profile-streak-counter" />
      </div>
      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>{rewards.level}</span>
          <span>{rewards.nextLevel ? `${rewards.nextLevelXp} XP · ${rewards.nextLevel}` : "Top level reached"}</span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100" data-testid="level-progress-bar">
          <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-[width] duration-700" style={{ width: `${rewards.progressPercent}%` }} />
        </div>
        {!compact && (
          <div className="mt-5" data-testid="profile-badge-grid">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-700">Earned badges</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {rewards.badges.length ? rewards.badges.map((badge) => (
                <span key={badge} className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                  <Award className="size-3.5" /> {badge}
                </span>
              )) : <span className="text-sm text-slate-500">Complete your first topic to earn a badge.</span>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Metric({ icon: Icon, label, value, testId }: { icon: typeof Star; label: string; value: string | number; testId: string }) {
  return (
    <div className="p-4">
      <Icon className="size-4 text-amber-600" />
      <p className="mt-2 font-heading text-lg font-bold text-slate-950" data-testid={testId}>{value}</p>
      <p className="text-[11px] text-slate-500">{label}</p>
    </div>
  );
}