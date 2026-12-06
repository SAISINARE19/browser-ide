import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownWideNarrow, ListOrdered } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyPanel } from "@/components/layout/States";
import type { ConceptHeatmap, HeatStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const CELL: Record<HeatStatus, { cls: string; label: string }> = {
  missed: { cls: "bg-red-100 text-red-900 border-red-200", label: "Missed in latest attempt" },
  recovered: { cls: "bg-amber-100 text-amber-900 border-amber-200", label: "Missed before, fixed now" },
  solid: { cls: "bg-emerald-100 text-emerald-900 border-emerald-200", label: "Never missed" },
  unattempted: { cls: "bg-slate-50 text-slate-400 border-slate-200", label: "No attempt yet" },
};

function rateClass(rate: number, attempted: number): string {
  if (!attempted) return "bg-slate-100 text-slate-500";
  if (rate >= 60) return "bg-gradient-to-r from-red-500 to-rose-500 text-white";
  if (rate >= 30) return "bg-gradient-to-r from-amber-400 to-orange-500 text-white";
  if (rate > 0) return "bg-amber-100 text-amber-900";
  return "bg-gradient-to-r from-emerald-400 to-emerald-500 text-white";
}

/** Key points × students. Sort by miss rate to see what to reteach in the next lesson. */
export default function ConceptHeatmapGrid({ data }: { data: ConceptHeatmap }) {
  const [sortByMiss, setSortByMiss] = useState(true);
  const rows = useMemo(
    () => (sortByMiss ? [...data.rows].sort((a, b) => b.missRate - a.missRate || b.missedStudents - a.missedStudents) : data.rows),
    [data.rows, sortByMiss],
  );
  const top = rows.filter((r) => r.missedStudents > 0).slice(0, 3);

  if (!data.students.length || !data.rows.length)
    return <EmptyPanel title="Nothing to map yet" message="The heatmap fills in once students in your class complete tests." />;

  return (
    <div className="flex flex-col gap-5" data-testid="concept-heatmap">
      <div className="grid gap-3 md:grid-cols-3" data-testid="heatmap-focus">
        {top.length ? (
          top.map((r, i) => (
            <div key={`${r.topicId}-${r.keyPointId}`} className="rounded-xl border border-red-200 bg-gradient-to-br from-red-50 to-amber-50 p-4" data-testid={`heatmap-focus-${i}`}>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-red-700">Reteach #{i + 1} · {r.topicTitle}</p>
              <p className="mt-1 text-sm font-medium text-ink">{r.text}</p>
              <p className="mt-2 text-xs text-red-800">
                {r.missedStudents} of {r.attemptedStudents} students still miss this ({Math.round(r.missRate)}%)
              </p>
            </div>
          ))
        ) : (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 md:col-span-3">
            No key point is currently being missed. Great work, class!
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3 text-xs text-slate-600" data-testid="heatmap-legend">
          {(Object.keys(CELL) as HeatStatus[]).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className={cn("size-3 rounded border", CELL[k].cls)} /> {CELL[k].label}
            </span>
          ))}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="border-slate-300 bg-white"
          onClick={() => setSortByMiss((v) => !v)}
          data-testid="heatmap-sort-toggle"
        >
          {sortByMiss ? <ListOrdered className="size-4" /> : <ArrowDownWideNarrow className="size-4" />}
          {sortByMiss ? "Group by topic" : "Sort by most missed"}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-panel shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
        <table className="w-full min-w-[640px] border-separate border-spacing-1 text-sm" data-testid="heatmap-table">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 min-w-[260px] bg-white p-3 text-left text-xs font-semibold text-slate-600">Key point</th>
              <th className="p-2 text-center text-xs font-semibold text-slate-600">Missed by</th>
              {data.students.map((s) => (
                <th key={s.uid} className="max-w-[90px] p-2 text-center text-xs font-semibold text-slate-600">
                  <Link to={`/teacher/students/${s.uid}`} className="block truncate hover:text-amber-700" title={s.name} data-testid={`heatmap-student-${s.uid}`}>
                    {s.name}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.topicId}-${r.keyPointId}`} data-testid={`heatmap-row-${r.topicId}-${r.keyPointId}`}>
                <td className="sticky left-0 z-10 bg-white p-2 align-top">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-amber-700">{r.topicTitle}</p>
                  <p className="text-[13px] leading-snug text-ink">{r.text}</p>
                </td>
                <td className="p-1 text-center align-middle">
                  <span
                    className={cn("inline-block min-w-14 rounded-lg px-2 py-1.5 font-mono text-xs font-bold", rateClass(r.missRate, r.attemptedStudents))}
                    data-testid={`heatmap-rate-${r.topicId}-${r.keyPointId}`}
                  >
                    {r.attemptedStudents ? `${Math.round(r.missRate)}%` : "—"}
                  </span>
                </td>
                {r.cells.map((c) => (
                  <td key={c.uid} className="p-0.5">
                    <div
                      className={cn("grid h-9 place-items-center rounded-lg border font-mono text-xs font-semibold", CELL[c.status].cls)}
                      title={`${CELL[c.status].label} · missed ${c.missedCount}× in ${c.attempts} attempt${c.attempts === 1 ? "" : "s"}`}
                      data-testid={`heatmap-cell-${r.topicId}-${r.keyPointId}-${c.uid}`}
                      data-status={c.status}
                    >
                      {c.attempts ? `${c.missedCount}×` : "·"}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
