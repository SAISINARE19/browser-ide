import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import AppShell, { Overline } from "@/components/layout/AppShell";
import { ErrorPanel } from "@/components/layout/States";
import { BadgeIcon, BadgeTile, RARITY_STYLE } from "@/components/community/BadgeTile";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiGet } from "@/lib/api";
import type { BadgeInfo, Rarity } from "@/lib/community";
import { cn } from "@/lib/utils";

const FILTERS = ["All", "Earned", "Locked", "Legendary", "Epic", "Rare", "Common"] as const;

export default function BadgesPage() {
  const q = useQuery({ queryKey: ["community", "badges"], queryFn: () => apiGet<{ badges: BadgeInfo[] }>("/community/badges") });
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [open, setOpen] = useState<BadgeInfo | null>(null);
  const all = q.data?.badges ?? [];
  const list = all.filter((b) =>
    filter === "All" ? true : filter === "Earned" ? b.owned : filter === "Locked" ? !b.owned : b.rarity === (filter as Rarity),
  );
  const earned = all.filter((b) => b.owned).length;
  return (
    <AppShell theme="learning">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Overline>Badge collection</Overline>
          <h1 className="mt-3 font-heading text-4xl font-black tracking-tight text-ink sm:text-5xl">Your trophy wall</h1>
          <p className="mt-3 max-w-xl text-sm text-slate-600">Badges are earned only by real understanding and honest tests. Locked ones show exactly what to do next.</p>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-white px-5 py-3 text-right shadow-sm" data-testid="badges-earned-count">
          <p className="font-heading text-3xl font-black text-orange-600">{earned}<span className="text-lg text-slate-400">/{all.length}</span></p>
          <p className="text-xs text-slate-500">badges earned</p>
        </div>
      </header>
      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={cn("rounded-full border px-3 py-1 text-xs font-semibold transition-colors", filter === f ? "border-orange-400 bg-orange-500 text-white" : "border-amber-200 bg-white text-slate-600 hover:border-amber-400")} data-testid={`badge-filter-${f.toLowerCase()}`}>{f}</button>
        ))}
      </div>
      {q.isError && <div className="mt-6"><ErrorPanel message="We couldn't load your badges." onRetry={() => void q.refetch()} /></div>}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6" data-testid="badge-grid">
        {q.isLoading && Array.from({ length: 12 }).map((_, i) => <div key={i} className="h-52 animate-pulse rounded-2xl bg-white/70" />)}
        {list.map((b) => <BadgeTile key={b.name} badge={b} onClick={() => setOpen(b)} />)}
      </div>
      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="max-w-sm text-center" data-testid="badge-detail-dialog">
          {open && (
            <>
              <div className="mx-auto mt-2"><BadgeIcon badge={open} locked={!open.owned} size="lg" /></div>
              <DialogHeader className="items-center text-center">
                <DialogTitle className="font-heading text-xl">{open.name}</DialogTitle>
                <DialogDescription>{open.desc}</DialogDescription>
              </DialogHeader>
              <p className={cn("mx-auto rounded-full px-3 py-1 font-mono text-xs font-semibold uppercase", RARITY_STYLE[open.rarity].chip)}>{open.rarity} · {open.ownedPct}% of students own this</p>
              <p className="text-sm text-slate-600">{open.owned ? "You've earned this badge. Pin it to your profile from Edit profile." : `Progress: ${open.progress ?? 0}/${open.target ?? 1}`}</p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
