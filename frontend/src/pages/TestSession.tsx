import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Camera, Clock, EyeOff, Loader2, Maximize, PauseCircle, Send, ShieldAlert, Siren, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import AppShell from "@/components/layout/AppShell";
import { ErrorPanel, PageLoader } from "@/components/layout/States";
import { certificateKey } from "@/components/learning/CertificateCard";
import CameraPreview from "@/components/test/CameraPreview";
import IntegrityConsent from "@/components/test/IntegrityConsent";
import MCQCard, { type AnswerDraft } from "@/components/test/MCQCard";
import { fullscreenSupported, useIntegrity, type IntegrityEnd, type IntegrityStart } from "@/components/test/useIntegrity";
import { apiGet, apiPatch, apiPost, errorMessage } from "@/lib/api";
import { WARNING_TEXT, formatClock } from "@/lib/format";
import { primeSiren, startSiren, stopSiren, warningBeep } from "@/lib/siren";
import { usePoll } from "@/lib/live";
import { apiGet as apiGetStatus } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type {
  AltRequestStatus,
  AttemptResult,
  FlagAck,
  FlagCreate,
  FlagEnd,
  FlagEnded,
  FlagType,
  SubmitRequest,
  TestMode,
  TestSession,
  TestStartRequest,
  TopicDetail,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { dashboardKey, topicKey } from "./StudentHome";
import { topicAttemptsKey } from "./TopicPage";

type Phase = "consent" | "starting" | "running" | "submitting" | "terminated";
type Step = "mcq" | "conclusion";
interface Draft {
  answers: Record<string, AnswerDraft>;
  conclusion: string;
  remaining: number;
  step: Step;
}
interface LastWarning {
  type: FlagType;
  n: number;
  at: number;
}

const MIN_CONCLUSION = 30;
const draftKey = (attemptId: string) => `lt-test-${attemptId}`;
const EMPTY: AnswerDraft = { selectedIndex: null };


function readDraft(attemptId: string): Draft | null {
  try {
    const raw = sessionStorage.getItem(draftKey(attemptId));
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

function cameraErrorText(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Camera access is blocked. Click the camera or lock icon in the address bar, choose Allow, and try again — or ask your teacher for a no-camera test.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera was found. Plug in or switch on a camera and try again.";
  if (name === "NotReadableError" || name === "AbortError") return "Your camera is being used by another app. Close that app (Zoom, Teams, etc.) and try again.";
  return "Couldn't start the camera. Please try again.";
}

async function openCamera(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
  } catch (err) {
    // Some webcams reject the size hints: retry with any camera before giving up.
    if ((err as { name?: string }).name === "OverconstrainedError") return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    throw err;
  }
}

export default function TestSessionPage() {
  const { topicId = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const qc = useQueryClient();
  const topicQ = useQuery({ queryKey: topicKey(topicId), queryFn: () => apiGet<TopicDetail>(`/student/topics/${topicId}`) });

  const [phase, setPhase] = useState<Phase>("consent");
  const [session, setSession] = useState<TestSession | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraPermission, setCameraPermission] = useState<PermissionState | "unknown">("unknown");
  const [answers, setAnswers] = useState<Record<string, AnswerDraft>>({});
  const [conclusion, setConclusion] = useState("");
  const [step, setStep] = useState<Step>("mcq");
  const [remaining, setRemaining] = useState(900);
  const [warningCount, setWarningCount] = useState(0);
  const [warningLimit, setWarningLimit] = useState(3);
  const [lastWarning, setLastWarning] = useState<LastWarning | null>(null);
  const [terminated, setTerminated] = useState(false);
  const [needsReview, setNeedsReview] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<TestSession | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const flagChain = useRef<Promise<void>>(Promise.resolve());
  const flagIds = useRef(new Map<string, string>());

  // ---- warnings: one server record per continuous event, sent in order
  const onEventStart = useCallback((ev: IntegrityStart) => {
    const sess = sessionRef.current;
    if (!sess) return;
    const body: FlagCreate = { type: ev.type, time: ev.startedAt.toISOString(), durationSec: 0 };
    flagChain.current = flagChain.current.then(async () => {
      try {
        const ack = await apiPost<FlagAck>(`/tests/${sess.attemptId}/flags`, body);
        flagIds.current.set(ev.key, ack.id);
        setWarningCount(ack.warningCount);
        setWarningLimit(ack.warningLimit);
        setNeedsReview(ack.needsReview);
        if (ack.counted) {
          warningBeep();
          setLastWarning({ type: ev.type, n: ack.warningCount, at: Date.now() });
        }
        if (ack.terminated) setTerminated(true);
      } catch {
        // a lost warning record must never block the student
      }
    });
  }, []);

  const onEventEnd = useCallback((ev: IntegrityEnd) => {
    const sess = sessionRef.current;
    if (!sess) return;
    flagChain.current = flagChain.current.then(async () => {
      const id = flagIds.current.get(ev.key);
      if (!id) return;
      flagIds.current.delete(ev.key);
      try {
        await apiPatch<FlagEnded>(`/tests/${sess.attemptId}/flags/${id}`, { durationSec: Math.round(ev.durationSec * 10) / 10 } satisfies FlagEnd);
      } catch {
        // duration is best-effort
      }
    });
  }, []);

  const integrityMode = session ? session.mode === "integrity" : true;
  const requireFullscreen = integrityMode && fullscreenSupported();
  const integrity = useIntegrity({
    active: phase === "running" && integrityMode,
    stream,
    videoRef,
    requireFullscreen,
    onStart: onEventStart,
    onEnd: onEventEnd,
  });
  const paused = phase === "running" && integrityMode && integrity.paused;
  const sirenOn = phase === "running" && integrityMode && !integrity.cameraOn;

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStream(null);
  }, []);

  // Camera + siren always stop when the session ends or the page is left.
  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      stopSiren();
    },
    [],
  );

  useEffect(() => {
    if (sirenOn) startSiren();
    else stopSiren();
  }, [sirenOn]);

  useEffect(() => {
    const perms = navigator.permissions;
    if (!perms?.query) return;
    let status: PermissionStatus | null = null;
    perms
      .query({ name: "camera" as PermissionName })
      .then((s) => {
        status = s;
        setCameraPermission(s.state);
        s.onchange = () => setCameraPermission(s.state);
      })
      .catch(() => undefined);
    return () => {
      if (status) status.onchange = null;
    };
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (v && stream) {
      v.srcObject = stream;
      void v.play().catch(() => undefined);
    }
  }, [stream, phase]);

  // A teacher can end this attempt remotely; the student sees it without refreshing.
  usePoll(() => {
    if (!session) return;
    void apiGetStatus<{ status: string }>(`/tests/${session.attemptId}/status`)
      .then((r) => { if (r.status === "terminated") setTerminated(true); })
      .catch(() => undefined);
  }, 5_000, !!user && !!session && phase === "running");

  // Timer only runs while the test is active (not paused).
  useEffect(() => {
    if (phase !== "running" || paused) return;
    const id = window.setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => window.clearInterval(id);
  }, [phase, paused]);

  // Keep answers safe across reloads of the SAME attempt.
  useEffect(() => {
    if (session && phase === "running") {
      sessionStorage.setItem(draftKey(session.attemptId), JSON.stringify({ answers, conclusion, remaining, step } satisfies Draft));
    }
  }, [session, phase, answers, conclusion, remaining, step]);

  useEffect(() => {
    if (!lastWarning) return;
    const id = window.setTimeout(() => setLastWarning((w) => (w?.at === lastWarning.at ? null : w)), 8000);
    return () => window.clearTimeout(id);
  }, [lastWarning]);

  async function startCamera(): Promise<MediaStream | null> {
    setCameraError(null);
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("This browser can't use a camera here. Try Chrome, Edge or Firefox — or ask for a no-camera test.");
      return null;
    }
    integrity.suppress(8000); // the permission prompt can steal focus: don't count it as leaving
    try {
      const s = await openCamera();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = s;
      setStream(s);
      setCameraPermission("granted");
      return s;
    } catch (err) {
      setCameraError(cameraErrorText(err));
      return null;
    }
  }

  async function begin(mode: TestMode, parentConsent = false) {
    // Both need the click's user gesture, so they run before any await.
    primeSiren();
    if (mode === "integrity" && fullscreenSupported() && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => undefined);
    }
    setPhase("starting");
    if (mode === "integrity" && !(await startCamera())) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      setPhase("consent");
      return;
    }
    try {
      const body: TestStartRequest = { topicId, mode, parentConsent };
      const sess = await apiPost<TestSession>("/tests/start", body);
      const saved = readDraft(sess.attemptId);
      sessionRef.current = sess;
      setSession(sess);
      setAnswers(saved?.answers ?? {});
      setConclusion(saved?.conclusion ?? "");
      setStep(saved?.step ?? "mcq");
      setRemaining(saved?.remaining ?? sess.timeLimitSec);
      setWarningCount(sess.warningCount);
      setWarningLimit(sess.warningLimit);
      setNeedsReview(sess.needsReview);
      setTerminated(sess.terminated);
      setPhase("running");
      if (sess.generatedCount) toast.info(`${sess.generatedCount} new question${sess.generatedCount > 1 ? "s were" : " was"} written by AI from the key points.`);
      if (sess.repeatedQuestions) toast.info("Some questions are repeats because new ones couldn't be generated right now.");
    } catch (err) {
      stopStream();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      toast.error(errorMessage(err));
      setPhase("consent");
    }
  }

  const requestAlt = useMutation({
    mutationFn: () => apiPost<AltRequestStatus>(`/student/topics/${topicId}/alt-request`),
    onSuccess: (res) => {
      qc.setQueryData<TopicDetail>(topicKey(topicId), (old) => (old ? { ...old, altTestStatus: res.altTestStatus } : old));
      toast.success("Request sent — your teacher has been emailed.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  async function submit() {
    const sess = sessionRef.current;
    if (!sess || phase === "submitting") return;
    integrity.closeAll();
    setPhase("submitting");
    await flagChain.current; // every warning record is saved before the answers
    try {
      const body: SubmitRequest = {
        answers: sess.questions.map((q) => ({
          questionId: q.id,
          selectedIndex: answers[q.id]?.selectedIndex ?? null,
        })),
        conclusionText: conclusion,
      };
      const result = await apiPost<AttemptResult>(`/tests/${sess.attemptId}/submit`, body);
      sessionStorage.removeItem(draftKey(sess.attemptId));
      stopStream();
      stopSiren();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      qc.setQueryData(["attempt", result.id], result);
      void qc.invalidateQueries({ queryKey: dashboardKey });
      void qc.invalidateQueries({ queryKey: certificateKey });
      void qc.invalidateQueries({ queryKey: topicKey(topicId) });
      void qc.invalidateQueries({ queryKey: topicAttemptsKey(topicId) });
      navigate(`/student/attempts/${result.id}`, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
      setPhase("running");
    }
  }

  async function terminateAttempt() {
    const sess = sessionRef.current;
    if (!sess || phase === "terminated") return;
    integrity.closeAll();
    await flagChain.current;
    const body: SubmitRequest = {
      answers: sess.questions.map((question) => ({ questionId: question.id, selectedIndex: answers[question.id]?.selectedIndex ?? null })),
      conclusionText: conclusion,
    };
    try {
      await apiPost<AttemptResult>(`/tests/${sess.attemptId}/terminate`, body);
    } catch {
      // The teacher may already have ended it; the local session still closes immediately.
    }
    sessionStorage.removeItem(draftKey(sess.attemptId));
    stopStream();
    stopSiren();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    void qc.invalidateQueries({ queryKey: topicKey(topicId) });
    void qc.invalidateQueries({ queryKey: dashboardKey });
    setPhase("terminated");
  }

  // Auto-close: time's up, or the third violation.
  useEffect(() => {
    if (phase !== "running") return;
    if (terminated) {
      void terminateAttempt();
    } else if (remaining <= 0) {
      toast.warning("Time's up — submitting your answers.");
      void submit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, remaining, terminated]);

  async function onResume() {
    const ok = await integrity.resume();
    if (!ok) toast.error(requireFullscreen ? "Allow full screen to continue the test." : "Come back to this tab to continue.");
  }

  const topic = topicQ.isError ? undefined : topicQ.data;
  const questions = session?.questions ?? [];
  const answeredCount = questions.filter((q) => answers[q.id]?.selectedIndex != null).length;
  const allAnswered = questions.length > 0 && answeredCount === questions.length;
  const words = conclusion.trim() ? conclusion.trim().split(/\s+/).length : 0;
  const critical = warningCount >= warningLimit - 1;

  if (phase === "consent" || phase === "starting") {
    return (
      <AppShell>
        <Link to={`/student/topics/${topicId}`} className="mb-6 inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-brand-deep" data-testid="back-to-topic-link">
          <ArrowLeft className="size-4" /> Back to topic
        </Link>
        {topicQ.isPending && <PageLoader label="Preparing your test…" />}
        {topicQ.isError && <ErrorPanel title="Couldn't load this topic" message={errorMessage(topicQ.error)} onRetry={() => void topicQ.refetch()} />}
        {topic && !topic.canTakeTest && (
          <ErrorPanel title={topic.underReview ? "Waiting for your teacher" : "The test is unavailable"} message={topic.testBlockedReason ?? "This test is not available right now."} />
        )}
        {topic?.canTakeTest && (
          <IntegrityConsent
            topicTitle={topic.summary.title}
            altStatus={topic.altTestStatus}
            starting={phase === "starting"}
            cameraError={cameraError}
            cameraPermission={cameraPermission}
            requireFullscreen={fullscreenSupported()}
            requestingAlt={requestAlt.isPending}
            onStart={(parentConsent) => void begin("integrity", parentConsent)}
            onRequestAlt={() => requestAlt.mutate()}
            onStartAlt={() => void begin("alternative")}
          />
        )}
      </AppShell>
    );
  }

  if (phase === "terminated") {
    return (
      <AppShell>
        <div className="mx-auto mt-12 max-w-2xl rounded-3xl border-2 border-red-300 bg-white p-8 text-center shadow-[0_18px_60px_rgba(220,38,38,0.12)]" data-testid="test-terminated-screen">
          <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-red-100"><ShieldAlert className="size-8 text-red-600" /></span>
          <h1 className="mt-5 font-heading text-2xl font-black text-slate-950">Test ended due to repeated violations. Your teacher has been notified</h1>
          <p className="mt-3 text-sm text-slate-600">Your camera is off and this attempt was saved as terminated. It was not scored red. Your teacher will decide whether to allow a retake or keep it terminated.</p>
          <Link to={`/student/topics/${topicId}`} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-amber-800 hover:text-amber-950" data-testid="terminated-back-to-topic">Back to topic</Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell className="pb-48">
      <div className="sticky top-16 z-30 -mx-4 mb-6 border-b border-slate-200 bg-white/90 px-4 py-3 shadow-[0_2px_12px_rgba(15,23,42,0.04)] backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8" data-testid="test-topbar">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-700">
              {session?.isRetest ? "Retest" : "Test"} · attempt {session?.attemptNo}
            </p>
            <p className="truncate font-heading text-base font-semibold text-ink" data-testid="test-topic-title">
              {session?.topicTitle}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className={cn("rounded-full px-2.5 py-1 font-medium", step === "mcq" ? "bg-brand text-ink" : "bg-slate-100 text-slate-500")}>1 · Questions</span>
            <span className={cn("rounded-full px-2.5 py-1 font-medium", step === "conclusion" ? "bg-brand text-ink" : "bg-slate-100 text-slate-500")}>2 · Conclusion</span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            {integrityMode ? (
              <span
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-colors duration-200",
                  warningCount === 0
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : critical
                      ? "animate-pulse border-red-300 bg-red-100 text-red-900"
                      : "border-amber-300 bg-amber-100 text-amber-900",
                )}
                data-testid="warning-counter"
              >
                <ShieldAlert className="size-3.5" /> Warnings {warningCount}/{warningLimit}
              </span>
            ) : (
              <span className="rounded-full border border-slate-300 px-2.5 py-1 text-xs text-slate-700" data-testid="alternative-mode-indicator">
                Teacher-approved no-camera test
              </span>
            )}
            {needsReview && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs text-amber-800" data-testid="needs-review-indicator">
                Needs review
              </span>
            )}
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-bold",
                paused ? "bg-slate-200 text-slate-500" : remaining < 60 ? "bg-red-600 text-white" : "bg-slate-900 text-white",
              )}
              data-testid="test-timer"
            >
              {paused ? <PauseCircle className="size-4" /> : <Clock className="size-4 text-amber-400" />}
              {formatClock(remaining)}
            </span>
          </div>
        </div>
      </div>

      {/* Floating so warnings never shift the questions under the student's cursor */}
      <div className="pointer-events-none fixed inset-x-0 top-[8.75rem] z-30 flex flex-col items-center gap-2 px-4" data-testid="warning-stack">
      {lastWarning && !paused && (
        <div
          key={lastWarning.at}
          className="pointer-events-auto flex w-full max-w-3xl animate-warn-pop items-start gap-3 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 px-4 py-3 text-sm text-amber-900 shadow-lg"
          role="alert"
          data-testid="warning-banner"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <span>
            <strong data-testid="warning-banner-count">
              Warning {lastWarning.n} of {warningLimit}:
            </strong>{" "}
            {WARNING_TEXT[lastWarning.type]}{" "}
            <span className="text-amber-900/70">
              {warningLimit - lastWarning.n > 0
                ? `${warningLimit - lastWarning.n} more and the test terminates.`
                : "The test is terminating."}
            </span>
          </span>
        </div>
      )}

      {integrityMode && !paused && !lastWarning && (integrity.face === "no_face" || integrity.face === "multiple") && (
        <div className="pointer-events-auto flex w-full max-w-3xl items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-lg" role="status" data-testid="face-warning">
          <AlertTriangle className="size-4 text-amber-600" />
          {integrity.face === "no_face" ? "We can't see your face. Stay in front of the camera." : "More than one face is visible. Only you should be in view."}
        </div>
      )}
      </div>

      {paused ? (
        <div className="mx-auto grid max-w-3xl place-items-center rounded-2xl border border-dashed border-slate-300 bg-white/70 p-16 text-center text-sm text-slate-500" data-testid="test-hidden">
          <EyeOff className="mb-2 size-6" /> Questions are hidden while the test is paused.
        </div>
      ) : (
        <fieldset disabled={phase === "submitting"} className="mx-auto flex max-w-3xl flex-col gap-4" data-testid="test-fieldset">
          {step === "mcq" ? (
            <>
              {questions.map((q, i) => (
                <MCQCard
                  key={q.id}
                  index={i}
                  question={q}
                  value={answers[q.id] ?? EMPTY}
                  disabled={false}
                  onChange={(v) => setAnswers((prev) => ({ ...prev, [q.id]: v }))}
                />
              ))}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-panel p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
                <p className="text-sm text-slate-600" data-testid="answered-count">
                  {answeredCount}/{questions.length} answered
                </p>
                <Button onClick={() => setStep("conclusion")} disabled={!allAnswered} data-testid="continue-to-conclusion-button">
                  Continue to conclusion
                </Button>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-panel p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:p-6" data-testid="conclusion-step">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-amber-700">Your conclusion</p>
              <h2 className="mt-2 font-heading text-xl font-semibold text-ink">
                In your own words, explain {session?.topicTitle}: what it is, how it works and when you'd use it.
              </h2>
              <p className="mt-1 text-sm text-slate-600">A few sentences is enough. Pasting is turned off — the point is your understanding.</p>
              <Textarea
                value={conclusion}
                onChange={(e) => setConclusion(e.target.value)}
                onPaste={(e) => {
                  e.preventDefault();
                  const key = `paste-${Date.now()}`;
                  onEventStart({ key, type: "paste_attempt", startedAt: new Date() });
                  onEventEnd({ key, type: "paste_attempt", durationSec: 0.1 });
                  toast.warning("Pasting is turned off. This counts as a violation.");
                }}
                onDrop={(e) => e.preventDefault()}
                rows={8}
                maxLength={3000}
                placeholder="Start typing your explanation…"
                className="mt-4 min-h-48 resize-y bg-surface-muted text-base"
                data-testid="conclusion-textarea"
              />
              <div className="mt-2 flex justify-between text-xs text-slate-500">
                <span data-testid="conclusion-word-count">{words} words</span>
                <span>{conclusion.trim().length < MIN_CONCLUSION ? `At least ${MIN_CONCLUSION} characters` : "Looks good"}</span>
              </div>
              <div className="mt-5 flex flex-wrap justify-between gap-3">
                <Button variant="outline" className="border-slate-300 bg-white hover:border-slate-400" onClick={() => setStep("mcq")} data-testid="back-to-questions-button">
                  <ArrowLeft className="size-4" /> Back to questions
                </Button>
                <Button onClick={() => void submit()} disabled={conclusion.trim().length < MIN_CONCLUSION} data-testid="submit-test-button">
                  <Send className="size-4" /> Submit for evaluation
                </Button>
              </div>
            </div>
          )}
        </fieldset>
      )}

      {integrityMode && <CameraPreview videoRef={videoRef} cameraOn={integrity.cameraOn} face={integrity.face} />}

      {paused && phase === "running" && (
        <div
          className={cn("fixed inset-0 z-50 grid place-items-center p-4", sirenOn ? "animate-siren" : "bg-canvas")}
          data-testid="pause-overlay"
          data-siren={sirenOn ? "on" : "off"}
        >
          {sirenOn ? (
            <div className="w-full max-w-md rounded-2xl border-2 border-red-400 bg-white p-6 text-center shadow-2xl" role="alertdialog" data-testid="siren-overlay">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-600 text-white shadow-lg">
                <Siren className="size-7" />
              </span>
              <h2 className="mt-4 font-heading text-2xl font-bold text-red-800">Camera is off</h2>
              <p className="mt-2 text-sm text-red-900/80" data-testid="pause-reason-camera">
                Your camera was turned off, blocked or disconnected. The siren keeps sounding and the test stays paused until it's back.
                This counts as one warning ({warningCount}/{warningLimit}).
              </p>
              <Button className="mt-5 h-11 w-full bg-red-600 text-white hover:bg-red-700" onClick={() => void startCamera()} data-testid="restart-camera-button">
                <Camera className="size-4" /> Turn camera back on
              </Button>
              {cameraError && (
                <p className="mt-3 text-xs text-red-700" data-testid="restart-camera-error">
                  {cameraError}
                </p>
              )}
            </div>
          ) : (
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl" data-testid="away-overlay">
              {integrity.needsFullscreen ? (
                <Maximize className="size-8 text-amber-600" />
              ) : (
                <PauseCircle className="size-8 text-amber-600" />
              )}
              <h2 className="mt-3 font-heading text-2xl font-bold text-ink">
                {integrity.needsFullscreen ? "Full screen is required" : "Test paused"}
              </h2>
              {integrity.away && (
                <p className="mt-2 text-sm text-slate-700" data-testid="pause-reason-away">
                  {WARNING_TEXT[integrity.away]} That's warning{" "}
                  <span className="font-semibold text-amber-700" data-testid="pause-warning-count">
                    {warningCount} of {warningLimit}
                  </span>
                  . The questions are hidden while you're away. Your answers are safe and this is the same test.
                </p>
              )}
              {integrity.needsFullscreen && (
                <p className="mt-2 text-sm text-slate-700" data-testid="pause-reason-fullscreen">
                  The test runs in full screen. Enter full screen to see the questions.
                </p>
              )}
              <Button className="mt-5 h-11 w-full" onClick={() => void onResume()} data-testid="resume-test-button">
                {requireFullscreen ? <Maximize className="size-4" /> : null}
                {integrity.needsFullscreen ? "Enter full screen" : requireFullscreen ? "Resume in full screen" : "Resume test"}
              </Button>
            </div>
          )}
        </div>
      )}

      {phase === "submitting" && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-white/90 p-4 backdrop-blur-sm" data-testid="submitting-overlay">
          {terminated ? (
            <div className="flex max-w-sm flex-col items-center text-center" data-testid="closing-for-warnings">
              <span className="grid size-16 place-items-center rounded-2xl bg-red-100">
                <ShieldAlert className="size-8 text-red-600" />
              </span>
              <h2 className="mt-5 font-heading text-xl font-bold text-ink">Test terminated after {warningLimit} violations</h2>
              <p className="mt-2 text-sm text-slate-600">Saving the violation log for your teacher…</p>
              <Loader2 className="mt-4 size-5 animate-spin text-red-600" />
            </div>
          ) : (
            <div className="flex max-w-sm flex-col items-center text-center">
              <span className="relative grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-amber-100 to-orange-100">
                <Sparkles className="size-7 text-amber-600" />
                <Loader2 className="absolute -right-2 -top-2 size-5 animate-spin text-amber-600" />
              </span>
              <h2 className="mt-5 font-heading text-xl font-bold text-ink">Checking your understanding…</h2>
              <p className="mt-2 text-sm text-slate-600">Gemini is comparing your answers and conclusion with the topic's key points. This usually takes a few seconds.</p>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
