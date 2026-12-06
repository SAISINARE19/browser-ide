import { Link } from "react-router-dom";
import { AlertTriangle, ClipboardCheck, Flag, Inbox, ShieldAlert, Users, Radio } from "lucide-react";
import { SIGNAL_META } from "@/lib/format";
import type { MapState, TeacherOverview, TopicOverview } from "@/lib/types";
import { cn } from "@/lib/utils";

function Total({ icon: Icon, label, value, accent, onClick, testId }: {
  icon: typeof Users;
  label: string;
  value: number;
  accent?: boolean;
  onClick?: () => void;
  testId: string;
}) {
  const body = (
    <>
      <Icon className={cn("size-5", accent ? "text-brand-deep" : "text-slate-500")} />
      <p className="mt-3 font-heading text-3xl font-black text-ink" data-testid={`${testId}-value`}>
        {value}
      </p>
      <p className="mt-0.5 text-xs text-slate-600">{label}</p>
    </>
  );
  const cls = cn(
    "rounded-xl border bg-panel p-4 text-left transition-[border-color] duration-150",
    accent ? "border-amber-300" : "border-slate-200",
    onClick && "hover:border-brand",
  );
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} data-testid={testId}>
      {body}
    </button>
  ) : (
    <div className={cls} data-testid={testId}>
      {body}
    </div>
  );
}

const ORDER: { key: MapState; field: "green" | "yellow" | "red" | "notStarted" }[] = [
  { key: "green", field: "green" },
  { key: "yellow", field: "yellow" },
  { key: "red", field: "red" },
  { key: "not started", field: "notStarted" },
];

function TopicRow({ t }: { t: TopicOverview }) {
  const total = Math.max(1, t.enrolled);
  return (
    <article className="grid gap-5 rounded-xl border border-slate-200 bg-panel p-5 lg:grid-cols-12" data-testid={`overview-topic-${t.id}`}>
      <div className="lg:col-span-4">
        <p className="font-mono text-[11px] text-slate-500">{String(t.order).padStart(2, "0")}</p>
        <h3 className="font-heading text-lg font-semibold text-ink">{t.title}</h3>
        <p className="mt-1 text-sm text-slate-600" data-testid={`overview-topic-${t.id}-counts`}>
          {t.enrolled} enrolled · <span className="text-emerald-700">{t.completed} mastered</span>
        </p>
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100" aria-label="Signal distribution">
          {ORDER.map(({ key, field }) =>
            t[field] ? <span key={key} className={SIGNAL_META[key].dot} style={{ width: `${(t[field] / total) * 100}%` }} /> : null,
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
          {ORDER.map(({ key, field }) => (
            <span key={key} className="inline-flex items-center gap-1" data-testid={`overview-topic-${t.id}-${field}`}>
              <span className={cn("size-1.5 rounded-full", SIGNAL_META[key].dot)} />
              {SIGNAL_META[key].short} {t[field]}
            </span>
          ))}
        </div>
      </div>
      <div className="lg:col-span-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber-700">Most-missed concepts</p>
        {t.mostMissed.length ? (
          <ul className="mt-2 flex flex-col gap-1.5">
            {t.mostMissed.map((m) => (
              <li key={m.point} className="flex items-start justify-between gap-3 text-sm text-slate-700">
                <span>{m.point}</span>
                <span className="shrink-0 rounded-md bg-slate-100 px-1.5 font-mono text-xs text-slate-600">×{m.count}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No missed concepts yet.</p>
        )}
      </div>
      <div className="lg:col-span-4">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber-700">Needs extra help</p>
        {t.studentsNeedingHelp.length ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {t.studentsNeedingHelp.map((s) => (
              <li key={s.uid}>
                <Link
                  to={`/teacher/students/${s.uid}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs text-red-700 hover:border-red-400"
                  data-testid={`needs-help-${t.id}-${s.uid}`}
                >
                  <AlertTriangle className="size-3" /> {s.name}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">Nobody is stuck on this topic.</p>
        )}
      </div>
    </article>
  );
}

export default function ClassOverview({ data, onGoTo }: { data: TeacherOverview; onGoTo: (tab: string) => void }) {
  const { totals } = data;
  return (
    <div className="flex flex-col gap-6" data-testid="class-overview">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Total icon={Users} label="Students enrolled" value={totals.students} onClick={() => onGoTo("students")} testId="total-students" />
        <Total icon={ClipboardCheck} label="Completed attempts" value={totals.attempts} testId="total-attempts" />
        <Total icon={Flag} label="Integrity flags to review" value={totals.pendingFlags} accent={totals.pendingFlags > 0} onClick={() => onGoTo("students")} testId="total-pending-flags" />
        <Total icon={ShieldAlert} label="Submissions to review" value={totals.pendingReviews} accent={totals.pendingReviews > 0} onClick={() => onGoTo("reviews")} testId="total-pending-reviews" />
        <Total icon={Radio} label="Taking tests now" value={totals.liveTests} accent={totals.liveTests > 0} onClick={() => onGoTo("reviews")} testId="total-live-tests" />
        <Total icon={Inbox} label="No-camera requests" value={totals.pendingRequests} accent={totals.pendingRequests > 0} onClick={() => onGoTo("requests")} testId="total-pending-requests" />
      </div>
      <div className="flex flex-col gap-3">
        {data.topics.map((t) => (
          <TopicRow key={t.id} t={t} />
        ))}
      </div>
    </div>
  );
}
