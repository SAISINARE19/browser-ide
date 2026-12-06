import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, Flag, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyPanel } from "@/components/layout/States";
import { SignalBadge } from "@/components/evaluation/Signal";
import { formatAgo } from "@/lib/format";
import type { StudentRow } from "@/lib/types";

const FILTERS: Record<string, string> = {
  all: "All students",
  green: "Latest: Green",
  yellow: "Latest: Yellow",
  red: "Latest: Red",
  none: "No attempts yet",
  help: "Needs extra help",
  flags: "Flags to review",
  review: "Waiting for review",
};

function matches(row: StudentRow, filter: string): boolean {
  if (filter === "all") return true;
  if (filter === "none") return !row.latestSignal;
  if (filter === "help") return row.needsHelp;
  if (filter === "flags") return row.pendingFlags > 0;
  if (filter === "review") return row.pendingReviews > 0;
  return row.latestSignal === filter;
}

export default function StudentsTable({ rows }: { rows: StudentRow[] }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => matches(r, filter) && (!q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)));
  }, [rows, query, filter]);

  return (
    <div className="flex flex-col gap-4" data-testid="students-panel">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or email"
            className="h-10 pl-9"
            data-testid="student-search-input"
          />
        </div>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="h-10 w-full sm:w-56" data-testid="student-filter-select">
            <SelectValue>{(v: string) => FILTERS[v] ?? "All students"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {Object.entries(FILTERS).map(([value, label]) => (
              <SelectItem key={value} value={value} data-testid={`student-filter-${value}`}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {visible.length === 0 ? (
        <EmptyPanel
          title={rows.length ? "No students match" : "No students yet"}
          message={rows.length ? "Try a different search or filter." : "Students appear here once they enroll in one of your topics."}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-panel">
          <Table data-testid="students-table">
            <TableHeader>
              <TableRow className="border-slate-200 hover:bg-transparent">
                <TableHead>Student</TableHead>
                <TableHead>Topics</TableHead>
                <TableHead>Avg. video</TableHead>
                <TableHead>Latest signal</TableHead>
                <TableHead>Attempts</TableHead>
                <TableHead>Flags</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => (
                <TableRow
                  key={r.uid}
                  className="cursor-pointer border-slate-200 transition-colors duration-150 hover:bg-slate-100"
                  onClick={() => navigate(`/teacher/students/${r.uid}`)}
                  data-testid={`student-row-${r.uid}`}
                >
                  <TableCell>
                    <Link
                      to={`/teacher/students/${r.uid}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium text-ink hover:text-brand-deep"
                      data-testid={`student-link-${r.uid}`}
                    >
                      {r.name}
                    </Link>
                    <p className="text-xs text-slate-500">{r.email}</p>
                    {r.pendingReviews > 0 && (
                      <span className="mt-1 mr-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800" data-testid={`student-pending-review-${r.uid}`}>
                        {r.pendingReviews} waiting for review
                      </span>
                    )}
                    {r.liveTesting && <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700"><span className="size-1.5 animate-pulse rounded-full bg-emerald-500" /> Taking test now</span>}
                    {r.needsHelp && (
                      <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-red-700">
                        <AlertTriangle className="size-3" /> Needs extra help
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-slate-700">{r.topicsEnrolled}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full bg-brand" style={{ width: `${Math.min(100, r.avgVideoProgress)}%` }} />
                      </div>
                      <span className="font-mono text-xs text-slate-600">{Math.round(r.avgVideoProgress)}%</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    {r.latestSignal ? (
                      <div className="flex flex-col gap-1">
                        <SignalBadge state={r.latestSignal} testId={`student-latest-signal-${r.uid}`} />
                        <span className="text-[11px] text-slate-500">
                          {r.latestTopicTitle} · {formatAgo(r.latestAt)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">No attempts</span>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-slate-700">{r.attemptsCount}</TableCell>
                  <TableCell>
                    {r.flagsCount ? (
                      <span className={r.pendingFlags ? "inline-flex items-center gap-1 text-xs text-amber-700" : "text-xs text-slate-600"} data-testid={`student-flags-${r.uid}`}>
                        <Flag className="size-3" /> {r.flagsCount}
                        {r.pendingFlags ? ` (${r.pendingFlags} to review)` : ""}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
