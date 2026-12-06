import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Lightbulb, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import type { DailyQuiz } from "@/lib/community";
import { cn } from "@/lib/utils";

export const dailyKey = ["community", "daily"];

export default function DailyDiscovery() {
  const qc = useQueryClient();
  const quiz = useQuery({ queryKey: dailyKey, queryFn: () => apiGet<DailyQuiz>("/community/daily"), staleTime: 5 * 60_000 });
  const [answers, setAnswers] = useState<number[]>([]);
  const submit = useMutation({
    mutationFn: () => apiPost<DailyQuiz>("/community/daily/answer", { answers }),
    onSuccess: (data) => {
      qc.setQueryData(dailyKey, data);
      toast.success(`${data.result?.correct}/${data.result?.total} correct · +${data.result?.xp} XP`);
      void qc.invalidateQueries({ queryKey: ["community", "explore"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  if (quiz.isLoading) return <div className="h-64 animate-pulse rounded-3xl bg-white/70" data-testid="daily-loading" />;
  if (!quiz.data) return null;
  const q = quiz.data;
  const result = q.result;
  return (
    <section className="rounded-3xl border border-amber-100 bg-white p-5 shadow-[0_12px_40px_rgba(234,88,12,0.08)] sm:p-6" data-testid="daily-discovery">
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-700">Daily discovery · {q.subject}</p>
      <h2 className="mt-1 font-heading text-lg font-bold text-ink">Topic of the day: {q.topicTitle}</h2>
      <div className="mt-3 flex gap-3 rounded-2xl bg-orange-50/70 p-3 text-sm text-slate-700">
        <Lightbulb className="mt-0.5 size-5 shrink-0 text-orange-500" />
        <p data-testid="daily-fact">{q.fact}</p>
      </div>
      <ol className="mt-4 flex flex-col gap-4">
        {q.questions.map((question, qi) => {
          const review = result?.review[qi];
          return (
            <li key={qi}>
              <p className="text-sm font-semibold text-ink">{qi + 1}. {question.text}</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {question.options.map((opt, oi) => {
                  const picked = result ? review?.chosen === oi : answers[qi] === oi;
                  const correct = review && review.correctIndex === oi;
                  return (
                    <button
                      key={oi}
                      type="button"
                      disabled={!!result}
                      onClick={() => setAnswers((a) => { const n = [...a]; n[qi] = oi; return n; })}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-[border-color,background-color] duration-150",
                        result
                          ? correct ? "border-emerald-300 bg-emerald-50 text-emerald-900" : picked ? "border-rose-300 bg-rose-50 text-rose-800" : "border-slate-100 text-slate-500"
                          : picked ? "border-orange-400 bg-orange-50 text-ink" : "border-amber-100 hover:border-amber-300",
                      )}
                      data-testid={`daily-q${qi}-opt${oi}`}
                    >
                      {result && correct && <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />}
                      {result && picked && !correct && <XCircle className="size-4 shrink-0 text-rose-500" />}
                      {opt}
                    </button>
                  );
                })}
              </div>
              {review?.explanation && <p className="mt-1.5 text-xs text-slate-500">{review.explanation}</p>}
            </li>
          );
        })}
      </ol>
      {result ? (
        <p className="mt-5 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800" data-testid="daily-result">
          You got {result.correct}/{result.total} · +{result.xp} XP. Come back tomorrow for a new topic!
        </p>
      ) : (
        <Button
          className="mt-5 w-full sm:w-auto"
          disabled={answers.filter((a) => a !== undefined).length < q.questions.length || submit.isPending}
          onClick={() => submit.mutate()}
          data-testid="daily-submit-button"
        >
          {submit.isPending && <Loader2 className="size-4 animate-spin" />} Check my answers
        </Button>
      )}
    </section>
  );
}
