import { Crown } from "lucide-react";
import type { LeaderboardEntry } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function Leaderboard({ rows }: { rows: LeaderboardEntry[] }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.05)]" data-testid="class-leaderboard-card">
      <div className="flex items-center gap-2">
        <Crown className="size-5 text-amber-500" />
        <h2 className="font-heading text-lg font-bold text-slate-950">Class leaderboard</h2>
      </div>
      <p className="mt-1 text-xs text-slate-500">Top 10 students in your class by XP.</p>
      <ol className="mt-4 flex flex-col gap-2">
        {rows.length === 0 && (
          <li className="rounded-xl border border-dashed border-amber-200 bg-amber-50/50 px-3 py-4 text-center text-sm text-slate-500" data-testid="leaderboard-empty">
            Enroll in a topic to join your class leaderboard.
          </li>
        )}
        {rows.map((row) => (
          <li key={`${row.rank}-${row.name}`} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2", row.isCurrentUser ? "border-amber-300 bg-amber-50" : "border-slate-100 bg-slate-50/60")} data-testid={`leaderboard-row-${row.rank}`}>
            <span className="grid size-7 place-items-center rounded-full bg-white font-mono text-xs font-bold text-slate-600">{row.rank}</span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{row.name}{row.isCurrentUser ? " (you)" : ""}</span>
            <span className="font-mono text-xs text-amber-800">{row.xp} XP</span>
          </li>
        ))}
      </ol>
    </section>
  );
}