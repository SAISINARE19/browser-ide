import { BookOpen, Code2, GraduationCap, Library, Lightbulb, Sigma, type LucideIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

const ICONS: { Icon: LucideIcon; className: string; delay: string }[] = [
  { Icon: BookOpen, className: "left-[3%] top-[16%] size-14", delay: "0s" },
  { Icon: Code2, className: "left-[4%] top-[44%] size-11", delay: "1.2s" },
  { Icon: Sigma, className: "left-[5%] top-[72%] size-10 hidden md:block", delay: "2.1s" },
  { Icon: GraduationCap, className: "right-[5%] top-[22%] size-14", delay: "0.6s" },
  { Icon: Lightbulb, className: "right-[4%] top-[46%] size-12 hidden md:block", delay: "1.8s" },
  { Icon: Library, className: "right-[6%] top-[74%] size-12 hidden md:block", delay: "2.6s" },
];

const SPARKLES = [
  ["38%", "9%", 1], ["64%", "14%", 0.7], ["86%", "10%", 0.9], ["14%", "30%", 0.6], ["52%", "38%", 0.5],
  ["92%", "62%", 0.7], ["8%", "88%", 0.8], ["72%", "84%", 0.6],
] as const;

// Closed, tangent-continuous loop so the plane never jumps when the animation restarts.
const FLIGHT = "M 900 230 C 1100 170, 1330 220, 1340 380 S 1150 660, 860 640 S 330 700, 260 560 S 700 290, 900 230 Z";
const DUR = "26s";

function Sparkle({ x, y, s, i }: { x: string; y: string; s: number; i: number }) {
  return (
    <svg className="lt-twinkle absolute" style={{ left: x, top: y, width: 18 * s, height: 18 * s, animationDelay: `${i * 0.55}s` }} viewBox="-9 -9 18 18" aria-hidden>
      <path d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2 Z" fill="#F59E0B" />
    </svg>
  );
}

function PaperPlane() {
  const reduced = useReducedMotion();
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden data-testid="paper-plane-layer">
      <defs>
        <mask id="lt-trail-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1440" height="900">
          {[
            [280, 0.3],
            [170, 0.65],
            [80, 1],
          ].map(([len, op]) => (
            <path key={len} d={FLIGHT} pathLength={1000} fill="none" stroke="#FFF" strokeOpacity={op} strokeWidth="16" strokeDasharray={`${len} ${1000 - len}`} strokeDashoffset={reduced ? len : undefined}>
              {!reduced && <animate attributeName="stroke-dashoffset" values={`${len};${len - 1000}`} dur={DUR} repeatCount="indefinite" />}
            </path>
          ))}
        </mask>
      </defs>
      <path d={FLIGHT} fill="none" stroke="#F97316" strokeWidth="2.5" strokeDasharray="7 11" strokeLinecap="round" mask="url(#lt-trail-mask)" opacity="0.75" />
      <g>
        {!reduced && <animateMotion dur={DUR} repeatCount="indefinite" rotate="auto" path={FLIGHT} />}
        <g transform={reduced ? "translate(900 230) rotate(-17)" : undefined}>
          <g className="lt-bank">
            <g transform="scale(1.7)">
              <path d="M20 0 L-14 -13 L-5 0 Z" fill="#F97316" />
              <path d="M20 0 L-5 0 L-14 13 Z" fill="#FB923C" />
              <path d="M20 0 L-5 0 L-8 7 Z" fill="#EA580C" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}

/** Warm cream backdrop for My Learning: peach waves, floating study icons, twinkling sparkles and a looping paper plane. */
export default function LearningBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[linear-gradient(180deg,#FFFBF5_0%,#FFF7ED_55%,#FFF1E3_100%)]" data-testid="learning-backdrop">
      <div className="absolute -left-40 -top-24 h-[520px] w-[720px] rounded-full bg-[radial-gradient(closest-side,rgba(251,146,60,0.18),transparent)] blur-2xl" />
      <div className="absolute -right-32 top-1/3 h-[460px] w-[620px] rounded-full bg-[radial-gradient(closest-side,rgba(253,186,116,0.22),transparent)] blur-2xl" />
      <svg className="lt-wave absolute -bottom-4 left-0 h-[38%] w-[200%]" viewBox="0 0 2880 400" preserveAspectRatio="none" aria-hidden>
        <path d="M0 220 C 360 120, 720 320, 1440 220 S 2520 120, 2880 220 L2880 400 L0 400 Z" fill="#FED7AA" opacity="0.35" />
        <path d="M0 290 C 480 200, 960 360, 1440 290 S 2400 200, 2880 290 L2880 400 L0 400 Z" fill="#FDBA74" opacity="0.22" />
      </svg>
      <svg className="lt-wave-slow absolute -top-6 left-0 h-[22%] w-[200%] rotate-180" viewBox="0 0 2880 300" preserveAspectRatio="none" aria-hidden>
        <path d="M0 160 C 480 60, 960 260, 1440 160 S 2400 60, 2880 160 L2880 300 L0 300 Z" fill="#FFEDD5" opacity="0.55" />
      </svg>
      <PaperPlane />
      {ICONS.map(({ Icon, className, delay }, i) => (
        <Icon key={i} strokeWidth={1.25} className={cn("lt-float-soft absolute text-orange-300/70", className)} style={{ animationDelay: delay }} />
      ))}
      {SPARKLES.map(([x, y, s], i) => <Sparkle key={i} x={x} y={y} s={s} i={i} />)}
    </div>
  );
}
