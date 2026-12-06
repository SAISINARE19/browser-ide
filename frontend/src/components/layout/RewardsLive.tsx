import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { useAuth, meKey } from "@/lib/auth";
import { apiGet } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import type { Profile } from "@/lib/types";
import BadgeUnlock from "@/components/community/BadgeUnlock";

export default function RewardsLive() {
  const { user, profile } = useAuth();
  const previous = useRef<{ xp: number; badges: string[] } | null>(null);
  const [burst, setBurst] = useState(0);
  const [unlocked, setUnlocked] = useState<string[]>([]);
  useEffect(() => {
    if (!user || profile?.role !== "student") return;
    const check = async () => {
      if (document.hidden) return;
      const data = await apiGet<Profile>("/me").catch(() => null);
      if (!data) return;
      const next = { xp: Number(data.xp ?? 0), badges: data.badges ?? [] };
      if (previous.current) {
        const gained = next.xp - previous.current.xp;
        const newBadges = next.badges.filter((badge) => !previous.current?.badges.includes(badge));
        if (gained > 0 || newBadges.length) {
          toast.success(newBadges.length ? `Badge earned: ${newBadges.join(", ")} · +${gained} XP` : `+${gained} XP earned`);
          setBurst((value) => value + 1);
          if (newBadges.length) setUnlocked((u) => [...u, ...newBadges]);
          void queryClient.invalidateQueries({ queryKey: ["community"] });
          window.setTimeout(() => setBurst(0), 1600);
          void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        }
      }
      previous.current = next;
      queryClient.setQueryData<Profile>(meKey(user.uid), (old) => old ? { ...old, ...data } : old);
    };
    void check();
    const id = window.setInterval(() => void check(), 8_000);
    return () => window.clearInterval(id);
  }, [user, profile?.role]);
  return (
    <>
    <AnimatePresence>{unlocked[0] && <BadgeUnlock key={unlocked[0]} name={unlocked[0]} onClose={() => setUnlocked((u) => u.slice(1))} />}</AnimatePresence>
    <AnimatePresence>
      {burst > 0 && (
        <motion.div className="pointer-events-none fixed inset-0 z-[100]" initial={{ opacity: 1 }} exit={{ opacity: 0 }} data-testid="confetti-reward-container">
          {Array.from({ length: 18 }).map((_, index) => (
            <motion.span
              key={`${burst}-${index}`}
              className="absolute left-1/2 top-20 size-2 rounded-sm"
              style={{ background: ["#F59E0B", "#10B981", "#F97316"][index % 3] }}
              initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
              animate={{ x: (index - 9) * 24, y: 170 + (index % 5) * 18, rotate: 240, opacity: 0 }}
              transition={{ duration: 1.2, ease: "easeOut" }}
            />
          ))}
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}