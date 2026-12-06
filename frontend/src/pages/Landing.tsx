import { Link, Navigate } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight, Brain, Camera, Network, PlayCircle, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import AppShell, { Overline } from "@/components/layout/AppShell";
import { homeFor, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const STEPS = [
  { icon: PlayCircle, title: "Watch", text: "In-app video from 0.5× to 2×, tracked by watched positions. Skip straight to the test if you already know it." },
  { icon: Camera, title: "Test", text: "5 questions and a short conclusion, with Integrity Mode on." },
  { icon: Brain, title: "Signal", text: "Gemini checks the answers and your own-words conclusion against the key points." },
  { icon: Network, title: "Improve", text: "The Knowledge Map points to the exact prerequisite to revise first." },
];

export default function Landing() {
  const { user, profile, profileStatus } = useAuth();
  if (user && profileStatus === "missing") return <Navigate to="/complete-profile" replace />;
  if (user && profile) return <Navigate to={homeFor(profile.role)} replace />;
  return (
    <AppShell className="pt-12 lg:pt-20">
      <section className="grid items-center gap-12 lg:grid-cols-12">
        <motion.div
          className="lg:col-span-7"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          <Overline>LearnTrace AI · Beyond completion, towards understanding</Overline>
          <h1 className="mt-5 font-heading text-4xl font-black leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
            Finishing a video isn't <span className="lt-grade-text">understanding</span> it.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-700 sm:text-lg">
            Students watch, take a short monitored test and explain the idea in their own words. The AI gives a
            Green, Yellow or Red signal, explains what was missed, and retests with new questions until it clicks.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {user && profile ? (
              <Link to={homeFor(profile.role)} className={cn(buttonVariants({ size: "lg" }), "h-11 px-6")} data-testid="landing-dashboard-link">
                Go to my dashboard <ArrowRight className="size-4" />
              </Link>
            ) : (
              <>
                <Link to="/sign-up" className={cn(buttonVariants({ size: "lg" }), "h-11 px-6")} data-testid="landing-signup-link">
                  Create an account <ArrowRight className="size-4" />
                </Link>
                <Link
                  to="/sign-in"
                  className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-11 border-slate-300 bg-transparent px-6 hover:border-brand hover:text-brand-deep")}
                  data-testid="landing-login-link"
                >
                  Log in
                </Link>
              </>
            )}
          </div>
          <p className="mt-6 flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="size-4 text-emerald-600" /> Camera checks run on-device. No video is recorded or stored — only warning records.
          </p>
        </motion.div>

        <motion.div
          className="relative lg:col-span-5"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.08, ease: "easeOut" }}
        >
          <div className="absolute -inset-6 rounded-3xl bg-[radial-gradient(closest-side,rgba(245,158,11,0.12),transparent)]" />
          <div className="relative rounded-2xl border border-slate-200 bg-panel p-6 shadow-2xl" data-testid="landing-signal-preview">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">Attempt 2 · Stacks</p>
            <div className="mt-4 flex items-center justify-between">
              <div>
                <p className="font-heading text-2xl font-bold text-ink">Partly understood</p>
                <p className="text-sm text-slate-600">Score 64 · conclusion missed "LIFO order"</p>
              </div>
              <span className="grid size-12 place-items-center rounded-xl bg-orange-100 font-heading text-lg font-black text-orange-700">Y</span>
            </div>
            <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <span className="font-semibold text-brand-deep">Illusion alert:</span> you were very sure about an answer that was wrong.
            </div>
            <div className="mt-5 flex items-center gap-2 text-xs text-slate-600">
              {["Arrays", "Linked Lists", "Stacks"].map((t, i) => (
                <span key={t} className="flex items-center gap-2">
                  <span
                    className={cn(
                      "rounded-md border px-2 py-1",
                      i === 0 && "border-emerald-200 text-emerald-700",
                      i === 1 && "border-brand text-brand-deep",
                      i === 2 && "border-orange-200 text-orange-700",
                    )}
                  >
                    {t}
                  </span>
                  {i < 2 && <span className="text-slate-400">→</span>}
                </span>
              ))}
            </div>
            <p className="mt-2 text-xs text-brand-deep">▸ Revise Linked Lists first</p>
          </div>
        </motion.div>
      </section>

      <section className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <motion.div
            key={s.title}
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.25, delay: i * 0.05 }}
            className="group rounded-xl border border-slate-200 bg-panel p-5 transition-colors duration-200 hover:border-slate-400"
            data-testid={`landing-step-${s.title.toLowerCase()}`}
          >
            <div className="flex items-center justify-between">
              <s.icon className="size-5 text-brand-deep" />
              <span className="font-mono text-xs text-slate-400">0{i + 1}</span>
            </div>
            <h3 className="mt-4 font-heading text-lg font-semibold text-ink">{s.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.text}</p>
          </motion.div>
        ))}
      </section>
    </AppShell>
  );
}
