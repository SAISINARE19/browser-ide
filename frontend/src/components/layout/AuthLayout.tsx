import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import LoginBuddies from "@/components/auth/LoginBuddies";
import Logo from "./Logo";

interface Props {
  title: string;
  subtitle: string;
  children: ReactNode;
  bare?: boolean;
}

export default function AuthLayout({ title, subtitle, children, bare }: Props) {
  return (
    <div className="relative min-h-svh overflow-x-hidden bg-[#FFFBF5]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_8%,rgba(251,146,60,0.14),transparent_40%),radial-gradient(circle_at_90%_92%,rgba(253,186,116,0.18),transparent_42%)]" />
      <div className="relative mx-auto grid min-h-svh max-w-6xl items-center gap-6 px-4 py-8 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
        <div className="flex flex-col items-center gap-6 lg:items-start">
          <Link to="/" data-testid="auth-logo-link" className="transition-transform duration-200 hover:-translate-y-0.5">
            <Logo />
          </Link>
          <div className="w-full max-w-[280px] sm:max-w-[360px] lg:max-w-[500px]">
            <LoginBuddies />
          </div>
          <div className="hidden text-center lg:block lg:text-left">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber-700">Watch → Test → Signal → Improve</p>
            <h2 className="mt-3 max-w-md font-heading text-2xl font-black leading-tight tracking-tight text-ink">
              Measure what you <span className="lt-grade-text">understood</span>, not what you finished.
            </h2>
          </div>
        </div>
        <section className="flex justify-center lg:justify-end">
          {bare ? (
            <div className="flex animate-rise flex-col items-center">{children}</div>
          ) : (
            <div className="w-full max-w-md animate-rise rounded-3xl border border-amber-100 bg-white p-6 shadow-[0_18px_50px_rgba(234,88,12,0.08)] sm:p-8">
              <h1 className="font-heading text-3xl font-black tracking-tight text-ink">{title}</h1>
              <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
              <div className="mt-8 flex flex-col gap-5">{children}</div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function FormError({ message, testId = "form-error" }: { message: string | null; testId?: string }) {
  if (!message) return null;
  return (
    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" data-testid={testId}>
      {message}
    </p>
  );
}
