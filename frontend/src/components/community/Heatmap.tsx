import { cn } from "@/lib/utils";

/** GitHub-style activity grid: one column per week, oldest on the left. */
export default function Heatmap({ days }: { days: { date: string; count: number }[] }) {
  const first = days.length ? new Date(days[0].date).getUTCDay() : 0;
  const cells = [...Array(first).fill(null), ...days];
  const weeks: ({ date: string; count: number } | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const level = (n: number) => (n === 0 ? "bg-amber-50" : n === 1 ? "bg-orange-200" : n <= 3 ? "bg-orange-400" : "bg-orange-600");
  const active = days.filter((d) => d.count > 0).length;
  return (
    <div data-testid="activity-heatmap">
      <div className="overflow-x-auto pb-1">
        <div className="flex w-max gap-[3px]">
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-[3px]">
              {week.map((d, di) => (
                <span key={di} title={d ? `${d.date}: ${d.count} activities` : ""} className={cn("size-3 rounded-[3px]", d ? level(d.count) : "bg-transparent")} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
        <span>{active} active days in the last 6 months</span>
        <span className="flex items-center gap-1">Less {["bg-amber-50", "bg-orange-200", "bg-orange-400", "bg-orange-600"].map((c) => <span key={c} className={cn("size-2.5 rounded-[2px]", c)} />)} More</span>
      </div>
    </div>
  );
}
