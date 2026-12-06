import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FastForward, Loader2, RefreshCcw, ShieldAlert, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SignalBadge } from "@/components/evaluation/Signal";
import { apiPost, errorMessage } from "@/lib/api";
import { FLAG_LABEL } from "@/lib/format";
import type { AttemptResult, EndTestResult, ReviewQueueItem, TeacherAttemptDecision } from "@/lib/types";

export const reviewQueueKey = ["teacher-reviews"] as const;
export const liveTestsKey = ["teacher-live-tests"] as const;

export function LiveTests({ rows }: { rows: ReviewQueueItem[] }) {
  const qc = useQueryClient();
  const end = useMutation({
    mutationFn: (attemptId: string) => apiPost<EndTestResult>(`/teacher/attempts/${attemptId}/end`),
    onSuccess: () => {
      toast.success("The student's test ended immediately.");
      void qc.invalidateQueries({ queryKey: liveTestsKey });
      void qc.invalidateQueries({ queryKey: reviewQueueKey });
      void qc.invalidateQueries({ queryKey: ["teacher-overview"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="teacher-live-tests">
      <div className="flex items-center gap-2"><span className="size-2 animate-pulse rounded-full bg-emerald-500" /><h2 className="font-heading text-lg font-bold">Taking a test now</h2></div>
      {rows.length === 0 ? <p className="mt-3 text-sm text-slate-500">No students are taking a test right now.</p> : (
        <ul className="mt-4 space-y-2">{rows.map((row) => (
          <li key={row.attempt.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
            <div className="flex-1"><p className="text-sm font-semibold">{row.studentName}</p><p className="text-xs text-slate-500">{row.topicTitle} · attempt {row.attempt.attemptNo}</p></div>
            <span className="text-xs text-slate-500">{row.attempt.warningCount}/3 violations</span>
            <Button variant="destructive" size="sm" disabled={end.isPending} onClick={() => end.mutate(row.attempt.id)} data-testid={`teacher-end-test-${row.attempt.id}`}>
              {end.isPending && end.variables === row.attempt.id ? <Loader2 className="size-4 animate-spin" /> : <Square className="size-4" />} End test
            </Button>
          </li>
        ))}</ul>
      )}
    </section>
  );
}

export default function ReviewQueue({ rows }: { rows: ReviewQueueItem[] }) {
  if (!rows.length) return <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500" data-testid="teacher-review-queue">No submissions are waiting for review.</section>;
  return <div className="flex flex-col gap-4" data-testid="teacher-review-queue">{rows.map((row) => <ReviewCard key={row.attempt.id} item={row} />)}</div>;
}

function ReviewCard({ item }: { item: ReviewQueueItem }) {
  const [comment, setComment] = useState("");
  const qc = useQueryClient();
  const decide = useMutation({
    mutationFn: (decision: TeacherAttemptDecision["decision"]) => apiPost<AttemptResult>(`/teacher/attempts/${item.attempt.id}/review`, { decision, comment } satisfies TeacherAttemptDecision),
    onSuccess: (attempt) => {
      toast.success(attempt.review?.decision === "approved" ? "Attempt approved." : "A new-question retry is ready for the student.");
      void qc.invalidateQueries({ queryKey: reviewQueueKey });
      void qc.invalidateQueries({ queryKey: ["teacher-overview"] });
      void qc.invalidateQueries({ queryKey: ["teacher-students"] });
      void qc.invalidateQueries({ queryKey: ["teacher-heatmap"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const terminated = item.attempt.status === "terminated";
  return (
    <article className={`rounded-2xl border-2 bg-white p-5 ${terminated ? "border-red-200" : "border-amber-200"}`} data-testid={`review-item-${item.attempt.id}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-700">{item.studentName} · {item.topicTitle}</p>
          <h3 className="mt-1 font-heading text-xl font-bold">{terminated ? "Terminated attempt" : "Submitted for review"}</h3>
        </div>
        {item.attempt.signal ? <SignalBadge state={item.attempt.signal} /> : <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">Not scored</span>}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-500">MCQ result</p><p className="mt-1 font-heading text-xl font-bold">{terminated ? "Not scored" : `${item.attempt.correctCount}/${item.attempt.totalQuestions}`}</p></div>
        <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-500">Video</p><p className="mt-1 flex items-center gap-1 text-sm font-semibold">{item.videoSkipped ? <><FastForward className="size-4 text-amber-600" /> Skipped</> : `${Math.round(item.videoPercent)}% watched`}</p></div>
        <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-500">Violations</p><p className="mt-1 font-heading text-xl font-bold">{item.attempt.warningCount}/3</p></div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div><p className="text-xs font-semibold text-slate-500">Conclusion</p><p className="mt-1 rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm italic text-slate-700">{item.attempt.conclusionText || "(empty)"}</p></div>
        <div><p className="text-xs font-semibold text-slate-500">Violation log</p><ul className="mt-1 space-y-1 text-sm text-slate-700">{item.attempt.violations.length ? item.attempt.violations.map((violation, index) => <li key={`${violation.type}-${index}`} className="flex items-center gap-2"><ShieldAlert className="size-3.5 text-red-500" /> {FLAG_LABEL[violation.type]} · {violation.durationSec.toFixed(1)}s</li>) : <li>No violations</li>}</ul></div>
      </div>
      <Textarea value={comment} onChange={(event) => setComment(event.target.value)} maxLength={500} placeholder="Optional comment for the student" className="mt-4" data-testid={`review-comment-${item.attempt.id}`} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={decide.isPending} onClick={() => decide.mutate("approved")} data-testid={`teacher-approve-button-${item.attempt.id}`}>
          <CheckCircle2 className="size-4" /> {terminated ? "Keep terminated" : "Approve"}
        </Button>
        <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate("retry")} data-testid={`teacher-request-retry-button-${item.attempt.id}`}>
          <RefreshCcw className="size-4" /> {terminated ? "Allow retake" : "Request retry"}
        </Button>
      </div>
    </article>
  );
}