import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Hourglass, RotateCcw, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import AppShell from "@/components/layout/AppShell";
import BackButton from "@/components/layout/BackButton";
import { ErrorPanel, PageLoader } from "@/components/layout/States";
import { IllusionAlert, SignalCard } from "@/components/evaluation/Signal";
import { apiGet, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePoll } from "@/lib/live";
import type { AttemptResult } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function AttemptResultPage() {
  const { attemptId = "" } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["attempt", attemptId], queryFn: () => apiGet<AttemptResult>(`/student/attempts/${attemptId}`) });
  usePoll(() => void qc.invalidateQueries({ queryKey: ["attempt", attemptId] }), 10_000, !!user && !!attemptId);
  const attempt = q.isError ? undefined : q.data;

  return (
    <AppShell>
      <BackButton to={attempt ? `/student/topics/${attempt.topicId}` : "/student"} label="Back to topic" />
      {q.isPending && <PageLoader label="Loading your result…" />}
      {q.isError && <div className="mt-6"><ErrorPanel title="Couldn't load this result" message={errorMessage(q.error)} onRetry={() => void q.refetch()} /></div>}
      {attempt && <ResultBody attempt={attempt} />}
    </AppShell>
  );
}

function ResultBody({ attempt }: { attempt: AttemptResult }) {
  const terminated = attempt.status === "terminated" || (attempt.status === "reviewed" && attempt.nextAction === "terminated");
  if (terminated || (attempt.terminatedBy && attempt.review?.decision !== "retry")) return <Terminated attempt={attempt} />;
  return (
    <div className="mt-6 flex flex-col gap-6" data-testid="attempt-result">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber-700">{attempt.topicTitle} · Attempt {attempt.attemptNo}</p>
        <h1 className="mt-2 font-heading text-3xl font-black text-slate-950" data-testid="result-title">
          {attempt.status === "submitted" ? "Submitted, waiting for teacher review" : attempt.review?.decision === "approved" ? "Topic completed" : "Retry requested"}
        </h1>
      </div>
      {attempt.signal && <SignalCard attempt={attempt} />}
      <IllusionAlert reasons={attempt.illusionReasons} />

      {attempt.status === "submitted" && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-6" data-testid="awaiting-teacher-review">
          <p className="flex items-center gap-2 font-heading text-lg font-bold text-amber-950"><Hourglass className="size-5" /> Submitted, waiting for teacher review</p>
          <p className="mt-2 text-sm text-amber-900">Your AI signal has already updated the Knowledge Map. Completion and the next topic unlock only after your teacher approves this attempt.</p>
        </section>
      )}

      {attempt.status === "reviewed" && attempt.review?.decision === "approved" && (
        <section className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6" data-testid="teacher-approved-result">
          <p className="flex items-center gap-2 font-heading text-lg font-bold text-emerald-900"><ShieldCheck className="size-5" /> Approved by your teacher</p>
          {attempt.review.comment && <p className="mt-2 text-sm text-emerald-800">“{attempt.review.comment}”</p>}
          <Link to={attempt.nextTopic ? `/student/topics/${attempt.nextTopic.id}` : "/student"} className={cn(buttonVariants({ size: "lg" }), "mt-5")} data-testid="approved-next-step-button">
            {attempt.nextTopic ? `Start ${attempt.nextTopic.title}` : "Back to my learning"} <ArrowRight className="size-4" />
          </Link>
        </section>
      )}

      {attempt.status === "reviewed" && attempt.review?.decision === "retry" && (
        <section className="rounded-2xl border border-orange-300 bg-orange-50 p-6" data-testid="teacher-retry-result">
          <h2 className="font-heading text-lg font-bold text-orange-950">Your teacher requested another try</h2>
          {attempt.review.comment && <p className="mt-2 text-sm text-orange-900">Teacher comment: “{attempt.review.comment}”</p>}
          {attempt.explanation && <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{attempt.explanation}</p>}
          <Link to={attempt.nextAction === "rewatch" ? `/student/topics/${attempt.topicId}` : attempt.nextAction === "revise_prerequisite" ? `/student/topics/${attempt.weakPrerequisite?.id}` : `/student/topics/${attempt.topicId}/test`} className={cn(buttonVariants({ size: "lg" }), "mt-5")} data-testid="start-retry-button">
            <RotateCcw className="size-4" /> {attempt.nextAction === "rewatch" ? "Rewatch the lesson" : attempt.nextAction === "revise_prerequisite" ? `Revise ${attempt.weakPrerequisite?.title}` : "Start a new-question retry"}
          </Link>
        </section>
      )}

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="ai-feedback">
          <h2 className="font-heading text-lg font-bold">AI feedback</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">{attempt.aiFeedback || "This attempt was not scored."}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="your-conclusion">
          <h2 className="font-heading text-lg font-bold">Your conclusion</h2>
          <p className="mt-2 whitespace-pre-line text-sm italic text-slate-600">{attempt.conclusionText || "(empty)"}</p>
        </div>
      </section>

      {!!attempt.answers.length && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6" data-testid="answer-review">
          <h2 className="font-heading text-lg font-bold">Answer review</h2>
          <ol className="mt-4 space-y-3">
            {attempt.answers.map((answer, index) => (
              <li key={answer.questionId} className="rounded-xl border border-slate-100 bg-slate-50 p-4" data-testid={`answer-review-${index}`}>
                <div className="flex gap-3">
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", answer.correct ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700")}>{answer.correct ? <Check className="size-4" /> : <X className="size-4" />}</span>
                  <div><p className="text-sm font-semibold">{answer.text}</p><p className="mt-1 text-xs text-slate-600">Your answer: {answer.selectedIndex == null ? "No answer" : answer.options[answer.selectedIndex]}</p></div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function Terminated({ attempt }: { attempt: AttemptResult }) {
  const retake = attempt.review?.decision === "retry";
  return (
    <section className="mx-auto mt-10 max-w-2xl rounded-3xl border-2 border-red-300 bg-white p-8 shadow-[0_18px_60px_rgba(220,38,38,0.12)]" data-testid="terminated-result">
      <ShieldAlert className="size-10 text-red-600" />
      <h1 className="mt-4 font-heading text-2xl font-black">Test ended due to repeated violations. Your teacher has been notified</h1>
      <p className="mt-2 text-sm text-slate-600">This attempt was not scored red. Only the event type, time and duration were saved; camera video was never recorded.</p>
      {retake ? (
        <><p className="mt-4 text-sm font-semibold text-emerald-700">Your teacher allowed a retake.</p><Link to={`/student/topics/${attempt.topicId}/test`} className={cn(buttonVariants({ size: "lg" }), "mt-4")} data-testid="retake-terminated-button"><RotateCcw className="size-4" /> Start retake</Link></>
      ) : (
        <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-900"><Hourglass className="size-4" /> {attempt.review ? "Your teacher kept this attempt terminated." : "Waiting for your teacher's decision"}</p>
      )}
    </section>
  );
}