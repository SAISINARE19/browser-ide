import { useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import { BadgeIcon, RARITY_STYLE } from "@/components/community/BadgeTile";
import { apiGet } from "@/lib/api";
import type { BadgeInfo } from "@/lib/community";
import { cn } from "@/lib/utils";

/** Celebration card shown when a new badge is earned. */
export default function BadgeUnlock({ name, onClose }: { name: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ["community", "badges"], queryFn: () => apiGet<{ badges: BadgeInfo[] }>("/community/badges") });
  const badge = q.data?.badges.find((b) => b.name === name) ?? { name, desc: "New badge unlocked", icon: "Award", rarity: "Rare" as const, ownedPct: 0 };
  useEffect(() => {
    const id = window.setTimeout(onClose, 5000);
    return () => window.clearTimeout(id);
  }, [onClose]);
  return (
    <motion.div className="fixed inset-0 z-[110] grid place-items-center bg-slate-900/30 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} data-testid="badge-unlock-overlay">
      <motion.div
        className="relative w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-2xl"
        initial={{ scale: 0.6, y: 30, rotate: -4 }}
        animate={{ scale: 1, y: 0, rotate: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 18 }}
        onClick={(e) => e.stopPropagation()}
      >
        {Array.from({ length: 10 }).map((_, i) => (
          <motion.span
            key={i}
            className="absolute left-1/2 top-16 size-2 rounded-full"
            style={{ background: ["#F59E0B", "#F97316", "#A855F7", "#10B981"][i % 4] }}
            initial={{ x: 0, y: 0, opacity: 1 }}
            animate={{ x: Math.cos((i / 10) * Math.PI * 2) * 110, y: Math.sin((i / 10) * Math.PI * 2) * 80, opacity: 0 }}
            transition={{ duration: 1.1, ease: "easeOut", delay: 0.15 }}
          />
        ))}
        <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-orange-600">Badge unlocked</p>
        <motion.div className="mx-auto mt-4 w-fit" initial={{ rotateY: 180 }} animate={{ rotateY: 0 }} transition={{ duration: 0.8 }}>
          <BadgeIcon badge={badge} size="lg" />
        </motion.div>
        <h2 className="mt-4 font-heading text-xl font-black text-ink" data-testid="badge-unlock-name">{badge.name}</h2>
        <p className="mt-1 text-sm text-slate-600">{badge.desc}</p>
        <span className={cn("mt-3 inline-block rounded-full px-3 py-1 font-mono text-[10px] font-semibold uppercase", RARITY_STYLE[badge.rarity].chip)}>{badge.rarity}</span>
        <div className="mt-5 flex justify-center gap-2">
          <Link to="/badges" onClick={onClose} className="rounded-full bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600" data-testid="badge-unlock-view-button">View collection</Link>
          <button type="button" onClick={onClose} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600" data-testid="badge-unlock-close-button">Nice!</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
