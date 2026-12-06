import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, CalendarDays, Flame, GraduationCap, Heart, Lock, Pencil, ShieldCheck, ShoppingBag, Sparkles, Star, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import AppShell from "@/components/layout/AppShell";
import BackButton from "@/components/layout/BackButton";
import ActivityFeed from "@/components/community/ActivityFeed";
import { BadgeIcon, RARITY_STYLE } from "@/components/community/BadgeTile";
import BuddyAvatar, { THEMES } from "@/components/community/BuddyAvatar";
import EditProfileDialog from "@/components/community/EditProfileDialog";
import Heatmap from "@/components/community/Heatmap";
import ShareProfile from "@/components/community/ShareProfile";
import { Button } from "@/components/ui/button";
import { ApiError, apiDelete, apiGet, apiPost, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { PublicProfile } from "@/lib/community";
import { cn } from "@/lib/utils";

function Card({ title, children, testId, icon: Icon }: { title: string; children: React.ReactNode; testId: string; icon: typeof Award }) {
  return (
    <section className="rounded-3xl border border-amber-100 bg-white p-5 shadow-[0_12px_40px_rgba(234,88,12,0.07)]" data-testid={testId}>
      <h2 className="flex items-center gap-2 font-heading text-base font-bold text-ink"><Icon className="size-4 text-orange-500" />{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Ring({ value, total, label }: { value: number; total: number; label: string }) {
  const pct = total ? value / total : 0;
  const r = 30, c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 72 72" className="size-16 -rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" stroke="#FFEDD5" strokeWidth="8" />
        <circle cx="36" cy="36" r={r} fill="none" stroke="#F97316" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} className="transition-[stroke-dasharray] duration-700" />
      </svg>
      <div>
        <p className="font-heading text-sm font-bold text-ink">{label}</p>
        <p className="text-xs text-slate-500">{value}/{total} understood</p>
      </div>
    </div>
  );
}

const hiddenNote = <p className="text-sm text-slate-400">Hidden by this learner.</p>;

export default function PublicProfilePage() {
  const { username = "" } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ["community", "profile", username];
  const q = useQuery({ queryKey: key, queryFn: () => apiGet<PublicProfile>(`/community/profiles/${username}`), retry: false });
  const [editing, setEditing] = useState(false);
  const follow = useMutation({
    mutationFn: (on: boolean) => (on ? apiPost(`/community/follow/${q.data?.uid}`) : apiDelete(`/community/follow/${q.data?.uid}`)),
    onSuccess: (_, on) => { toast.success(on ? "Following" : "Unfollowed"); void qc.invalidateQueries({ queryKey: key }); },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (q.isError) {
    const status = q.error instanceof ApiError ? q.error.status : 0;
    return (
      <AppShell theme="learning">
        <BackButton to="/explore" label="Back" />
        <div className="mx-auto mt-16 max-w-md rounded-3xl border border-amber-100 bg-white p-8 text-center shadow-sm" data-testid="profile-unavailable">
          <Lock className="mx-auto size-10 text-orange-400" />
          <h1 className="mt-4 font-heading text-xl font-bold text-ink">{status === 403 ? "This profile is private" : "Learner not found"}</h1>
          <p className="mt-2 text-sm text-slate-500">{status === 403 ? "Only they and their teacher can see it." : "Check the link and try again."}</p>
        </div>
      </AppShell>
    );
  }
  const p = q.data;
  if (!p) return <AppShell theme="learning"><div className="h-72 animate-pulse rounded-3xl bg-white/70" /></AppShell>;
  const self = p.relation === "self";
  const theme = THEMES[p.equipped.theme ?? "theme-sunrise"] ?? THEMES["theme-sunrise"];
  const stats = [
    { label: "XP", value: p.xp, icon: Sparkles },
    { label: "Streak", value: p.streak === null ? null : `${p.streak}d`, icon: Flame },
    { label: "Best streak", value: p.bestStreak === null ? null : `${p.bestStreak}d`, icon: Star },
    { label: "Kudos", value: p.kudosReceived, icon: Heart },
  ];

  return (
    <AppShell theme="learning">
      <div className="flex items-center justify-between gap-3">
        <BackButton to="/explore" label="Back" />
        {self && (
          <div className="flex gap-2">
            <Link to="/shop" className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-white px-3 py-1.5 text-sm font-semibold text-ink hover:border-orange-400" data-testid="profile-shop-link"><ShoppingBag className="size-4" />XP shop</Link>
            <Button size="sm" onClick={() => setEditing(true)} data-testid="profile-edit-button"><Pencil className="size-4" />Edit profile</Button>
          </div>
        )}
      </div>

      <section className="mt-6 overflow-hidden rounded-[2rem] border border-amber-100 bg-white shadow-[0_18px_50px_rgba(234,88,12,0.1)]" data-testid="public-profile-header">
        <div className="relative h-36 sm:h-44" style={{ background: theme }}>
          <svg className="absolute inset-0 h-full w-full opacity-30" viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden><path d="M0 70 C 100 30, 200 100, 400 50 L400 100 L0 100 Z" fill="#fff" /></svg>
        </div>
        <div className="flex flex-col gap-5 px-5 pb-6 sm:flex-row sm:items-end sm:px-8">
          <div className="-mt-14 sm:-mt-16"><BuddyAvatar equipped={p.equipped} photo={p.photoURL} size={120} className="shadow-lg" /></div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-3xl font-black tracking-tight text-ink" data-testid="public-profile-name">{p.name}</h1>
              {p.level && <span className="rounded-full bg-orange-100 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase text-orange-800" data-testid="public-profile-level">{p.level}</span>}
              {p.role === "teacher" && <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white"><GraduationCap className="size-3" />Teacher</span>}
            </div>
            <p className="mt-0.5 font-mono text-xs text-slate-500">@{p.username} · {p.followers} follower{p.followers === 1 ? "" : "s"} · {p.following} following</p>
            {p.bio && <p className="mt-2 max-w-xl text-sm text-slate-700" data-testid="public-profile-bio">{p.bio}</p>}
            {p.joinedAt && <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500"><CalendarDays className="size-3" />Joined {new Date(p.joinedAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>}
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            {!self && (
              <Button variant={p.isFollowing ? "outline" : "default"} size="sm" onClick={() => follow.mutate(!p.isFollowing)} disabled={follow.isPending} data-testid="profile-follow-button">
                {p.isFollowing ? <><UserCheck className="size-4" />Following</> : <><UserPlus className="size-4" />Follow</>}
              </Button>
            )}
            {(self || p.visibility === "public") && <ShareProfile profile={p} />}
            {self && <span className="text-[11px] text-slate-500" data-testid="profile-visibility-label">Visible to: {p.visibility === "class" ? "your class" : p.visibility === "public" ? "everyone" : "only you and your teacher"}</span>}
          </div>
        </div>
        {p.role === "student" && (
          <div className="grid grid-cols-2 border-t border-amber-100 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="border-amber-100 p-4 text-center [&:not(:last-child)]:sm:border-r">
                <s.icon className="mx-auto size-4 text-orange-500" />
                <p className="mt-1 font-heading text-xl font-black text-ink" data-testid={`public-profile-stat-${s.label.toLowerCase().replace(/\s+/g, "-")}`}>{s.value ?? "—"}</p>
                <p className="text-[11px] text-slate-500">{s.label}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {p.limited ? (
        <div className="mt-6 rounded-3xl border border-amber-100 bg-white p-8 text-center shadow-sm" data-testid="profile-limited-note">
          <Lock className="mx-auto size-8 text-orange-400" />
          <p className="mt-3 font-heading text-lg font-bold text-ink">This profile is shared with their class only</p>
          <p className="mt-1 text-sm text-slate-500">You can follow {p.name.split(" ")[0]} to stay connected. Their badges and progress are visible to classmates.</p>
        </div>
      ) : p.role === "teacher" ? (
        <p className="mt-6 rounded-3xl border border-amber-100 bg-white p-6 text-sm text-slate-600">Teaches {p.teacherTopics ?? 0} topics on LearnTrace AI.</p>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col gap-6">
            {p.teacherInsights && (
              <Card title="Teacher view (private)" icon={ShieldCheck} testId="profile-teacher-insights">
                <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div><p className="font-heading text-lg font-bold">{p.teacherInsights.attempts}</p><p className="text-xs text-slate-500">tests</p></div>
                  <div><p className="font-heading text-lg font-bold">{p.teacherInsights.avgScore ?? "—"}%</p><p className="text-xs text-slate-500">avg score</p></div>
                  <div><p className="font-heading text-lg font-bold">{p.teacherInsights.warnings}</p><p className="text-xs text-slate-500">integrity warnings</p></div>
                  <div><p className="font-heading text-lg font-bold">{p.teacherInsights.lastActive ?? "—"}</p><p className="text-xs text-slate-500">last active</p></div>
                </div>
                {p.teacherInsights.needsHelp.length > 0 && <p className="mt-3 text-sm text-rose-700">Needs help: {p.teacherInsights.needsHelp.join(", ")}</p>}
                <Link to={`/teacher/students/${p.uid}`} className="mt-3 inline-block text-sm font-semibold text-orange-700 hover:underline">Open full report</Link>
              </Card>
            )}
            <Card title="Showcase" icon={Star} testId="profile-showcase">
              {p.pinnedBadges === null ? hiddenNote : p.pinnedBadges?.length ? (
                <div className="grid grid-cols-3 gap-3">
                  {p.pinnedBadges.map((b) => (
                    <div key={b.name} className="flex flex-col items-center gap-2 text-center">
                      <BadgeIcon badge={b} size="lg" />
                      <p className="text-xs font-bold text-ink">{b.name}</p>
                      <span className={cn("rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold uppercase", RARITY_STYLE[b.rarity].chip)}>{b.rarity}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="text-sm text-slate-500">{self ? "Pin up to 3 badges from Edit profile." : "No badges pinned yet."}</p>}
            </Card>
            <Card title="Activity" icon={Flame} testId="profile-activity">
              {p.heatmap === null ? hiddenNote : <Heatmap days={p.heatmap ?? []} />}
              {p.activity && <div className="mt-5"><ActivityFeed items={p.activity} invalidate={[key]} selfUid={user?.uid} empty="No achievements yet." /></div>}
            </Card>
          </div>
          <div className="flex flex-col gap-6">
            <Card title="Topics mastered" icon={GraduationCap} testId="profile-topics">
              {p.subjects === null ? hiddenNote : (
                <div className="flex flex-col gap-4">
                  {p.subjects?.map((s) => <Ring key={s.subject} value={s.understood} total={s.total} label={s.subject} />)}
                  <div className="flex flex-wrap gap-1.5">
                    {p.understoodTopics?.map((t) => <span key={t.id} className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">{t.title}</span>)}
                  </div>
                </div>
              )}
            </Card>
            <Card title={`Badges${p.badges ? ` (${p.badges.length})` : ""}`} icon={Award} testId="profile-badges">
              {p.badges === null ? hiddenNote : p.badges?.length ? (
                <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
                  {p.badges.map((b) => (
                    <div key={b.name} className="flex flex-col items-center gap-1 text-center" title={`${b.name}: ${b.desc} (${b.rarity})`}>
                      <BadgeIcon badge={b} size="sm" />
                      <p className="line-clamp-2 text-[10px] font-semibold text-slate-600">{b.name}</p>
                    </div>
                  ))}
                </div>
              ) : <p className="text-sm text-slate-500">No badges yet.</p>}
              {self && <Link to="/badges" className="mt-4 inline-block text-sm font-semibold text-orange-700 hover:underline" data-testid="profile-all-badges-link">See all badges</Link>}
            </Card>
            <Card title="Certificates" icon={ShieldCheck} testId="profile-certificates">
              {p.certificates === null ? hiddenNote : p.certificates?.length ? (
                <ul className="flex flex-col gap-2">
                  {p.certificates.map((c) => (
                    <li key={c.subject} className="rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 p-3">
                      <p className="font-heading text-sm font-bold text-ink">{c.subject}</p>
                      <p className="text-xs text-slate-500">{c.topics} topics · {c.issuedAt ? new Date(c.issuedAt).toLocaleDateString() : ""}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-slate-500">Complete every topic in a subject to earn a certificate.</p>}
            </Card>
          </div>
        </div>
      )}
      {self && <EditProfileDialog open={editing} onOpenChange={setEditing} ownedBadges={(p.badges ?? []).map((b) => b.name)} />}
    </AppShell>
  );
}
