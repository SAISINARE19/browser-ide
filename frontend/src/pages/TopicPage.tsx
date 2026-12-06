import { useCallback, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Camera, FlaskConical, Loader2, Lock, RotateCcw, VideoOff, FastForward } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import AppShell, { Overline } from "@/components/layout/AppShell";
import BackButton from "@/components/layout/BackButton";
import { ErrorPanel, PageLoader } from "@/components/layout/States";
import { SignalBadge } from "@/components/evaluation/Signal";
import VideoPlayer from "@/components/learning/VideoPlayer";
import WatchProgressBar from "@/components/learning/WatchProgressBar";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePoll } from "@/lib/live";
import { formatAgo, formatClock } from "@/lib/format";
import type { AttemptResult, TopicDetail, VideoProgress, VideoSkip } from "@/lib/types";
import { cn } from "@/lib/utils";
import { dashboardKey, topicKey } from "./StudentHome";

export const topicAttemptsKey = (id: string) => ["topic-attempts", id] as const;

function PlaceholderVideo({ videoId }: { videoId: string }) {
  return (
    <div className="grid aspect-video place-items-center rounded-2xl border border-dashed border-slate-300 bg-[repeating-linear-gradient(135deg,#F3F4F0,#F3F4F0_14px,#ECEDE7_14px,#ECEDE7_28px)] p-6 text-center" data-testid="placeholder-video">
      <div className="max-w-md">
        <VideoOff className="mx-auto size-8 text-slate-500" />
        <p className="mt-3 font-mono text-xs uppercase tracking-[0.2em] text-amber-700">Placeholder video</p>
        <p className="mt-2 text-sm text-slate-700">
          Your teacher hasn't added the real YouTube video for this topic yet, so watching can't be tracked here.
        </p>
        <p className="mt-2 font-mono text-[11px] text-slate-500" data-testid="placeholder-video-id">ID: {videoId}</p>
      </div>
    </div>
  );
}

export default function TopicPage() {
  const { topicId = "" } = useParams();
  const qc = useQueryClient();
  const { user } = useAuth();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: topicKey(topicId), queryFn: () => apiGet<TopicDetail>(`/student/topics/${topicId}`) });
  const d = q.isError ? undefined : q.data;
  const history = useQuery({
    queryKey: topicAttemptsKey(topicId),
    queryFn: () => apiGet<AttemptResult[]>(`/student/topics/${topicId}/attempts`),
    enabled: !!d?.summary.enrolled,
  });
  const enroll = useMutation({
    mutationFn: () => apiPost<TopicDetail>(`/student/topics/${topicId}/enroll`),
    onSuccess: (detail) => {
      qc.setQueryData(topicKey(topicId), detail);
      void qc.invalidateQueries({ queryKey: dashboardKey });
      toast.success(`Enrolled in ${detail.summary.title}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const skipVideo = useMutation({
    mutationFn: () => apiPost<VideoSkip>(`/student/topics/${topicId}/skip-video`),
    onSuccess: () => {
      qc.setQueryData<TopicDetail>(topicKey(topicId), (old) => old ? { ...old, summary: { ...old.summary, videoSkipped: true } } : old);
      toast.success("Video marked as skipped. You can start the test now.");
      navigate(`/student/topics/${topicId}/test`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const onSaved = useCallback(
    (p: VideoProgress) => {
      qc.setQueryData<TopicDetail>(topicKey(topicId), (old) =>
        old
          ? {
              ...old,
              progress: p,
              summary: { ...old.summary, percentWatched: p.percentWatched },
              canTakeTest: old.summary.enrolled && !old.underReview && old.summary.status !== "terminated" && old.summary.status !== "completed",
              testBlockedReason: old.testBlockedReason,
              mustRewatch: old.mustRewatch && p.percentWatched < 80,
            }
          : old,
      );
      void qc.invalidateQueries({ queryKey: dashboardKey, refetchType: "none" });
    },
    [qc, topicId],
  );

  const s = d?.summary;
  const retriesLeft = s ? 3 - s.retryCount : 3;

  usePoll(() => {
    if (!topicId) return;
    void qc.invalidateQueries({ queryKey: topicKey(topicId) });
    void qc.invalidateQueries({ queryKey: topicAttemptsKey(topicId) });
  }, 15_000, !!user && !!topicId);

  return (
    <AppShell>
      <BackButton to="/student" label="Back to home" />

      {q.isPending && <PageLoader label="Loading topic…" />}
      {q.isError && (
        <div className="mt-6">
          <ErrorPanel title="Couldn't load this topic" message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
        </div>
      )}

      {d && s && (
        <>
          <header className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <Overline>
                {s.subject} · Topic {String(s.order).padStart(2, "0")}
              </Overline>
              <h1 className="mt-2 font-heading text-3xl font-black tracking-tight text-ink sm:text-4xl" data-testid="topic-title">
                {s.title}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SignalBadge state={s.state} testId="topic-page-state" />
              {s.status && (
                <span className="rounded-full border border-slate-300 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-slate-600" data-testid="topic-page-status">
                  {s.status}
                </span>
              )}
            </div>
          </header>

          <div className="mt-8 grid items-start gap-8 lg:grid-cols-12">
            <section className="flex flex-col gap-6 lg:col-span-8">
              {!s.enrolled ? (
                <div className="grid aspect-video place-items-center rounded-2xl border border-slate-200 bg-panel p-6 text-center" data-testid="enroll-panel">
                  <div>
                    {s.unlocked ? (
                      <>
                        <p className="text-slate-700">Enroll to start watching. Your camera stays off while you watch.</p>
                        <Button className="mt-4" onClick={() => enroll.mutate()} disabled={enroll.isPending} data-testid="topic-enroll-button">
                          {enroll.isPending && <Loader2 className="size-4 animate-spin" />} Enroll in {s.title}
                        </Button>
                      </>
                    ) : (
                      <p className="flex items-center gap-2 text-slate-600" data-testid="topic-locked-message">
                        <Lock className="size-4" /> Master {s.prerequisiteTitles.join(" or ")} to unlock this topic.
                      </p>
                    )}
                  </div>
                </div>
              ) : s.isPlaceholder ? (
                <>
                  <PlaceholderVideo videoId={d.videoId} />
                  <WatchProgressBar ranges={d.progress?.watchedRanges ?? []} duration={s.durationSec} percent={s.percentWatched} />
                </>
              ) : (
                <VideoPlayer topicId={s.id} videoId={d.videoId} durationSec={s.durationSec} initial={d.progress} onSaved={onSaved} />
              )}

              <div className="rounded-2xl border border-slate-200 bg-panel p-5 sm:p-6" data-testid="topic-key-points">
                <h2 className="font-heading text-lg font-semibold text-ink">What you should be able to explain</h2>
                <ul className="mt-3 grid gap-2">
                  {d.keyPoints.map((kp, i) => (
                    <li key={kp} className="flex gap-3 text-sm text-slate-700">
                      <span className="font-mono text-xs text-amber-700">{String(i + 1).padStart(2, "0")}</span>
                      {kp}
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:col-span-4">
              <div className="rounded-2xl border border-slate-200 bg-panel p-5" data-testid="test-gate-card">
                <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">Understanding check</p>
                <p className="mt-2 font-heading text-4xl font-black text-ink" data-testid="gate-percent">
                  {Math.floor(s.percentWatched)}
                  <span className="text-lg text-slate-500">% watched</span>
                </p>
                {d.progress && (
                  <p className="mt-1 text-xs text-slate-500">
                    {formatClock(d.progress.watchedSeconds)} of video positions watched · resumes at {formatClock(d.progress.lastPosition)}
                  </p>
                )}
                {d.mustRewatch && (
                  <p className="mt-4 flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="must-rewatch-banner">
                    <RotateCcw className="mt-0.5 size-4 shrink-0 text-brand-deep" />
                    After 3 retries your retry count was reset. Rewatch the lesson or revise the prerequisite before testing again.
                  </p>
                )}
                {d.canTakeTest ? (
                  <div className="mt-5 flex flex-col gap-2">
                    <Link
                      to={`/student/topics/${s.id}/test`}
                      className={cn(buttonVariants({ size: "lg" }), "h-11 w-full active:scale-[0.98]")}
                      data-testid="take-test-button"
                    >
                      <FlaskConical className="size-4" /> {d.inProgressAttemptId ? "Resume the test" : s.attemptsCount ? "Take a retest" : "Take the test"}
                    </Link>
                    {!s.videoSkipped && s.percentWatched < 100 && (
                      <Button
                        variant="outline"
                        className="w-full border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                        disabled={skipVideo.isPending}
                        onClick={() => skipVideo.mutate()}
                        data-testid="video-skip-to-test-button"
                      >
                        <FastForward className="size-4" /> I already know this topic, take the test now
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    <Button size="lg" className="mt-5 h-11 w-full" disabled data-testid="take-test-button-locked">
                      <Lock className="size-4" /> Take the test
                    </Button>
                    <p className="mt-2 text-xs text-slate-600" data-testid="test-blocked-reason">
                      {d.testBlockedReason}
                    </p>
                  </>
                )}
                <p className="mt-4 flex gap-2 text-xs text-slate-500">
                  <Camera className="size-3.5 shrink-0" /> 5 questions + a short conclusion. The test is always available. Integrity Mode turns the camera on for the
                  test only — processed on your device, never recorded.
                </p>
                {s.enrolled && s.status !== "completed" && (
                  <p className="mt-2 text-xs text-slate-500" data-testid="retries-left">
                    Retries left before a rewatch: {retriesLeft}
                  </p>
                )}
              </div>

              {s.weakPrerequisite && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5" data-testid="weak-prereq-card">
                  <p className="flex items-center gap-2 text-sm font-semibold text-brand-deep">
                    <AlertTriangle className="size-4" /> Revise this first
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    {s.weakPrerequisite.title} is the weakest prerequisite behind this topic.
                  </p>
                  <Button
                    size="sm"
                    className="mt-3"
                    onClick={() => navigate(`/student/topics/${s.weakPrerequisite?.id}`)}
                    data-testid="revise-prereq-button"
                  >
                    Go to {s.weakPrerequisite.title} <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              )}

              {s.enrolled && (
                <div className="rounded-2xl border border-slate-200 bg-panel p-5" data-testid="attempt-history">
                  <h3 className="font-heading text-sm font-semibold text-ink">Attempt history</h3>
                  {history.isPending && <p className="mt-2 text-xs text-slate-500">Loading…</p>}
                  {history.isError && <p className="mt-2 text-xs text-red-700">Couldn't load attempts.</p>}
                  {history.data && history.data.length === 0 && <p className="mt-2 text-xs text-slate-500">No attempts yet.</p>}
                  <ul className="mt-2 flex flex-col divide-y divide-slate-200">
                    {history.data?.map((a) => (
                      <li key={a.id}>
                        <Link
                          to={`/student/attempts/${a.id}`}
                          className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand-deep"
                          data-testid={`attempt-history-item-${a.id}`}
                        >
                          <span className="text-slate-700">
                            #{a.attemptNo} · {formatAgo(a.createdAt)}
                          </span>
                          {a.status === "submitted" || a.status === "terminated" ? (
                            <span
                              className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700"
                              data-testid={`attempt-history-review-${a.id}`}
                            >
                              {a.status === "submitted" ? "Teacher review" : "Terminated"}
                            </span>
                          ) : (
                            a.signal && <SignalBadge state={a.signal} testId={`attempt-history-signal-${a.id}`} />
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </aside>
          </div>
        </>
      )}
    </AppShell>
  );
}
