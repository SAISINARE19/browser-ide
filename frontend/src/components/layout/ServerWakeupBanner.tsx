import { useEffect, useState, useSyncExternalStore } from "react";
import { Loader2 } from "lucide-react";
import { serverStatus } from "@/lib/api";

// Free hosting (e.g. Render) sleeps when idle; tell the user why the first request is slow.
export default function ServerWakeupBanner() {
  const waiting = useSyncExternalStore(serverStatus.subscribe, serverStatus.waiting);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!waiting) {
      setShow(false);
      return;
    }
    const t = window.setTimeout(() => setShow(true), 1200);
    return () => window.clearTimeout(t);
  }, [waiting]);

  if (!show) return null;
  return (
    <div
      role="status"
      data-testid="server-wakeup-banner"
      className="pointer-events-none fixed left-1/2 top-3 z-[60] flex -translate-x-1/2 animate-rise items-center gap-2.5 rounded-full border border-amber-300 bg-amber-50/95 px-4 py-2 text-sm text-amber-700 shadow-[0_0_25px_rgba(245,158,11,0.15)] backdrop-blur"
    >
      <Loader2 className="size-4 animate-spin text-brand-deep" />
      Waking up server… the first request can take up to a minute.
    </div>
  );
}
