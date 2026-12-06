import { useState } from "react";
import { Pencil, Plus, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyPanel } from "@/components/layout/States";
import { formatClock } from "@/lib/format";
import type { TeacherTopic } from "@/lib/types";
import TopicEditor from "./TopicEditor";

export default function TopicsManager({ topics }: { topics: TeacherTopic[] }) {
  const [editing, setEditing] = useState<TeacherTopic | null>(null);
  const [open, setOpen] = useState(false);
  const titleOf = (id: string) => topics.find((t) => t.id === id)?.title ?? id;

  const openEditor = (t: TeacherTopic | null) => {
    setEditing(t);
    setOpen(true);
  };

  return (
    <div className="flex flex-col gap-4" data-testid="topics-manager">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">{topics.length} topics · prerequisites shape every student's Knowledge Map.</p>
        <Button onClick={() => openEditor(null)} data-testid="add-topic-button">
          <Plus className="size-4" /> Add topic
        </Button>
      </div>
      {topics.length === 0 ? (
        <EmptyPanel title="No topics yet" message="Add your first topic with a YouTube video and its key points." />
      ) : (
        <ul className="flex flex-col gap-3">
          {[...topics]
            .sort((a, b) => a.order - b.order)
            .map((t) => (
              <li key={t.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-panel p-4 sm:flex-row sm:items-start" data-testid={`teacher-topic-${t.id}`}>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-300 font-mono text-xs text-slate-600">
                  {String(t.order).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-heading text-base font-semibold text-ink">{t.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {t.subject} · {t.keyPoints.length} key points · {t.questionCount} questions in bank
                    {t.durationSec ? ` · ${formatClock(t.durationSec)}` : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {t.isPlaceholder && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 px-2 py-0.5 text-[11px] text-amber-700" data-testid={`topic-placeholder-${t.id}`}>
                        <VideoOff className="size-3" /> Video not added yet
                      </span>
                    )}
                    {t.prerequisites.map((p) => (
                      <span key={p} className="rounded-full border border-slate-300 px-2 py-0.5 text-[11px] text-slate-600">
                        needs {titleOf(p)}
                      </span>
                    ))}
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-slate-300 bg-transparent hover:border-brand hover:text-brand-deep"
                  onClick={() => openEditor(t)}
                  data-testid={`edit-topic-${t.id}`}
                >
                  <Pencil className="size-4" /> Edit
                </Button>
              </li>
            ))}
        </ul>
      )}
      <TopicEditor open={open} onOpenChange={setOpen} topic={editing} allTopics={topics} />
    </div>
  );
}
