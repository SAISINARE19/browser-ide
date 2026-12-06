import { AlertOctagon, CheckCircle2, CircleDashed, CircleHelp, ShieldAlert, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SIGNAL_META } from "@/lib/format";
import type { AttemptResult, MapState } from "@/lib/types";
import { cn } from "@/lib/utils";

export function SignalBadge({ state, testId, className }: { state: MapState; testId?: string; className?: string }) {
  const meta = SIGNAL_META[state];
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", meta.badge, className)}
      data-testid={testId ?? `signal-badge-${state.replace(" ", "-")}`}
    >
      <span className={cn("size-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

const ICONS = { green: CheckCircle2, yellow: CircleHelp, red: AlertOctagon, "not started": CircleDashed };

export function SignalCard({ attempt }: { attempt: AttemptResult }) {
  const state: MapState = attempt.signal ?? "not started";
  const meta = SIGNAL_META[state];
  const Icon = ICONS[state];
  const headline =
    state === "green"
      ? "You understood this topic."
      : state === "yellow"
        ? "You partly understood this topic."
        : "This topic isn't clear yet.";
  return (
    <div
      className={cn("relative overflow-hidden rounded-2xl border-2 bg-panel p-6 sm:p-8", meta.border, meta.glow)}
      data-testid="signal-card"
      data-signal={state}
    >
      <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full opacity-20 blur-3xl" style={{ background: meta.hex }} />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="grid size-14 shrink-0 place-items-center rounded-xl border border-slate-200" style={{ background: `${meta.hex}22` }}>
            <Icon className="size-7" style={{ color: meta.hex }} />
          </div>
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em]" style={{ color: meta.hex }} data-testid="signal-card-label">
              {meta.short} signal · {meta.label}
            </p>
            <h2 className="mt-1 font-heading text-2xl font-bold tracking-tight text-ink sm:text-3xl">{headline}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {attempt.basicChecking && (
                <Badge variant="outline" className="border-slate-400 text-slate-700" data-testid="basic-checking-badge">
                  <ShieldAlert className="size-3" /> Basic checking (AI unavailable)
                </Badge>
              )}
              {!attempt.basicChecking && (
                <Badge variant="outline" className="border-amber-300 text-brand-deep" data-testid="ai-evaluated-badge">
                  <Sparkles className="size-3" /> Evaluated by Gemini
                </Badge>
              )}
              {attempt.needsReview && (
                <Badge variant="outline" className="border-amber-300 text-amber-700" data-testid="needs-review-badge">
                  Needs review
                </Badge>
              )}
              {attempt.mode === "alternative" && (
                <Badge variant="outline" className="border-slate-400 text-slate-700" data-testid="alternative-mode-badge">
                  Teacher-approved no-camera test
                </Badge>
              )}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:min-w-[300px]">
          <Stat label="Score" value={`${attempt.score ?? 0}`} suffix="/100" testId="signal-card-score" />
          <Stat label="MCQ" value={`${attempt.correctCount}/${attempt.totalQuestions}`} testId="signal-card-mcq" />
          <Stat label="Conclusion" value={`${attempt.conclusionScore ?? 0}`} suffix="/100" testId="signal-card-conclusion" />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, suffix, testId }: { label: string; value: string; suffix?: string; testId: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-surface-muted px-3 py-3">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">{label}</p>
      <p className="mt-1 font-heading text-xl font-bold text-ink" data-testid={testId}>
        {value}
        {suffix && <span className="text-xs font-normal text-slate-500">{suffix}</span>}
      </p>
    </div>
  );
}

export function IllusionAlert({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return null;
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-5" data-testid="illusion-alert" role="alert">
      <div className="flex items-start gap-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-100">
          <Sparkles className="size-5 text-brand-deep" />
        </div>
        <div>
          <h3 className="font-heading text-base font-semibold text-amber-900">Strong quiz, weak explanation</h3>
          <p className="mt-0.5 text-sm text-amber-900">
            Your MCQ result was high, but the written conclusion was weak or generic:
          </p>
          <ul className="mt-2 space-y-1 text-sm text-amber-900">
            {reasons.map((r) => (
              <li key={r} className="flex gap-2">
                <span className="text-brand-deep">▸</span>
                {r}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
