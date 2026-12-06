import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, Compass, Route, Search, Trophy, Users } from "lucide-react";
import AppShell, { Overline } from "@/components/layout/AppShell";
import { ErrorPanel } from "@/components/layout/States";
import KnowledgeMap from "@/components/knowledge/KnowledgeMap";
import ActivityFeed from "@/components/community/ActivityFeed";
import { BadgeTile } from "@/components/community/BadgeTile";
import BuddyAvatar from "@/components/community/BuddyAvatar";
import DailyDiscovery from "@/components/community/DailyDiscovery";
import ExploreTopicCard from "@/components/community/ExploreTopicCard";
import { Input } from "@/components/ui/input";
import { apiGet } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { ExploreData, ExploreTopic } from "@/lib/community";
import { cn } from "@/lib/utils";

export const exploreKey = ["community", "explore"];

function Row({ title, hint, topics, highlight, testId }: { title: string; hint?: string; topics: ExploreTopic[]; highlight?: (t: ExploreTopic) => string; testId: string }) {
  if (!topics.length) return null;
  return (
    <section data-testid={testId}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h2 className="font-heading text-lg font-bold text-ink">{title}</h2>
        {hint && <p className="hidden text-xs text-slate-500 sm:block">{hint}</p>}
      </div>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {topics.map((t) => <ExploreTopicCard key={t.id} topic={t} highlight={highlight?.(t)} />)}
      </div>
    </section>
  );
}

function SeasonCard({ data }: { data: ExploreData["season"] }) {
  const days = Math.max(0, Math.ceil((new Date(data.endsAt).getTime() - Date.now()) / 86_400_000));
  return (
    <div className="relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,#FB923C,#F97316_45%,#EA580C)] p-5 text-white shadow-[0_18px_44px_rgba(234,88,12,0.3)]" data-testid="season-challenge">
      <Trophy className="absolute -right-4 -top-4 size-28 text-white/15" />
      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-orange-100">Seasonal challenge</p>
      <h3 className="mt-1 font-heading text-xl font-black">{data.name}</h3>
      <p className="mt-1 text-sm text-orange-50">{data.desc}</p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${(data.progress / data.target) * 100}%` }} /></div>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-orange-50">
        <span>{data.owned ? "Badge earned!" : `${data.progress}/${data.target} topics`}</span>
        <span className="inline-flex items-center gap-1"><CalendarClock className="size-3" />{days} days left</span>
      </div>
    </div>
  );
}

function LearningPaths({ paths }: { paths: ExploreData["learningPaths"] }) {
  return (
              <div className="rounded-3xl border border-amber-100 bg-white p-5 shadow-[0_12px_40px_rgba(234,88,12,0.07)]" data-testid="explore-learning-paths">
                <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-ink"><Route className="size-5 text-orange-500" /> Learning paths</h2>
                <div className="mt-3 flex flex-col gap-3">
                  {paths.map((p, i) => (
                    <div key={i} className="rounded-2xl bg-orange-50/60 p-3">
                      <p className="text-xs text-slate-500">{p.suggested ? "Suggested path" : `${p.learners} student${p.learners === 1 ? "" : "s"} took this path`}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {p.steps.map((s, si) => (
                          <span key={s.id} className="inline-flex items-center gap-1.5">
                            <Link to={`/student/topics/${s.id}`} className="rounded-full border border-amber-200 bg-white px-2.5 py-1 text-xs font-semibold text-ink hover:border-orange-400">{s.title}</Link>
                            {si < p.steps.length - 1 && <ArrowRight className="size-3 text-orange-400" />}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
  );
}

export default function ExplorePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: exploreKey, queryFn: () => apiGet<ExploreData>("/community/explore") });
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("All");
  const data = q.data;
  const subjects = useMemo(() => ["All", ...Array.from(new Set(data?.topics.map((t) => t.subject) ?? []))], [data]);
  const filtered = (data?.topics ?? []).filter((t) => (subject === "All" || t.subject === subject) && t.title.toLowerCase().includes(search.toLowerCase()));

  return (
    <AppShell theme="learning">
      <header className="max-w-2xl">
        <Overline>Explore</Overline>
        <h1 className="mt-3 font-heading text-4xl font-black tracking-tight text-ink sm:text-5xl">Find your next <span className="lt-grade-text">aha</span> moment.</h1>
        <p className="mt-3 text-sm text-slate-600 sm:text-base">Pick up where you left off, discover what classmates are learning and chase your next badge.</p>
        <Link to="/people" className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-white px-4 py-2 text-sm font-semibold text-ink shadow-sm transition-colors hover:border-orange-400" data-testid="explore-find-people-link"><Users className="size-4 text-orange-500" />Find classmates</Link>
      </header>
      {q.isError && <div className="mt-8"><ErrorPanel message="We couldn't load Explore." onRetry={() => void q.refetch()} /></div>}
      {q.isLoading && <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-white/70" />)}</div>}
      {data && (
        <div className="mt-10 flex flex-col gap-12">
          <section className="flex flex-col gap-8" data-testid="explore-for-you">
            <Row title="Continue where you left off" topics={data.forYou.continue} testId="explore-continue" highlight={() => "Resume"} />
            <Row title="Recommended next" hint="Your prerequisites are ready" topics={data.forYou.recommended} testId="explore-recommended" highlight={() => "You're ready for this"} />
            <Row title="Fix a weak spot" topics={data.forYou.weakSpots} testId="explore-weak" highlight={(t) => (t.state === "red" ? "Not understood yet, retry" : "Almost there, quick retry")} />
            {!data.forYou.continue.length && !data.forYou.recommended.length && !data.forYou.weakSpots.length && (
              <p className="rounded-2xl border border-dashed border-amber-200 bg-white/70 p-6 text-sm text-slate-600">You're all caught up. Browse topics below to keep exploring.</p>
            )}
          </section>

          <section className="grid items-start gap-6 lg:grid-cols-[1fr_1.35fr]">
            <div className="flex flex-col gap-6">
              <SeasonCard data={data.season} />
              <LearningPaths paths={data.learningPaths} />
            </div>
            <DailyDiscovery />
          </section>

          <section data-testid="explore-discover">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-heading text-lg font-bold text-ink">Discover topics</h2>
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search topics" className="rounded-full border-amber-200 bg-white pl-9" data-testid="explore-search-input" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {subjects.map((s) => (
                <button key={s} type="button" onClick={() => setSubject(s)} className={cn("rounded-full border px-3 py-1 text-xs font-semibold transition-colors", subject === s ? "border-orange-400 bg-orange-500 text-white" : "border-amber-200 bg-white text-slate-600 hover:border-amber-400")} data-testid={`explore-subject-${s.toLowerCase().replace(/\s+/g, "-")}`}>{s}</button>
              ))}
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((t) => <ExploreTopicCard key={t.id} topic={t} />)}
              {!filtered.length && <p className="text-sm text-slate-500" data-testid="explore-no-results">No topics match your search.</p>}
            </div>
          </section>

          <Row title="Trending this week" hint="Most new learners in 7 days" topics={data.trending} testId="explore-trending" highlight={(t) => `${t.trending} joined this week`} />
          <Row title="Toughest topics" hint="A real challenge" topics={data.toughest} testId="explore-toughest" highlight={(t) => `Only ${t.understoodRate}% understood this`} />
          <Row title="Most understood" hint="Great confidence builders" topics={data.mostUnderstood} testId="explore-most-understood" />
          <Row title="New topics" topics={data.newTopics} testId="explore-new" highlight={() => "Just added"} />

          <section data-testid="explore-map">
            <h2 className="font-heading text-lg font-bold text-ink">Your learning map</h2>
            <p className="mt-1 text-xs text-slate-500">Green understood · amber partial · red not yet · grey locked. Click a topic to open it.</p>
            <div className="mt-3 rounded-3xl border border-amber-100 bg-white p-3 shadow-[0_12px_40px_rgba(234,88,12,0.07)] sm:p-5">
              <KnowledgeMap data={data.map} onOpenTopic={(id) => navigate(`/student/topics/${id}`)} height={440} />
            </div>
          </section>

          <section data-testid="explore-badges-to-chase">
            <div className="flex items-baseline justify-between">
              <h2 className="font-heading text-lg font-bold text-ink">Badges to chase</h2>
              <Link to="/badges" className="inline-flex items-center gap-1 text-sm font-semibold text-orange-700 hover:underline" data-testid="explore-all-badges-link">All badges <ArrowRight className="size-4" /></Link>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              {data.badgesToChase.map((b) => <BadgeTile key={b.name} badge={{ ...b, owned: false }} />)}
            </div>
          </section>

          <section className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
            <div className="flex flex-col gap-6">
              <div className="rounded-3xl border border-amber-100 bg-white p-5 shadow-[0_12px_40px_rgba(234,88,12,0.07)]" data-testid="explore-top-explorers">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-ink"><Compass className="size-5 text-orange-500" /> Top explorers this week</h2>
                  <Link to="/hall-of-fame" className="text-xs font-semibold text-orange-700 hover:underline" data-testid="explore-hof-link">Hall of Fame</Link>
                </div>
                <ol className="mt-4 flex flex-col gap-2">
                  {data.topExplorers.map((p, i) => (
                    <li key={p.uid}>
                      <Link to={`/u/${p.username}`} className="flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-orange-50" data-testid={`top-explorer-${i + 1}`}>
                        <span className="w-5 font-mono text-xs font-bold text-slate-400">{i + 1}</span>
                        <BuddyAvatar equipped={p.equipped} photo={p.photoURL} size={38} />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{p.name}{p.uid === user?.uid ? " (you)" : ""}</span>
                        <span className="font-mono text-xs text-orange-700">+{p.weekXp} XP</span>
                      </Link>
                    </li>
                  ))}
                  {!data.topExplorers.length && <li className="text-sm text-slate-500">No one has earned XP this week yet. Be the first!</li>}
                </ol>
              </div>
            </div>
            <div data-testid="explore-recent-achievements">
              <h2 className="font-heading text-lg font-bold text-ink">Recent achievements</h2>
              <p className="mt-1 text-xs text-slate-500">From your class and people you follow. Send kudos to cheer them on.</p>
              <div className="mt-3">
                <ActivityFeed items={data.recentAchievements} invalidate={[exploreKey]} selfUid={user?.uid} empty="No achievements from classmates yet. They'll show up here as people learn." />
              </div>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
