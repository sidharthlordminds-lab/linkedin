"use client";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import type { ModulePermissions } from "../../../shared/admin-permissions";
import { MODULES, type ModuleAccess } from "../../../shared/module-policy";
/** Read saved policies independently of cached root/nested session providers. */
export function useModuleNavigation() {
  const { data: session, status } = useSession();
  const id = session?.user?.id;
  const [snapshot, setSnapshot] = useState<{
    id: string;
    role: string;
    access: ModuleAccess;
    permissions: ModulePermissions;
  } | null>(null);
  useEffect(() => {
    if (status !== "authenticated" || !id) {
      setSnapshot(null);
      return;
    }
    const controller = new AbortController();
    let generation = 0;
    const refresh = async () => {
      const request = ++generation;
      try {
        const r = await fetch("/api/user/modules", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (r.status === 401 && !controller.signal.aborted) window.location.replace("/sign-in");
        if (!r.ok) {
          if (request === generation) setSnapshot(null);
          return;
        }
        const d = await r.json();
        if (request !== generation || controller.signal.aborted) return;
        if (
          d.id !== id ||
          !MODULES.every(
            (m) =>
              typeof d.access?.[m.id] === "boolean" &&
              typeof d.permissions?.[m.id]?.edit === "boolean" &&
              typeof d.permissions?.[m.id]?.visible === "boolean",
          )
        ) {
          setSnapshot(null);
          return;
        }
        setSnapshot({
          id,
          role: d.role,
          access: d.access,
          permissions: d.permissions,
        });
      } catch {
        if (!controller.signal.aborted && request === generation)
          setSnapshot(null);
      }
    };
    void refresh();
    const interval = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [id, status]);
  const current =
    status === "authenticated" && snapshot?.id === id ? snapshot : null;
  return {
    access: current?.access ?? null,
    permissions: current?.permissions ?? null,
    role: current?.role,
    ready: !!current,
  };
}
