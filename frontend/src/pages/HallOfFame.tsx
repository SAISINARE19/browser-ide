import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Brain, Compass, Flame, Gem } from "lucide-react";
import AppShell, { Overline } from "@/components/layout/AppShell";
import { ErrorPanel } from "@/components/layout/States";
import BuddyAvatar from "@/components/community/BuddyAvatar";
import { RARITY_STYLE } from "@/components/community/BadgeTile";
import { apiGet } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { HallOfFame, PersonCard } from "@/lib/community";
import { cn } from "@/lib/utils";

function Board({ title, icon: Icon, rows, render, testId, empty }: {
  title: string; icon: typeof Flame; rows: PersonCard[]; render: (row: never) => React.ReactNode; testId: string; empty: string;
}) {
  const { user } = useAuth();
  return (
    <section className="rounded-3xl border border-amber-100 bg-white p-5 shadow-[0_12px_40px_rgba(234,88,12,0.07)]" data-testid={testId}>
      <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-ink"><Icon className="size-5 text-orange-500" /> {title}</h2>
      <ol className="mt-4 flex flex-col gap-2">
        {rows.map((r, i) => (
          <li key={r.uid}>
            <Link to={`/u/${r.username}`} className={cn("flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-orange-50", i === 0 && "bg-gradient-to-r from-amber-50 to-transparent")} data-testid={`${testId}-row-${i + 1}`}>
              <span className={cn("grid size-7 place-items-center rounded-full font-mono text-xs font-bold", i === 0 ? "bg-amber-400 text-white" : i === 1 ? "bg-slate-300 text-white" : i === 2 ? "bg-orange-300 text-white" : "bg-slate-100 text-slate-500")}>{i + 1}</span>
              <BuddyAvatar equipped={r.equipped} photo={r.photoURL} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink">{r.name}{r.uid === user?.uid ? " (you)" : ""}</span>
                <span className="block text-[11px] text-slate-500">{r.level} · {r.badgeCount} badges</span>
              </span>
              {render(r as never)}
            </Link>
          </li>
        ))}
        {!rows.length && <li className="text-sm text-slate-500">{empty}</li>}
      </ol>
    </section>
  );
}

export default function HallOfFamePage() {
  const q = useQuery({ queryKey: ["community", "hof"], queryFn: () => apiGet<HallOfFame>("/community/hall-of-fame") });
  const d = q.data;
  return (
    <AppShell theme="learning">
      <header className="max-w-2xl">
        <Overline>Hall of Fame</Overline>
        <h1 className="mt-3 font-heading text-4xl font-black tracking-tight text-ink sm:text-5xl">Celebrating real learning</h1>
        <p className="mt-3 text-sm text-slate-600">{d?.scope === "class" ? "Your class and public learners." : "Public learners."} Only achievements are shown here, never test scores. Private profiles are never listed.</p>
      </header>
      {q.isError && <div className="mt-6"><ErrorPanel message="We couldn't load the Hall of Fame." onRetry={() => void q.refetch()} /></div>}
      {q.isLoading && <div className="mt-8 grid gap-6 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-72 animate-pulse rounded-3xl bg-white/70" />)}</div>}
      {d && (
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <Board title="Top explorers this week" icon={Compass} rows={d.topExplorers} testId="hof-explorers" empty="No XP earned this week yet." render={(r: { value: number }) => <span className="font-mono text-xs text-orange-700">+{r.value} XP</span>} />
          <Board title="Rarest badge holders" icon={Gem} rows={d.rarestBadges} testId="hof-rarest" empty="No badges earned yet." render={(r: HallOfFame["rarestBadges"][number]) => (
            <span className={cn("max-w-[45%] truncate rounded-full px-2 py-0.5 text-[10px] font-semibold", RARITY_STYLE[r.rarity].chip)}>{r.badge} · {r.ownedPct}%</span>
          )} />
          <Board title="Longest streaks" icon={Flame} rows={d.longestStreaks} testId="hof-streaks" empty="No streaks yet." render={(r: { value: number }) => <span className="font-mono text-xs text-orange-700">{r.value} day{r.value === 1 ? "" : "s"}</span>} />
          <Board title="Most topics understood" icon={Brain} rows={d.mostUnderstood} testId="hof-understood" empty="No topics understood yet." render={(r: { value: number }) => <span className="font-mono text-xs text-emerald-700">{r.value} topics</span>} />
        </div>
      )}
    </AppShell>
  );
}
