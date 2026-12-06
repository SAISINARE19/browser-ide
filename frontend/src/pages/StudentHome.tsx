import { useCallback, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { ArrowRight, CheckCircle2, FlaskConical, Loader2, Lock, RotateCcw, VideoOff } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import CertificateCard from "@/components/learning/CertificateCard";
import RewardsPanel from "@/components/rewards/RewardsPanel";
import Leaderboard from "@/components/rewards/Leaderboard";
import AppShell, { Overline } from "@/components/layout/AppShell";
import { EmptyPanel, ErrorPanel, PageLoader } from "@/components/layout/States";
import { SignalBadge } from "@/components/evaluation/Signal";
import KnowledgeMap from "@/components/knowledge/KnowledgeMap";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePoll } from "@/lib/live";
import type { StudentDashboard, TopicDetail, TopicSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

export const dashboardKey = ["dashboard"] as const;
export const topicKey = (id: string) => ["topic", id] as const;

function TopicCard({ topic, onEnroll, enrolling }: { topic: TopicSummary; onEnroll: (id: string) => void; enrolling: boolean }) {
  const ready = topic.enrolled && !["completed", "submitted", "terminated"].includes(topic.status ?? "");
  return (
    <motion.div
      variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
      className={cn(
        "group rounded-2xl border bg-white p-4 shadow-[0_8px_28px_rgba(234,88,12,0.06)] transition-[border-color,box-shadow,transform] duration-200 sm:p-5",
        topic.unlocked ? "border-amber-100 hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-[0_14px_36px_rgba(234,88,12,0.1)]" : "border-amber-100/70 bg-white/85",
      )}
      data-testid={`topic-card-${topic.id}`}
    >
      <div className="flex items-start gap-4">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-lg border font-mono text-sm",
            topic.status === "completed" ? "border-emerald-200 bg-emerald-100 text-emerald-700" : "border-slate-300 text-slate-600",
          )}
        >
          {topic.status === "completed" ? <CheckCircle2 className="size-5" /> : String(topic.order).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-heading text-base font-semibold text-ink">{topic.title}</h3>
            <SignalBadge state={topic.state} testId={`topic-state-${topic.id}`} />
            {topic.isPlaceholder && (
              <span className="inline-flex items-center gap-1 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-500">
                <VideoOff className="size-3" /> Placeholder video
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {topic.prerequisiteTitles.length ? `Builds on ${topic.prerequisiteTitles.join(" + ")}` : "Starting point"}
            {topic.enrolled && topic.attemptsCount > 0 && ` · ${topic.attemptsCount} attempt${topic.attemptsCount > 1 ? "s" : ""}`}
            {topic.retryCount > 0 && ` · retry ${topic.retryCount}/3`}
          </p>

          {topic.enrolled && (
            <div className="mt-3 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${topic.percentWatched}%` }} />
              </div>
              <span className="font-mono text-xs text-slate-600" data-testid={`topic-progress-${topic.id}`}>
                {Math.floor(topic.percentWatched)}% watched
              </span>
            </div>
          )}

          {topic.weakPrerequisite && (
            <Link
              to={`/student/topics/${topic.weakPrerequisite.id}`}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-100 px-2 py-1 text-xs text-brand-deep hover:bg-amber-100"
              data-testid={`topic-revise-link-${topic.id}`}
            >
              <RotateCcw className="size-3.5" /> Revise {topic.weakPrerequisite.title} first
            </Link>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {!topic.unlocked ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500" data-testid={`topic-locked-${topic.id}`}>
                <Lock className="size-3.5" /> Master {topic.prerequisiteTitles.join(" or ")} to unlock
              </span>
            ) : !topic.enrolled ? (
              <Button size="sm" onClick={() => onEnroll(topic.id)} disabled={enrolling} data-testid={`enroll-btn-${topic.id}`} className="active:scale-[0.98]">
                {enrolling && <Loader2 className="size-3.5 animate-spin" />} Enroll
              </Button>
            ) : (
              <Link
                to={`/student/topics/${topic.id}`}
                className={cn(buttonVariants({ size: "sm", variant: ready ? "default" : "outline" }), !ready && "border-slate-300 bg-transparent hover:border-brand hover:text-brand-deep")}
                data-testid={`open-topic-btn-${topic.id}`}
              >
                {ready ? (
                  <>
                    <FlaskConical className="size-3.5" /> Test ready
                  </>
                ) : topic.status === "completed" ? (
                  "Review topic"
                ) : topic.status === "submitted" ? (
                  "Waiting for review"
                ) : topic.status === "terminated" ? (
                  "Teacher decision needed"
                ) : (
                  "Continue"
                )}
                <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function StudentHome() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: dashboardKey, queryFn: () => apiGet<StudentDashboard>("/student/dashboard") });
  const enroll = useMutation({
    mutationFn: (id: string) => apiPost<TopicDetail>(`/student/topics/${id}/enroll`),
    onSuccess: (detail) => {
      qc.setQueryData(topicKey(detail.summary.id), detail);
      void qc.invalidateQueries({ queryKey: dashboardKey });
      toast.success(`Enrolled in ${detail.summary.title}`);
      navigate(`/student/topics/${detail.summary.id}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const openTopic = useCallback((id: string) => navigate(`/student/topics/${id}`), [navigate]);
  const data = q.isError ? undefined : q.data;
  const subjects = data ? [...new Set(data.topics.map((t) => t.subject))] : [];

  usePoll(() => void qc.invalidateQueries({ queryKey: dashboardKey }), 15_000, !!user);

  return (
    <AppShell theme="learning">
      <section className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Overline>Student · My learning</Overline>
          <h1 className="mt-3 font-heading text-3xl font-black tracking-tight text-ink sm:text-4xl" data-testid="student-greeting">
            Hi {profile?.name.split(" ")[0] ?? "there"}, let's check what you <span className="lt-grade-text">truly</span> understand.
          </h1>
        </div>
        {data && (
          <div className="grid grid-cols-3 gap-3" data-testid="student-stats">
            {[
              ["Completed", `${data.stats.mastered}/${data.stats.total}`, "stat-mastered"],
              ["In progress", data.stats.inProgress, "stat-in-progress"],
              ["Attempts", data.stats.attempts, "stat-attempts"],
            ].map(([label, value, id]) => (
              <div key={String(id)} className="rounded-2xl border border-amber-100 bg-white px-4 py-3 shadow-[0_8px_24px_rgba(234,88,12,0.06)]">
                <p className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.08em] text-slate-500 sm:tracking-[0.18em]">{label}</p>
                <p className="mt-1 font-heading text-2xl font-bold text-ink" data-testid={String(id)}>
                  {value}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {q.isPending && <PageLoader label="Loading your topics…" />}
      {q.isError && (
        <div className="mt-8">
          <ErrorPanel title="Couldn't load your topics" message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        </div>
      )}

      {data && (
        <div className="mt-8 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <RewardsPanel rewards={data.rewards} compact />
          <Leaderboard rows={data.leaderboard} />
          <div className="lg:col-span-2"><CertificateCard /></div>
        </div>
      )}

      {data && (
        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <section className="lg:col-span-5" data-testid="topic-list">
            {data.topics.length === 0 && <EmptyPanel title="No topics yet" message="Your teacher hasn't published any topics." />}
            {subjects.map((subject) => (
              <div key={subject} className="mb-6">
                <h2 className="mb-3 font-heading text-lg font-semibold text-ink">{subject}</h2>
                <motion.div className="flex flex-col gap-3" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.05 } } }}>
                  {data.topics
                    .filter((t) => t.subject === subject)
                    .map((t) => (
                      <TopicCard key={t.id} topic={t} onEnroll={(id) => enroll.mutate(id)} enrolling={enroll.isPending && enroll.variables === t.id} />
                    ))}
                </motion.div>
              </div>
            ))}
          </section>
          <section className="lg:col-span-7">
            <div className="rounded-3xl border border-amber-100 bg-white p-4 shadow-[0_12px_40px_rgba(234,88,12,0.07)] sm:p-6 lg:sticky lg:top-24">
              <div className="mb-4 flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-heading text-xl font-bold text-ink">Knowledge Map</h2>
                  <p className="text-sm text-slate-600">Updated after every attempt. Arrows point from a prerequisite to the topic that needs it.</p>
                </div>
              </div>
              <KnowledgeMap data={data.map} onOpenTopic={openTopic} height={460} />
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
