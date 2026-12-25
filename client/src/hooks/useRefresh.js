import { useEffect } from "react";

export function useRefresh(refresh, enabled = true, interval = 15000) {
  useEffect(() => {
    if (!enabled) return;
    const update = () => {
      if (!document.hidden) refresh();
    };
    const timer = setInterval(update, interval);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, [refresh, enabled, interval]);
}
