import type { TestQuestion } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface AnswerDraft {
  selectedIndex: number | null;
}

export default function MCQCard({
  index,
  question,
  value,
  onChange,
  disabled,
}: {
  index: number;
  question: TestQuestion;
  value: AnswerDraft;
  onChange: (v: AnswerDraft) => void;
  disabled: boolean;
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-panel p-5 sm:p-6" data-testid={`mcq-card-${index}`}>
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-amber-700">Question {index + 1}</p>
      <h3 className="mt-2 font-heading text-lg font-semibold leading-snug text-ink" data-testid={`mcq-question-${index}`}>
        {question.text}
      </h3>
      <div className="mt-4 grid gap-2" role="radiogroup" aria-label={`Answer for question ${index + 1}`}>
        {question.options.map((opt, i) => {
          const selected = value.selectedIndex === i;
          return (
            <button
              key={opt}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange({ ...value, selectedIndex: i })}
              data-testid={`mcq-option-${index}-${i}`}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-[border-color,background-color] duration-150 disabled:cursor-not-allowed disabled:opacity-60",
                selected ? "border-brand bg-amber-100 text-ink" : "border-slate-200 bg-surface-muted text-slate-700 hover:border-slate-400",
              )}
            >
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-md border font-mono text-xs",
                  selected ? "border-brand bg-brand text-ink" : "border-slate-300 text-slate-500",
                )}
              >
                {String.fromCharCode(65 + i)}
              </span>
              {opt}
            </button>
          );
        })}
      </div>
    </article>
  );
}
