import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import LearningBackdrop from "@/components/learning/LearningBackdrop";
import Navbar from "./Navbar";
import RewardsLive from "./RewardsLive";
import { motion } from "motion/react";

function DefaultBackdrop() {
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(#CBD5E1_1px,transparent_1px)] opacity-[0.05] [background-size:22px_22px]" />
      <div className="pointer-events-none fixed inset-0 z-0 bg-[linear-gradient(135deg,transparent_0%,rgba(15,23,42,0.015)_50%,transparent_100%)]" />
      <div className="pointer-events-none fixed -left-40 top-0 z-0 h-[460px] w-[640px] rounded-full bg-[radial-gradient(closest-side,rgba(245,158,11,0.14),transparent)] blur-2xl" />
      <div className="pointer-events-none fixed -right-32 top-1/3 z-0 h-[380px] w-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(236,72,153,0.08),transparent)] blur-2xl" />
      <div className="pointer-events-none fixed bottom-0 left-1/4 z-0 h-[320px] w-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(16,185,129,0.09),transparent)] blur-2xl" />
    </>
  );
}

interface Props {
  children: ReactNode;
  className?: string;
  theme?: "default" | "learning";
}

export default function AppShell({ children, className, theme = "default" }: Props) {
  return (
    <div className={cn("relative min-h-svh overflow-hidden", theme === "learning" ? "bg-[#FFFBF5]" : "bg-surface-muted")}>
      {theme === "learning" ? <LearningBackdrop /> : <DefaultBackdrop />}
      <Navbar />
      <RewardsLive />
      <motion.main
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className={cn("relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 lg:px-8", className)}
      >
        {children}
      </motion.main>
    </div>
  );
}

export function Overline({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("font-mono text-xs font-semibold uppercase tracking-[0.2em] text-amber-700", className)}>{children}</p>
  );
}
