import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Check, ChevronDown, Flag, RotateCcw, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import AppShell, { Overline } from "@/components/layout/AppShell";
import { EmptyPanel, ErrorPanel, PageLoader } from "@/components/layout/States";
import { SignalBadge } from "@/components/evaluation/Signal";
import KnowledgeMap from "@/components/knowledge/KnowledgeMap";
import { apiGet, apiPatch, errorMessage } from "@/lib/api";
import { FLAG_LABEL, formatClock, formatWhen } from "@/lib/format";
import type { AttemptResult, FlagOut, FlagReviewUpdate, Review, StudentReport } from "@/lib/types";
import { cn } from "@/lib/utils";

const reportKey = (uid: string) => ["teacher-student", uid] as const;

const REVIEW_STYLE: Record<Review, string> = {
  pending: "border-amber-300 text-amber-700",
  genuine: "border-red-200 text-red-700",
  false_alarm: "border-emerald-200 text-emerald-700",
};
const REVIEW_LABEL: Record<Review, string> = { pending: "To review", genuine: "Genuine concern", false_alarm: "False alarm" };

function AttemptItem({ a, flags }: { a: AttemptResult; flags: FlagOut[] }) {
  return (
    <details className="group rounded-xl border border-slate-200 bg-panel" data-testid={`report-attempt-${a.id}`}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-4">
        <SignalBadge state={a.signal ?? "not started"} testId={`report-attempt-signal-${a.id}`} />
        <span className="font-medium text-ink">
          {a.topicTitle} · attempt {a.attemptNo}
        </span>
        <span className="font-mono text-xs text-slate-600">
          {a.score ?? 0}/100 · MCQ {a.correctCount}/{a.totalQuestions}
        </span>
        {a.illusionAlert && <span className="rounded-full border border-amber-300 px-2 py-0.5 text-[11px] text-brand-deep">Strong quiz, weak explanation</span>}
        <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] capitalize text-slate-600">{a.status}</span>
        {a.mode === "alternative" && <span className="rounded-full border border-slate-400 px-2 py-0.5 text-[11px] text-slate-700">No-camera</span>}
        {a.basicChecking && <span className="rounded-full border border-slate-400 px-2 py-0.5 text-[11px] text-slate-600">Basic checking</span>}
        <span className="ml-auto flex items-center gap-2 text-xs text-slate-500">
          {formatWhen(a.createdAt)}
          <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" />
        </span>
      </summary>
      <div className="grid gap-4 border-t border-slate-200 p-4 lg:grid-cols-2">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber-700">Conclusion</p>
          <p className="mt-1 whitespace-pre-line text-sm italic text-slate-700">{a.conclusionText || "(empty)"}</p>
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.18em] text-amber-700">AI feedback</p>
          <p className="mt-1 text-sm text-slate-700">{a.aiFeedback}</p>
        </div>
        <div className="flex flex-col gap-3">
          {a.missedPoints.length > 0 && (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber-700">Missed key points</p>
              <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">
                {a.missedPoints.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          {a.illusionReasons.length > 0 && (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber-700">Illusion of understanding</p>
              <ul className="mt-1 list-disc pl-5 text-sm text-amber-900">
                {a.illusionReasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-xs text-slate-500">
            Warnings: {a.warningCount}/{a.warningLimit} · Tab switches: {a.tabSwitches} · Integrity events: {flags.length}
            {a.consentAt ? ` · Consent given ${formatWhen(a.consentAt)}` : ""}
          </p>
        </div>
      </div>
    </details>
  );
}

export default function TeacherStudentReport() {
  const { uid = "" } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: reportKey(uid), queryFn: () => apiGet<StudentReport>(`/teacher/students/${uid}`) });

  const review = useMutation({
    mutationFn: ({ id, value }: { id: string; value: Review }) => apiPatch<FlagOut>(`/teacher/flags/${id}`, { review: value } satisfies FlagReviewUpdate),
    onSuccess: (flag) => {
      qc.setQueryData<StudentReport>(reportKey(uid), (old) => (old ? { ...old, flags: old.flags.map((f) => (f.id === flag.id ? flag : f)) } : old));
      void qc.invalidateQueries({ queryKey: ["teacher-students"] });
      void qc.invalidateQueries({ queryKey: ["teacher-overview"] });
      toast.success(`Marked as ${REVIEW_LABEL[flag.review].toLowerCase()}.`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const r = q.isError ? undefined : q.data;

  return (
    <AppShell>
      <Link to="/teacher?tab=students" className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-brand-deep" data-testid="back-to-students-link">
        <ArrowLeft className="size-4" /> All students
      </Link>
      {q.isPending && <PageLoader label="Loading student report…" />}
      {q.isError && (
        <div className="mt-6">
          <ErrorPanel title="Couldn't load this report" message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        </div>
      )}
      {r && (
        <div className="mt-6 flex flex-col gap-8">
          <div>
            <Overline>Student report</Overline>
            <h1 className="mt-2 font-heading text-3xl font-black text-ink" data-testid="report-student-name">
              {r.student.name}
            </h1>
            <p className="text-sm text-slate-600" data-testid="report-student-email">
              {r.student.email}
            </p>
          </div>

          <section>
            <h2 className="mb-3 font-heading text-lg font-semibold text-ink">Knowledge Map</h2>
            <KnowledgeMap data={r.map} height={380} testId="report-knowledge-map" />
          </section>

          <section>
            <h2 className="mb-3 font-heading text-lg font-semibold text-ink">Per-topic progress</h2>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-panel">
              <table className="w-full min-w-[640px] text-sm" data-testid="report-topics-table">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <th className="p-3 font-medium">Topic</th>
                    <th className="p-3 font-medium">Signal</th>
                    <th className="p-3 font-medium">Video watched</th>
                    <th className="p-3 font-medium">Attempts</th>
                    <th className="p-3 font-medium">Retries</th>
                    <th className="p-3 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {r.topics.map((t) => (
                    <tr key={t.topicId} className="border-b border-slate-200 last:border-0" data-testid={`report-topic-${t.topicId}`}>
                      <td className="p-3 font-medium text-ink">{t.title}</td>
                      <td className="p-3">
                        <SignalBadge state={t.state} testId={`report-topic-signal-${t.topicId}`} />
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
                            <div className="h-full bg-brand" style={{ width: `${Math.min(100, t.percentWatched)}%` }} />
                          </div>
                          <span className="font-mono text-xs text-slate-600">
                            {t.videoSkipped ? "Skipped" : `${Math.round(t.percentWatched)}% · ${formatClock(t.watchedSeconds)}`}
                          </span>
                        </div>
                      </td>
                      <td className="p-3 font-mono text-slate-700">{t.attemptsCount}</td>
                      <td className="p-3 font-mono text-slate-700">{t.retryCount}/3</td>
                      <td className="p-3 text-xs">
                        {t.needsHelp && (
                          <span className="inline-flex items-center gap-1 text-red-700">
                            <AlertTriangle className="size-3" /> Needs extra help
                          </span>
                        )}
                        {t.weakPrerequisite && <p className="text-amber-700">Weak prerequisite: {t.weakPrerequisite.title}</p>}
                        {!t.needsHelp && !t.weakPrerequisite && <span className="text-slate-400">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="mb-1 flex items-center gap-2 font-heading text-lg font-semibold text-ink">
              <Flag className="size-4 text-brand-deep" /> Integrity flags
            </h2>
            <p className="mb-3 flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="size-3.5 text-emerald-600" /> Only event type, time and duration are stored — no video. A test terminates after 3 violations.
            </p>
            {r.flags.length === 0 ? (
              <EmptyPanel title="No flags" message="No integrity events were logged for this student." />
            ) : (
              <ul className="flex flex-col gap-2" data-testid="report-flags-list">
                {r.flags.map((f) => {
                  const busy = review.isPending && review.variables?.id === f.id;
                  return (
                    <li key={f.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-panel p-3 sm:flex-row sm:items-center" data-testid={`flag-${f.id}`}>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-ink">{FLAG_LABEL[f.type]}</p>
                        <p className="text-xs text-slate-500">
                          {f.topicTitle} · {formatWhen(f.time)} · lasted {formatClock(f.durationSec)}
                        </p>
                      </div>
                      <span className={cn("w-fit rounded-full border px-2.5 py-0.5 text-xs", REVIEW_STYLE[f.review])} data-testid={`flag-review-status-${f.id}`}>
                        {REVIEW_LABEL[f.review]}
                      </span>
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-slate-300 bg-transparent hover:border-red-400 hover:text-red-700"
                          disabled={busy || f.review === "genuine"}
                          onClick={() => review.mutate({ id: f.id, value: "genuine" })}
                          data-testid={`flag-genuine-${f.id}`}
                        >
                          <Check className="size-3.5" /> Genuine
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-slate-300 bg-transparent hover:border-emerald-400 hover:text-emerald-700"
                          disabled={busy || f.review === "false_alarm"}
                          onClick={() => review.mutate({ id: f.id, value: "false_alarm" })}
                          data-testid={`flag-false-alarm-${f.id}`}
                        >
                          <X className="size-3.5" /> False alarm
                        </Button>
                        {f.review !== "pending" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-slate-500 hover:text-ink"
                            disabled={busy}
                            onClick={() => review.mutate({ id: f.id, value: "pending" })}
                            aria-label="Reset review"
                            data-testid={`flag-reset-${f.id}`}
                          >
                            <RotateCcw className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <h2 className="mb-3 font-heading text-lg font-semibold text-ink">Attempt history</h2>
            {r.attempts.length === 0 ? (
              <EmptyPanel title="No attempts yet" message="This student hasn't completed a test." />
            ) : (
              <div className="flex flex-col gap-2" data-testid="report-attempts-list">
                {r.attempts.map((a) => (
                  <AttemptItem key={a.id} a={a} flags={r.flags.filter((f) => f.attemptId === a.id)} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
