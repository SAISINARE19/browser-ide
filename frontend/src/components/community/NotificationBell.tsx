import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Bell, CameraOff, Heart, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import type { NotificationItem } from "@/lib/community";
import { cn } from "@/lib/utils";
import { timeAgo } from "./ActivityFeed";
import BuddyAvatar from "./BuddyAvatar";

const key = ["community", "notifications"];

function FollowBack({ n }: { n: NotificationItem }) {
  const qc = useQueryClient();
  const follow = useMutation({
    mutationFn: () => apiPost(`/community/follow/${n.actor?.uid}`),
    onSuccess: () => { toast.success(`You follow ${n.actor?.name} now`); void qc.invalidateQueries({ queryKey: ["community"] }); },
    onError: (err) => toast.error(errorMessage(err)),
  });
  if (n.isFollowingActor) return <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600"><UserCheck className="size-3" />Following</span>;
  return (
    <button type="button" onClick={() => follow.mutate()} disabled={follow.isPending} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-500 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-orange-600" data-testid={`notification-follow-back-${n.id}`}>
      <UserPlus className="size-3" />Follow back
    </button>
  );
}

export default function NotificationBell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: key, queryFn: () => apiGet<{ items: NotificationItem[]; unread: number }>("/community/notifications"), refetchInterval: 15_000 });
  const read = useMutation({ mutationFn: () => apiPost("/community/notifications/read"), onSuccess: () => void qc.invalidateQueries({ queryKey: key }) });
  const unread = q.data?.unread ?? 0;
  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (!v && unread) read.mutate(); }}>
      <PopoverTrigger className="relative grid size-10 place-items-center rounded-full text-slate-600 transition-colors hover:bg-amber-50 hover:text-ink" aria-label={`Notifications${unread ? ` (${unread} new)` : ""}`} data-testid="notifications-bell-button">
        <Bell className="size-5" />
        {unread > 0 && <span className="absolute right-1 top-1 grid min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-[18px] text-white" data-testid="notifications-unread-count">{unread > 9 ? "9+" : unread}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0" data-testid="notifications-panel">
        <div className="flex items-center justify-between border-b border-amber-100 px-4 py-3">
          <p className="font-heading text-sm font-bold text-ink">Notifications</p>
          {unread > 0 && <button type="button" onClick={() => read.mutate()} className="text-xs font-semibold text-orange-700 hover:underline" data-testid="notifications-mark-read-button">Mark all read</button>}
        </div>
        <ul className="max-h-[420px] overflow-y-auto">
          {(q.data?.items ?? []).map((n) => {
            const Icon = n.type === "kudos" ? Heart : n.type === "badge" ? Award : n.type.startsWith("alt_") ? CameraOff : UserPlus;
            return (
              <li key={n.id} className={cn("flex items-center gap-3 px-4 py-3", !n.read && "bg-orange-50/70")} data-testid={`notification-${n.id}`}>
                {n.actor ? (
                  <Link to={`/u/${n.actor.username}`} onClick={() => setOpen(false)} className="shrink-0"><BuddyAvatar equipped={n.actor.equipped} photo={n.actor.photoURL} size={40} /></Link>
                ) : (
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-orange-100 text-orange-600"><Icon className="size-5" /></span>
                )}
                <Link to={n.link ?? "#"} onClick={() => setOpen(false)} className="min-w-0 flex-1 text-sm text-slate-700">
                  {n.actor && <span className="font-semibold text-ink">{n.actor.name} </span>}{n.text}
                  <span className="mt-0.5 block font-mono text-[10px] text-slate-400">{timeAgo(n.createdAt)}</span>
                </Link>
                {n.type === "follow" && n.actor && <FollowBack n={n} />}
              </li>
            );
          })}
          {!q.data?.items.length && <li className="px-4 py-10 text-center text-sm text-slate-500" data-testid="notifications-empty">No notifications yet. When someone follows you or sends kudos, it shows up here.</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
