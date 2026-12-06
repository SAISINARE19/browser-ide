import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Coins, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import AppShell, { Overline } from "@/components/layout/AppShell";
import { ErrorPanel } from "@/components/layout/States";
import BuddyAvatar, { THEMES } from "@/components/community/BuddyAvatar";
import { Button } from "@/components/ui/button";
import { apiGet, apiPatch, apiPost, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Equipped, ShopItem } from "@/lib/community";
import { cn } from "@/lib/utils";

const SLOTS: { slot: ShopItem["slot"]; title: string; hint: string }[] = [
  { slot: "theme", title: "Profile themes", hint: "The colour of your profile banner" },
  { slot: "frame", title: "Avatar frames", hint: "A ring around your avatar" },
  { slot: "outfit", title: "Byte outfits", hint: "Dress up your buddy avatar" },
];

export default function ShopPage() {
  const qc = useQueryClient();
  const { user, profile } = useAuth();
  const q = useQuery({ queryKey: ["community", "shop"], queryFn: () => apiGet<{ balance: number; items: ShopItem[] }>("/community/shop") });
  const refresh = () => ["shop", "me", "profile"].forEach((k) => void qc.invalidateQueries({ queryKey: ["community", k] }));
  const buy = useMutation({
    mutationFn: (id: string) => apiPost(`/community/shop/${id}/buy`),
    onSuccess: () => { toast.success("Unlocked and equipped!"); refresh(); },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const equip = useMutation({
    mutationFn: (item: ShopItem) => apiPatch("/community/me", { equipped: { [item.slot]: item.id } }),
    onSuccess: () => { toast.success("Equipped"); refresh(); },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const items = q.data?.items ?? [];
  const equipped: Equipped = Object.fromEntries(items.filter((i) => i.equipped).map((i) => [i.slot, i.id]));
  const student = profile?.role === "student";
  return (
    <AppShell theme="learning">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Overline>XP shop</Overline>
          <h1 className="mt-3 font-heading text-4xl font-black tracking-tight text-ink sm:text-5xl">Make your profile yours</h1>
          <p className="mt-3 max-w-xl text-sm text-slate-600">Spend XP on looks only. Spending never lowers your level or your rank.</p>
        </div>
        <div className="flex items-center gap-4 rounded-3xl border border-amber-100 bg-white p-4 shadow-sm">
          <BuddyAvatar equipped={equipped} photo={null} size={72} />
          <div>
            <p className="flex items-center gap-1.5 font-heading text-2xl font-black text-orange-600" data-testid="shop-balance"><Coins className="size-5" />{q.data?.balance ?? "—"}</p>
            <p className="text-xs text-slate-500">XP to spend · {profile?.name ?? user?.displayName}</p>
          </div>
        </div>
      </header>
      {q.isError && <div className="mt-6"><ErrorPanel message="We couldn't load the shop." onRetry={() => void q.refetch()} /></div>}
      <div className="mt-10 flex flex-col gap-10">
        {SLOTS.map(({ slot, title, hint }) => (
          <section key={slot} data-testid={`shop-section-${slot}`}>
            <h2 className="font-heading text-lg font-bold text-ink">{title}</h2>
            <p className="text-xs text-slate-500">{hint}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {items.filter((i) => i.slot === slot).map((item) => {
                const afford = (q.data?.balance ?? 0) >= item.price;
                return (
                  <div key={item.id} className={cn("flex flex-col items-center gap-3 rounded-2xl border bg-white p-4 text-center shadow-[0_8px_24px_rgba(234,88,12,0.06)]", item.equipped ? "border-orange-400 ring-2 ring-orange-100" : "border-amber-100")} data-testid={`shop-item-${item.id}`}>
                    {slot === "theme" ? (
                      <span className="h-16 w-full rounded-xl" style={{ background: THEMES[item.id] }} />
                    ) : (
                      <BuddyAvatar equipped={{ ...equipped, [slot]: item.id }} size={64} />
                    )}
                    <p className="text-sm font-semibold text-ink">{item.name}</p>
                    {item.equipped ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700"><Check className="size-3.5" />Equipped</span>
                    ) : item.owned ? (
                      <Button size="sm" variant="outline" className="border-amber-200" onClick={() => equip.mutate(item)} disabled={equip.isPending} data-testid={`shop-equip-${item.id}`}>Equip</Button>
                    ) : (
                      <Button size="sm" onClick={() => buy.mutate(item.id)} disabled={!student || !afford || buy.isPending} data-testid={`shop-buy-${item.id}`}>
                        {buy.isPending && buy.variables === item.id ? <Loader2 className="size-3.5 animate-spin" /> : afford ? <Coins className="size-3.5" /> : <Lock className="size-3.5" />}
                        {item.price} XP
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </AppShell>
  );
}
