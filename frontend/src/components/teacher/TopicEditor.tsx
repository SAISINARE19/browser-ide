import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Plus, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/layout/AuthLayout";
import { apiPost, apiPut, errorMessage } from "@/lib/api";
import { formatClock } from "@/lib/format";
import type { TeacherTopic, TopicUpsert, YoutubeCheck, YoutubeCheckRequest } from "@/lib/types";
import { loadYouTubeApi, safe, ytErrorMessage, type YTPlayer } from "@/lib/youtube";
import { cn } from "@/lib/utils";

export const teacherTopicsKey = ["teacher-topics"] as const;

/** Loads the video in a real embedded player: confirms it plays in-app and reads its duration. */
function VideoPreview({ videoId, onDuration, onError }: { videoId: string; onDuration: (d: number) => void; onError: (m: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const cb = useRef({ onDuration, onError });
  useEffect(() => {
    cb.current = { onDuration, onError };
  });
  useEffect(() => {
    let player: YTPlayer | null = null;
    let cancelled = false;
    let timer = 0;
    let tries = 0;
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !host.current) return;
        const el = document.createElement("div");
        host.current.replaceChildren(el);
        player = new YT.Player(el, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: { rel: 0, playsinline: 1, modestbranding: 1 },
          events: {
            onReady: (e) => {
              const poll = () => {
                const d = safe(() => e.target.getDuration(), 0);
                if (d > 0) cb.current.onDuration(d);
                else if (tries++ < 20) timer = window.setTimeout(poll, 500);
              };
              poll();
            },
            onError: (e) => cb.current.onError(ytErrorMessage(e.data)),
          },
        });
      })
      .catch(() => cb.current.onError("The YouTube player failed to load."));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      safe(() => player?.destroy(), undefined);
    };
  }, [videoId]);
  return (
    <div
      ref={host}
      className="aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-black [&_iframe]:h-full [&_iframe]:w-full"
      data-testid="topic-video-preview"
    />
  );
}

function EditorForm({ topic, allTopics, onDone }: { topic: TeacherTopic | null; allTopics: TeacherTopic[]; onDone: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(topic?.title ?? "");
  const [subject, setSubject] = useState(topic?.subject ?? "Data Structures");
  const [url, setUrl] = useState(topic && !topic.isPlaceholder ? `https://www.youtube.com/watch?v=${topic.videoId}` : "");
  const [points, setPoints] = useState<string[]>(topic?.keyPoints.map((k) => k.text) ?? ["", "", ""]);
  const [prereqs, setPrereqs] = useState<string[]>(topic?.prerequisites ?? []);
  const [duration, setDuration] = useState<number | null>(topic?.durationSec ?? null);
  const [check, setCheck] = useState<(YoutubeCheck & { url: string }) | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const checkVideo = useMutation({
    mutationFn: () => apiPost<YoutubeCheck>("/teacher/youtube/check", { url: url.trim() } satisfies YoutubeCheckRequest),
    onSuccess: (res) => {
      setCheck({ ...res, url: url.trim() });
      setPlayError(null);
      if (res.videoId !== topic?.videoId) setDuration(null);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const save = useMutation({
    mutationFn: (body: TopicUpsert) => (topic ? apiPut<TeacherTopic>(`/teacher/topics/${topic.id}`, body) : apiPost<TeacherTopic>("/teacher/topics", body)),
    onSuccess: (saved) => {
      void qc.invalidateQueries({ queryKey: teacherTopicsKey });
      void qc.invalidateQueries({ queryKey: ["teacher-overview"] });
      toast.success(topic ? `Saved “${saved.title}”.` : `Added “${saved.title}”.`);
      onDone();
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const checkedCurrent = check && check.url === url.trim();
  const blocked = (checkedCurrent && !check.embeddable) || !!playError;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const kp = points.map((p) => p.trim()).filter(Boolean);
    if (!title.trim()) return setError("Give the topic a title.");
    if (!subject.trim()) return setError("Give the topic a subject.");
    if (!kp.length) return setError("Add at least one key point — the AI scores conclusions against them.");
    if (blocked) return setError(playError ?? check?.reason ?? "This video can't be embedded. Use a different link.");
    save.mutate({ title: title.trim(), subject: subject.trim(), youtubeUrl: url.trim(), durationSec: duration, keyPoints: kp, prerequisites: prereqs });
  }

  const others = allTopics.filter((t) => t.id !== topic?.id);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate data-testid="topic-editor-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="topic-title">Title</Label>
          <Input id="topic-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Binary Search Trees" data-testid="topic-title-input" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="topic-subject">Subject</Label>
          <Input id="topic-subject" value={subject} onChange={(e) => setSubject(e.target.value)} data-testid="topic-subject-input" />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="topic-url">YouTube link</Label>
        <div className="flex gap-2">
          <Input
            id="topic-url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setPlayError(null);
            }}
            placeholder="https://www.youtube.com/watch?v=…"
            data-testid="topic-url-input"
          />
          <Button
            type="button"
            variant="outline"
            className="shrink-0 border-slate-300 bg-transparent hover:border-brand hover:text-brand-deep"
            disabled={!url.trim() || checkVideo.isPending}
            onClick={() => checkVideo.mutate()}
            data-testid="check-video-button"
          >
            {checkVideo.isPending && <Loader2 className="size-4 animate-spin" />} Check video
          </Button>
        </div>
        <p className="text-xs text-slate-500">Leave empty to keep a placeholder — students see “Video not added yet”.</p>
        {checkedCurrent && (
          <p
            className={cn("flex items-center gap-1.5 text-sm", check.embeddable && !playError ? "text-emerald-700" : "text-red-700")}
            data-testid="video-check-result"
          >
            {check.embeddable && !playError ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
            {check.embeddable && !playError ? `Can be embedded: ${check.title ?? check.videoId}` : (playError ?? check.reason)}
          </p>
        )}
        {checkedCurrent && check.embeddable && check.videoId && (
          <>
            <VideoPreview videoId={check.videoId} onDuration={(d) => setDuration(Math.round(d))} onError={setPlayError} />
            <p className="text-xs text-slate-600" data-testid="video-duration">
              {duration ? `Duration: ${formatClock(duration)}` : "Measuring duration… (it will also be measured on a student's first play)"}
            </p>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label>Key points</Label>
        <p className="-mt-1 text-xs text-slate-500">Gemini checks each student's conclusion against these and writes new retest questions from them.</p>
        {points.map((p, i) => (
          <div key={i} className="flex gap-2">
            <Input
              value={p}
              onChange={(e) => setPoints((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
              placeholder={`Key point ${i + 1}`}
              data-testid={`key-point-input-${i}`}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 text-slate-500 hover:text-red-700"
              onClick={() => setPoints((prev) => prev.filter((_, j) => j !== i))}
              disabled={points.length <= 1}
              aria-label={`Remove key point ${i + 1}`}
              data-testid={`remove-key-point-${i}`}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-fit text-amber-700 hover:bg-slate-100 hover:text-brand-deep"
          onClick={() => setPoints((prev) => [...prev, ""])}
          disabled={points.length >= 12}
          data-testid="add-key-point-button"
        >
          <Plus className="size-4" /> Add key point
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Prerequisites</Label>
        {others.length ? (
          <div className="flex flex-wrap gap-2">
            {others.map((t) => {
              const on = prereqs.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPrereqs((prev) => (on ? prev.filter((x) => x !== t.id) : [...prev, t.id]))}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs transition-[border-color,background-color,color] duration-150",
                    on ? "border-brand bg-brand text-ink" : "border-slate-300 text-slate-700 hover:border-slate-400",
                  )}
                  data-testid={`prerequisite-toggle-${t.id}`}
                >
                  {t.title}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No other topics yet.</p>
        )}
      </div>

      <FormError message={error} testId="topic-editor-error" />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone} data-testid="topic-editor-cancel">
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending} data-testid="topic-editor-save">
          {save.isPending && <Loader2 className="size-4 animate-spin" />} {topic ? "Save changes" : "Add topic"}
        </Button>
      </div>
    </form>
  );
}

export default function TopicEditor({
  open,
  onOpenChange,
  topic,
  allTopics,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  topic: TeacherTopic | null;
  allTopics: TeacherTopic[];
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border border-slate-200 bg-panel p-6 sm:max-w-2xl" data-testid="topic-editor-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl text-ink">{topic ? `Edit ${topic.title}` : "Add a topic"}</DialogTitle>
          <DialogDescription>Videos are checked for embedding before saving, so students never hit a blocked player.</DialogDescription>
        </DialogHeader>
        {open && <EditorForm key={topic?.id ?? "new"} topic={topic} allTopics={allTopics} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
