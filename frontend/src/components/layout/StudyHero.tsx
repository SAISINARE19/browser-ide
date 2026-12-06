import { motion, useReducedMotion } from "motion/react";
import { BookOpen, GraduationCap, Lightbulb, Sparkles } from "lucide-react";

const STUDY_BG =
  "https://images.unsplash.com/photo-1769794371055-54436b54577e?crop=entropy&cs=srgb&fm=jpg&q=85";

const FLOATERS = [
  { Icon: BookOpen, left: "10%", top: "66%", delay: 0 },
  { Icon: Lightbulb, left: "78%", top: "18%", delay: 0.6 },
  { Icon: GraduationCap, left: "68%", top: "70%", delay: 1.1 },
  { Icon: Sparkles, left: "22%", top: "14%", delay: 1.6 },
];

/** Study-themed hero for the auth screens: a warm desk photo with soft amber/ink overlay and gently floating study icons. */
export default function StudyHero() {
  const reduced = useReducedMotion();
  return (
    <div
      className="relative h-64 overflow-hidden rounded-[2rem] border border-amber-900/15 shadow-[0_20px_50px_rgba(15,23,42,0.18)]"
      data-testid="study-hero"
    >
      <img
        src={STUDY_BG}
        alt="A desk with an open book and study notes"
        className="absolute inset-0 size-full object-cover"
        loading="eager"
      />
      <div className="absolute inset-0 bg-[linear-gradient(160deg,rgba(15,10,2,0.78)_0%,rgba(146,64,14,0.55)_45%,rgba(245,158,11,0.3)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_15%,rgba(255,255,255,0.18),transparent_45%)]" />

      {FLOATERS.map(({ Icon, left, top, delay }, index) => (
        <motion.div
          key={left}
          className="absolute grid size-9 place-items-center rounded-xl border border-white/25 bg-white/15 text-amber-50 backdrop-blur-sm"
          style={{ left, top }}
          animate={reduced ? undefined : { y: [0, -9, 0], rotate: index % 2 === 0 ? [0, 4, 0] : [0, -4, 0] }}
          transition={{ duration: 5 + index, repeat: Infinity, ease: "easeInOut", delay }}
          data-testid={`study-hero-icon-${index}`}
        >
          <Icon className="size-4" />
        </motion.div>
      ))}

      <div className="absolute inset-x-6 bottom-5 flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-amber-100">A clear path to real understanding</p>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-semibold text-amber-50 backdrop-blur-sm">
          <GraduationCap className="size-3.5" /> Study mode
        </span>
      </div>
    </div>
  );
}
