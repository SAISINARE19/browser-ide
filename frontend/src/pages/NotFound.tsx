import { Link } from "react-router-dom";
import { buttonVariants } from "@/components/ui/button";
import AppShell from "@/components/layout/AppShell";

export default function NotFound() {
  return (
    <AppShell>
      <div className="py-24" data-testid="not-found-page">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber-700">404</p>
        <h1 className="mt-3 font-heading text-4xl font-black text-ink">This page doesn't exist.</h1>
        <p className="mt-2 text-slate-600">The link may be old, or the page was moved.</p>
        <Link to="/" className={`${buttonVariants()} mt-6`} data-testid="not-found-home-link">
          Back to start
        </Link>
      </div>
    </AppShell>
  );
}
