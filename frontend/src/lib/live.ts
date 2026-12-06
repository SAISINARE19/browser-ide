import { useEffect, useRef } from "react";

// Replaces realtime listeners: re-runs `fn` every `ms` while the tab is visible.
export function usePoll(fn: () => void, ms: number, enabled = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => {
      if (!document.hidden) ref.current();
    }, ms);
    return () => window.clearInterval(id);
  }, [enabled, ms]);
}
