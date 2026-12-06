import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPatch, errorMessage } from "@/lib/api";
import type { MySettings, Section, Visibility } from "@/lib/community";
import { cn } from "@/lib/utils";

const VIS: { id: Visibility; label: string; hint: string }[] = [
  { id: "class", label: "Class only", hint: "Classmates and your teacher" },
  { id: "public", label: "Public", hint: "Anyone signed in to LearnTrace" },
  { id: "private", label: "Private", hint: "Only you and your teacher" },
];
const SECTIONS: { id: Section; label: string }[] = [
  { id: "stats", label: "Level, XP and streak" },
  { id: "badges", label: "Badges" },
  { id: "topics", label: "Topics understood" },
  { id: "activity", label: "Activity heatmap and feed" },
  { id: "certificates", label: "Certificates" },
];

export default function EditProfileDialog({ open, onOpenChange, ownedBadges }: { open: boolean; onOpenChange: (v: boolean) => void; ownedBadges: string[] }) {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ["community", "me"], queryFn: () => apiGet<MySettings>("/community/me"), enabled: open });
  const [bio, setBio] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("class");
  const [hidden, setHidden] = useState<Section[]>([]);
  const [pinned, setPinned] = useState<string[]>([]);
  const loaded = useRef(false);
  useEffect(() => {
    if (!open) loaded.current = false;
  }, [open]);
  useEffect(() => {
    if (!me.data || !open || loaded.current) return;
    loaded.current = true;
    setBio(me.data.bio);
    setVisibility(me.data.visibility);
    setHidden(me.data.hiddenSections);
    setPinned(me.data.pinnedBadges);
  }, [me.data, open]);
  const save = useMutation({
    mutationFn: () => apiPatch<MySettings>("/community/me", { bio, visibility, hiddenSections: hidden, pinnedBadges: pinned }),
    onSuccess: () => {
      toast.success("Profile updated");
      void qc.invalidateQueries({ queryKey: ["community"] });
      onOpenChange(false);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const togglePin = (b: string) => setPinned((p) => (p.includes(b) ? p.filter((x) => x !== b) : p.length >= 3 ? p : [...p, b]));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] max-w-lg overflow-y-auto" data-testid="edit-profile-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading">Edit profile</DialogTitle>
          <DialogDescription>Choose who can see your profile and what they see. Test scores and integrity warnings are never shown.</DialogDescription>
        </DialogHeader>
        <fieldset disabled={!me.data} className="flex flex-col gap-5 disabled:opacity-60" data-testid="edit-profile-fields">
          <div>
            <Label htmlFor="bio">Bio</Label>
            <Textarea id="bio" value={bio} maxLength={160} onChange={(e) => setBio(e.target.value)} placeholder="Learning DSA for placements" className="mt-1.5" data-testid="edit-profile-bio-input" />
            <p className="mt-1 text-right font-mono text-[10px] text-slate-400">{bio.length}/160</p>
          </div>
          <div>
            <Label>Who can see my profile</Label>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {VIS.map((v) => (
                <button key={v.id} type="button" onClick={() => setVisibility(v.id)} className={cn("rounded-xl border p-3 text-left transition-colors", visibility === v.id ? "border-orange-400 bg-orange-50" : "border-slate-200 hover:border-amber-300")} data-testid={`edit-profile-visibility-${v.id}`}>
                  <p className="text-sm font-semibold text-ink">{v.label}</p>
                  <p className="text-[11px] text-slate-500">{v.hint}</p>
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label>Hide these sections from others</Label>
            <div className="mt-2 flex flex-col gap-2">
              {SECTIONS.map((s) => (
                <label key={s.id} className="flex items-center gap-2 text-sm text-slate-700">
                  <Checkbox checked={hidden.includes(s.id)} onCheckedChange={(c) => setHidden((h) => (c ? [...h, s.id] : h.filter((x) => x !== s.id)))} data-testid={`edit-profile-hide-${s.id}`} />
                  {s.label}
                </label>
              ))}
            </div>
          </div>
          <div>
            <Label>Showcase badges (pick up to 3)</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {ownedBadges.map((b) => (
                <button key={b} type="button" onClick={() => togglePin(b)} className={cn("rounded-full border px-3 py-1 text-xs font-semibold transition-colors", pinned.includes(b) ? "border-orange-400 bg-orange-500 text-white" : "border-amber-200 bg-white text-slate-700 hover:border-amber-400")} data-testid={`edit-profile-pin-${b.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>{b}</button>
              ))}
              {!ownedBadges.length && <p className="text-sm text-slate-500">Earn a badge to showcase it here.</p>}
            </div>
          </div>
        </fieldset>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} data-testid="edit-profile-cancel-button">Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || !me.data} data-testid="edit-profile-save-button">
            {save.isPending && <Loader2 className="size-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
