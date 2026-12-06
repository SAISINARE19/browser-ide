import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, Globe, LogOut, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import AppShell, { Overline } from "@/components/layout/AppShell";
import BackButton from "@/components/layout/BackButton";
import { ErrorPanel } from "@/components/layout/States";
import RewardsPanel from "@/components/rewards/RewardsPanel";
import { apiGet } from "@/lib/api";
import { homeFor, useAuth } from "@/lib/auth";
import { endSession } from "@/lib/session";
import type { StudentDashboard } from "@/lib/types";

export default function ProfilePage() {
  const { profile, user } = useAuth();
  const student = profile?.role === "student";
  const dashboard = useQuery({ queryKey: ["dashboard"], queryFn: () => apiGet<StudentDashboard>("/student/dashboard"), enabled: student });
  const photo = profile?.photoURL ?? user?.photoURL;
  const completed = dashboard.data?.topics.filter((topic) => topic.status === "completed") ?? [];
  const enrolled = dashboard.data?.topics.filter((topic) => topic.enrolled) ?? [];
  return (
    <AppShell>
      <div className="flex items-center justify-between gap-3">
        <BackButton to={profile ? homeFor(profile.role) : "/"} label="Back to home" />
        <div className="flex flex-wrap gap-2">
          <Link to="/u/me" className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-white px-3 text-sm font-semibold text-ink transition-colors hover:border-orange-400" data-testid="profile-public-link">
            <Globe className="size-4" /> My public profile
          </Link>
          <Button variant="outline" onClick={() => void endSession()} className="border-slate-300 bg-white hover:border-red-300 hover:text-red-700" data-testid="profile-logout-button">
            <LogOut className="size-4" /> Log out
          </Button>
        </div>
      </div>
      <section className="mt-8 grid gap-8 lg:grid-cols-[320px_1fr]">
        <aside className="rounded-3xl border border-amber-200 bg-[radial-gradient(circle_at_top,rgba(245,158,11,0.15),transparent_42%),white] p-6 shadow-[0_12px_40px_rgba(15,23,42,0.06)]">
          {photo ? <img src={photo} alt={`${profile?.name ?? "User"} profile`} className="size-24 rounded-3xl object-cover shadow-md" referrerPolicy="no-referrer" data-testid="profile-photo" /> : (
            <div className="grid size-24 place-items-center rounded-3xl bg-amber-100 font-heading text-3xl font-black text-amber-900" data-testid="profile-photo">{profile?.name?.slice(0, 1) ?? "U"}</div>
          )}
          <Overline className="mt-6">{profile?.role ?? "Profile"}</Overline>
          <h1 className="mt-2 font-heading text-3xl font-black text-slate-950" data-testid="profile-name">{profile?.name}</h1>
          <div className="mt-5 space-y-3 text-sm text-slate-600">
            <p className="flex items-center gap-2" data-testid="profile-email"><Mail className="size-4 text-amber-600" /> {profile?.email}</p>
            <p className="flex items-center gap-2" data-testid="profile-role"><ShieldCheck className="size-4 text-amber-600" /> {profile?.role}</p>
            <p className="flex items-center gap-2" data-testid="profile-member-since"><CalendarDays className="size-4 text-amber-600" /> Member since {profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString() : "—"}</p>
          </div>
        </aside>
        <div className="flex flex-col gap-6">
          {student && dashboard.isPending && (
            <div className="animate-pulse space-y-4" data-testid="profile-loading">
              <div className="h-28 rounded-2xl bg-slate-100" />
              <div className="h-40 rounded-2xl bg-slate-100" />
            </div>
          )}
          {student && dashboard.isError && (
            <ErrorPanel message="Couldn't load your progress." onRetry={() => void dashboard.refetch()} />
          )}
          {student && dashboard.data && (
            <>
              <RewardsPanel rewards={dashboard.data.rewards} />
              <section className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="profile-topics">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-50 p-4"><p className="font-heading text-3xl font-black">{enrolled.length}</p><p className="text-xs text-slate-500">Enrolled topics</p></div>
                  <div className="rounded-xl bg-emerald-50 p-4"><p className="font-heading text-3xl font-black text-emerald-700">{completed.length}</p><p className="text-xs text-emerald-700">Completed topics</p></div>
                </div>
                <h2 className="mt-6 font-heading text-lg font-bold">Learning progress</h2>
                <ul className="mt-3 space-y-2">
                  {enrolled.length === 0 && <li className="text-sm text-slate-500">Enroll in a topic to see your progress here.</li>}
                  {enrolled.map((topic) => (
                    <li key={topic.id} className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2" data-testid={`profile-topic-${topic.id}`}>
                      <CheckCircle2 className={`size-4 ${topic.status === "completed" ? "text-emerald-500" : "text-slate-300"}`} />
                      <span className="flex-1 text-sm font-medium">{topic.title}</span>
                      <span className="text-xs text-slate-500">{topic.videoSkipped ? "Video skipped" : `${Math.round(topic.percentWatched)}% watched`}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </div>
      </section>
    </AppShell>
  );
}