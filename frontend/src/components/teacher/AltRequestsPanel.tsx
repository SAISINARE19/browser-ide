import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyPanel } from "@/components/layout/States";
import { apiPost, errorMessage } from "@/lib/api";
import { formatAgo } from "@/lib/format";
import type { AltDecision, AltRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

export const requestsKey = ["teacher-requests"] as const;

const STATUS: Record<string, string> = {
  requested: "border-amber-300 text-amber-700",
  approved: "border-emerald-200 text-emerald-700",
  declined: "border-red-200 text-red-700",
};

export default function AltRequestsPanel({ rows }: { rows: AltRequest[] }) {
  const qc = useQueryClient();
  const decide = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      apiPost<AltRequest>(`/teacher/requests/${id}`, { approve } satisfies AltDecision),
    onSuccess: (res) => {
      qc.setQueryData<AltRequest[]>(requestsKey, (old) => old?.map((r) => (r.enrollmentId === res.enrollmentId ? res : r)));
      void qc.invalidateQueries({ queryKey: ["teacher-overview"] });
      toast.success(res.status === "approved" ? `${res.studentName} can now take a no-camera test.` : "Request declined.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (!rows.length)
    return (
      <EmptyPanel
        title="No requests"
        message="When a student doesn't consent to the camera, they can ask you for a no-camera test. Requests show up here."
      />
    );

  return (
    <ul className="flex flex-col gap-3" data-testid="alt-requests-list">
      {rows.map((r) => {
        const busy = decide.isPending && decide.variables?.id === r.enrollmentId;
        return (
          <li
            key={r.enrollmentId}
            className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-panel p-4 sm:flex-row sm:items-center"
            data-testid={`alt-request-${r.enrollmentId}`}
          >
            <div className="flex-1">
              <p className="font-medium text-ink">
                {r.studentName} <span className="font-normal text-slate-600">· {r.topicTitle}</span>
              </p>
              <p className="text-xs text-slate-500">Asked for a no-camera test {formatAgo(r.requestedAt)}</p>
            </div>
            <span className={cn("w-fit rounded-full border px-2.5 py-0.5 text-xs capitalize", STATUS[r.status])} data-testid={`alt-request-status-${r.enrollmentId}`}>
              {r.status}
            </span>
            {r.status === "requested" && (
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={() => decide.mutate({ id: r.enrollmentId, approve: true })} data-testid={`approve-request-${r.enrollmentId}`}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-slate-300 bg-transparent hover:border-red-400 hover:text-red-700"
                  disabled={busy}
                  onClick={() => decide.mutate({ id: r.enrollmentId, approve: false })}
                  data-testid={`decline-request-${r.enrollmentId}`}
                >
                  <X className="size-4" /> Decline
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
