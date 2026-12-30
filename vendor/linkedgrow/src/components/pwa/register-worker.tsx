"use client";

import { useEffect } from "react";

export function RegisterWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    const register = () => {
      void navigator.serviceWorker.register("/cit-sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
        // Installation remains available through browsers that do not need a worker.
      });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);
  return null;
}
