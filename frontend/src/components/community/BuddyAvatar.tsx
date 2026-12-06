import type { Equipped } from "@/lib/community";
import { cn } from "@/lib/utils";

export const THEMES: Record<string, string> = {
  "theme-sunrise": "linear-gradient(135deg,#FED7AA 0%,#FB923C 55%,#F97316 100%)",
  "theme-ocean": "linear-gradient(135deg,#A5F3FC 0%,#38BDF8 50%,#2563EB 100%)",
  "theme-forest": "linear-gradient(135deg,#BBF7D0 0%,#4ADE80 50%,#15803D 100%)",
  "theme-candy": "linear-gradient(135deg,#FBCFE8 0%,#F472B6 50%,#A855F7 100%)",
  "theme-galaxy": "radial-gradient(circle at 20% 30%,#6366F1 0%,transparent 40%),linear-gradient(135deg,#312E81 0%,#0F172A 100%)",
};

const FRAMES: Record<string, string> = {
  "frame-gold": "bg-[conic-gradient(#FCD34D,#F59E0B,#FDE68A,#D97706,#FCD34D)]",
  "frame-sparkle": "bg-[conic-gradient(#F0ABFC,#60A5FA,#FDE68A,#F0ABFC)] animate-[spin_6s_linear_infinite]",
  "frame-flame": "bg-[conic-gradient(#F97316,#EF4444,#FACC15,#F97316)] animate-[spin_4s_linear_infinite]",
};

function Outfit({ id }: { id?: string }) {
  if (id === "outfit-cap") return <g><path d="M22 20 L50 9 L78 20 L50 31 Z" fill="#0F172A" /><path d="M74 21 L76 34" stroke="#F59E0B" strokeWidth="2.5" /><circle cx="76" cy="36" r="3" fill="#F59E0B" /></g>;
  if (id === "outfit-headphones") return <g fill="none"><path d="M24 44 Q24 16 50 16 Q76 16 76 44" stroke="#1E293B" strokeWidth="5" /><rect x="17" y="40" width="11" height="17" rx="5" fill="#F97316" /><rect x="72" y="40" width="11" height="17" rx="5" fill="#F97316" /></g>;
  if (id === "outfit-wizard") return <g><path d="M30 24 L50 -4 L70 24 Z" fill="#7C3AED" /><ellipse cx="50" cy="24" rx="26" ry="5" fill="#6D28D9" /><circle cx="50" cy="10" r="2.5" fill="#FDE68A" /><circle cx="58" cy="17" r="1.8" fill="#FDE68A" /></g>;
  if (id === "outfit-crown") return <g><path d="M30 24 L33 8 L42 17 L50 4 L58 17 L67 8 L70 24 Z" fill="#FACC15" stroke="#D97706" strokeWidth="1.5" /><circle cx="50" cy="15" r="2.5" fill="#EF4444" /></g>;
  return null;
}

/** "Byte" buddy avatar wearing the equipped outfit, inside the equipped frame. */
export default function BuddyAvatar({ equipped, size = 96, photo, className }: { equipped?: Equipped; size?: number; photo?: string | null; className?: string }) {
  const frame = equipped?.frame && FRAMES[equipped.frame];
  return (
    <span className={cn("relative inline-grid shrink-0 place-items-center rounded-full p-1", frame || "bg-white", className)} style={{ width: size, height: size }} data-testid="buddy-avatar">
      <span className="relative grid size-full place-items-center overflow-hidden rounded-full bg-[#FFF7ED]">
        {photo ? (
          <img src={photo} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <svg viewBox="-4 -8 108 112" className="size-[88%]" aria-hidden>
            <rect x="22" y="22" width="56" height="50" rx="18" fill="#FB923C" />
            <rect x="30" y="32" width="40" height="30" rx="11" fill="#FFF7ED" />
            <circle cx="41" cy="46" r="5" fill="#0F172A" /><circle cx="59" cy="46" r="5" fill="#0F172A" />
            <circle cx="42.5" cy="44.5" r="1.6" fill="#fff" /><circle cx="60.5" cy="44.5" r="1.6" fill="#fff" />
            <path d="M44 55 Q50 60 56 55" stroke="#0F172A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <rect x="30" y="72" width="40" height="28" rx="12" fill="#F59E0B" />
            <Outfit id={equipped?.outfit} />
          </svg>
        )}
      </span>
      {photo && equipped?.outfit && equipped.outfit !== "outfit-none" && (
        <svg viewBox="0 -8 100 50" className="absolute -top-[18%] left-1/2 w-[70%] -translate-x-1/2" aria-hidden><Outfit id={equipped.outfit} /></svg>
      )}
    </span>
  );
}
