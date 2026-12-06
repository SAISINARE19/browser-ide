import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe, Search, UserCheck, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import AppShell, { Overline } from "@/components/layout/AppShell";
import { ErrorPanel } from "@/components/layout/States";
import BuddyAvatar from "@/components/community/BuddyAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiDelete, apiGet, apiPost, errorMessage } from "@/lib/api";
import type { PersonResult } from "@/lib/community";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";

const TABS = [
  { id: "all", label: "Everyone" },
  { id: "class", label: "My class" },
  { id: "following", label: "Following" },
  { id: "followers", label: "Followers" },
  { id: "public", label: "Public" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function PersonCardView({ p }: { p: PersonResult }) {
  const qc = useQueryClient();
  const viewerRole = useAuth().profile?.role;
  const follow = useMutation({
    mutationFn: () => (p.isFollowing ? apiDelete(`/community/follow/${p.uid}`) : apiPost(`/community/follow/${p.uid}`)),
    onSuccess: () => {
      toast.success(p.isFollowing ? `Unfollowed ${p.name}` : `Following ${p.name}`);
      void qc.invalidateQueries({ queryKey: ["community"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-100 bg-white p-4 shadow-[0_6px_22px_rgba(234,88,12,0.05)] transition-[border-color,box-shadow] duration-200 hover:border-amber-300 hover:shadow-[0_12px_30px_rgba(234,88,12,0.1)]" data-testid={`person-card-${p.username}`}>
      <div className="flex items-center gap-3">
      <Link to={`/u/${p.username}`} className="flex min-w-0 flex-1 items-center gap-3" data-testid={`person-link-${p.username}`}>
        <BuddyAvatar equipped={p.equipped} photo={p.photoURL} size={52} />
        <div className="min-w-0">
          <p className="truncate font-heading text-base font-bold text-ink hover:text-orange-700">{p.name}</p>
          <p className="truncate font-mono text-[11px] text-slate-500">@{p.username}</p>
          <p className="mt-0.5 truncate text-[11px] text-slate-500">{p.role === "teacher" ? "Teacher" : p.limited ? p.level : `${p.level} · ${p.xp} XP · ${p.badgeCount} badges`}</p>
        </div>
      </Link>
        <Button size="sm" className="shrink-0 rounded-full" variant={p.isFollowing ? "outline" : "default"} onClick={() => follow.mutate()} disabled={follow.isPending} data-testid={`person-follow-${p.username}`}>
          {p.isFollowing ? <><UserCheck className="size-4" />Following</> : p.followsYou ? <><UserPlus className="size-4" />Follow back</> : <><UserPlus className="size-4" />Follow</>}
        </Button>
      </div>
      {p.bio && <p className="line-clamp-2 text-sm text-slate-600">{p.bio}</p>}
      {p.pinnedBadges.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {p.pinnedBadges.map((b) => <span key={b} className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-800">{b}</span>)}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1 border-t border-amber-50 pt-3">
          {p.classmate && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700"><Users className="size-3" />{viewerRole === "teacher" && p.role === "student" ? "Your student" : "Classmate"}</span>}
          {p.isPublic && <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700"><Globe className="size-3" />Public</span>}
          {p.limited && <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">Other class</span>}
          {p.followsYou && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">Follows you</span>}
          {!p.classmate && !p.isPublic && !p.limited && !p.followsYou && <span className="text-[10px] text-slate-400">Learner</span>}
      </div>
    </div>
  );
}

export default function PeoplePage() {
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const q = useDeferredValue(search.trim());
  const people = useQuery({
    queryKey: ["community", "people", q],
    queryFn: () => apiGet<PersonResult[]>(`/community/people?q=${encodeURIComponent(q)}`),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });
  const list = (people.data ?? []).filter((p) =>
    tab === "all" ? true : tab === "class" ? p.classmate : tab === "following" ? p.isFollowing : tab === "followers" ? p.followsYou : p.isPublic,
  );
  return (
    <AppShell theme="learning">
      <header className="max-w-2xl">
        <Overline>People</Overline>
        <h1 className="mt-3 font-heading text-4xl font-black tracking-tight text-ink sm:text-5xl">Find your study crew</h1>
        <p className="mt-3 text-sm text-slate-600">Search anyone by name or their public @username (for example @sanskar-moharkar-rgku). Follow them, and they can follow you back.</p>
      </header>
      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or @username" className="h-12 rounded-full border-amber-200 bg-white pl-11 text-base shadow-sm" data-testid="people-search-input" />
        </div>
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={cn("rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors", tab === t.id ? "border-orange-400 bg-orange-500 text-white" : "border-amber-200 bg-white text-slate-600 hover:border-amber-400")} data-testid={`people-tab-${t.id}`}>{t.label}</button>
          ))}
        </div>
      </div>
      {people.isError && <div className="mt-6"><ErrorPanel message="We couldn't load people." onRetry={() => void people.refetch()} /></div>}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="people-results">
        {people.isLoading && Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-44 animate-pulse rounded-3xl bg-white/70" />)}
        {list.map((p) => <PersonCardView key={p.uid} p={p} />)}
      </div>
      {!people.isLoading && !list.length && (
        <div className="mt-6 rounded-3xl border border-dashed border-amber-200 bg-white/70 p-8 text-center" data-testid="people-empty">
          <Users className="mx-auto size-8 text-orange-300" />
          <p className="mt-3 text-sm text-slate-600">{q ? `No learners match "${q}".` : "No one here yet. Enroll in a topic to join your teacher's class, or look for learners with public profiles."}</p>
        </div>
      )}
      <p className="mt-10 text-center text-xs text-slate-500">Full profiles are visible to classmates (or everyone, if public). Other learners see just the name card. Private profiles never appear in search.</p>
    </AppShell>
  );
}
