import { Download, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { PublicProfile } from "@/lib/community";

const THEME_COLORS: Record<string, [string, string]> = {
  "theme-sunrise": ["#FDBA74", "#F97316"],
  "theme-ocean": ["#67E8F9", "#2563EB"],
  "theme-forest": ["#86EFAC", "#15803D"],
  "theme-candy": ["#F9A8D4", "#A855F7"],
  "theme-galaxy": ["#4338CA", "#0F172A"],
};

function drawCard(p: PublicProfile): string {
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 630;
  const ctx = c.getContext("2d")!;
  const [a, b] = THEME_COLORS[p.equipped.theme ?? "theme-sunrise"] ?? THEME_COLORS["theme-sunrise"];
  const g = ctx.createLinearGradient(0, 0, 1200, 630);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath();
  ctx.roundRect(60, 60, 1080, 510, 40);
  ctx.fill();
  ctx.fillStyle = "#FB923C";
  ctx.beginPath();
  ctx.arc(200, 230, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#FFF7ED";
  ctx.font = "bold 80px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText((p.name[0] ?? "L").toUpperCase(), 200, 258);
  ctx.textAlign = "left";
  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 64px sans-serif";
  ctx.fillText(p.name, 330, 205);
  ctx.fillStyle = "#C2410C";
  ctx.font = "600 30px monospace";
  ctx.fillText(`${(p.level ?? "Learner").toUpperCase()} · @${p.username}`, 330, 255);
  const stats: [string, string][] = [
    [String(p.xp ?? "—"), "XP"],
    [String(p.bestStreak ?? "—"), "best streak"],
    [String(p.badges?.length ?? "—"), "badges"],
    [String(p.understoodTopics?.length ?? "—"), "topics understood"],
  ];
  stats.forEach(([v, l], i) => {
    const x = 120 + i * 260;
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 58px sans-serif";
    ctx.fillText(v, x, 420);
    ctx.fillStyle = "#64748B";
    ctx.font = "26px sans-serif";
    ctx.fillText(l, x, 460);
  });
  const pinned = (p.pinnedBadges ?? []).map((x) => x.name).join("  ·  ");
  if (pinned) {
    ctx.fillStyle = "#EA580C";
    ctx.font = "600 26px sans-serif";
    ctx.fillText(`★ ${pinned}`, 120, 530);
  }
  ctx.fillStyle = "#94A3B8";
  ctx.font = "24px sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("LearnTrace AI · verified understanding", 1100, 530);
  return c.toDataURL("image/png");
}

export default function ShareProfile({ profile }: { profile: PublicProfile }) {
  const url = `${window.location.origin}/u/${profile.username}`;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        size="sm"
        className="border-amber-200 bg-white"
        onClick={() => void navigator.clipboard.writeText(url).then(() => toast.success("Profile link copied"))}
        data-testid="share-copy-link-button"
      >
        <Link2 className="size-4" /> Copy link
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="border-amber-200 bg-white"
        onClick={() => {
          const a = document.createElement("a");
          a.href = drawCard(profile);
          a.download = `${profile.username}-learntrace.png`;
          a.click();
        }}
        data-testid="share-download-card-button"
      >
        <Download className="size-4" /> Profile card
      </Button>
    </div>
  );
}
