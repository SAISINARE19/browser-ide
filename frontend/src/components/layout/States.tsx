import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import Logo from "./Logo";

export function PageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex flex-col gap-4 py-10" data-testid="page-loader" role="status">
      <div className="flex items-center gap-3 text-sm text-slate-600">
        <Loader2 className="size-4 animate-spin text-brand-deep" />
        {label}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="relative h-28 overflow-hidden rounded-xl border border-slate-200 bg-panel">
            <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-amber-100/40 to-transparent" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function FullPageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="grid min-h-svh place-items-center bg-surface-muted" data-testid="full-page-loader" role="status">
      <div className="flex flex-col items-center gap-4">
        <Logo />
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="size-4 animate-spin text-brand-deep" />
          {label}
        </div>
      </div>
    </div>
  );
}

export function ErrorPanel({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-6" data-testid="error-panel" role="alert">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-600" />
        <div className="flex-1">
          <h3 className="font-heading text-base font-semibold text-red-700">{title}</h3>
          <p className="mt-1 text-sm text-red-700" data-testid="error-panel-message">
            {message}
          </p>
          {onRetry && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="mt-4 border-red-200 bg-transparent text-red-700 hover:bg-red-50 hover:text-ink"
              data-testid="error-retry-button"
            >
              <RotateCcw className="size-4" /> Try again
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyPanel({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-white/80 p-8 text-center" data-testid="empty-panel">
      <Inbox className="mx-auto size-6 text-slate-500" />
      <h3 className="mt-3 font-heading text-base font-semibold text-ink">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
