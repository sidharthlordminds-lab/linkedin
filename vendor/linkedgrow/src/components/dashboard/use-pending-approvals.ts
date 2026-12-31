"use client";

import { useEffect, useState } from "react";

/** Shared count for Super Admin navigation and the administration overview. */
export function usePendingApprovals(enabled: boolean) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function refresh() {
      if (document.visibilityState === "hidden") return;
      try {
        const response = await fetch("/api/admin/approvals?count", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const result = await response.json();
        if (!controller.signal.aborted) setCount(Number(result.count) || 0);
      } catch {
        // Retain the previous count during a temporary connection failure.
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("cit:approvals-updated", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("cit:approvals-updated", refresh);
    };
  }, [enabled]);

  return enabled ? count : 0;
}
