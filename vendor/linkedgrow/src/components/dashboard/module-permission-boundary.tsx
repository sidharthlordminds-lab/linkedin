"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Eye } from "lucide-react";
import { useModuleNavigation } from "./use-module-navigation";
import { requiredModules, type ModuleId } from "../../../shared/module-policy";
import { isViewControl } from "../../../shared/permission-controls";
import { deniedPermission } from "../../../shared/admin-permissions";
export function ModulePermissionBoundary({
  children,
}: {
  children: ReactNode;
}) {
  const { permissions, role, ready } = useModuleNavigation();
  const path = usePathname();
  const router=useRouter();
  useEffect(()=>{if(ready&&permissions&&deniedPermission(permissions,path))router.replace("/dashboard/module-unavailable");},[ready,permissions,path,router]);
  const root = useRef<HTMLDivElement>(null);
  const modules = requiredModules(path);
  const readOnly =
    ready &&
    modules.some((m) => permissions?.[m].visible && !permissions[m].edit);
  useEffect(() => {
    if (!root.current) return;
    const container = document.body;
    if (role === "super_admin") return;
    const disabled = new Set<HTMLElement>();
    const fields = new Map<HTMLInputElement | HTMLTextAreaElement, boolean>();
    const editable = new Map<HTMLElement, string | null>();
    const hidden = new Map<HTMLAnchorElement, boolean>();
    const pageModules = requiredModules(path);
    const permitted = (element: HTMLElement) => {
      if (
        element.closest("[data-permission-nav],.sb-dock") ||
        element.closest('[data-permission-action="view"]')
      )
        return true;
      const intent = element.getAttribute(
        "data-permission-module",
      ) as ModuleId | null;
      const label = [
        element.getAttribute("aria-label"),
        element.getAttribute("title"),
        element.textContent,
      ]
        .filter(Boolean)
        .join(" ");
      const extra: ModuleId[] = intent
        ? [intent]
        : /sync/i.test(label)
          ? ["linkedin", "analytics"]
          : /generate|rewrite|rephrase|shorten|lengthen|hashtags|AI image|AI edit/i.test(
                label,
              )
            ? ["linkedin", "ai"]
            : [];
      const needed = [...pageModules, ...extra];
      if (!needed.length) return true;
      const blocked =
        !ready ||
        !permissions ||
        needed.some((m) => !permissions[m].visible || !permissions[m].edit);
      if (!blocked) return true;
      if (extra.length) return false;
      if (element.matches("input,textarea,select")) {
        if (
          path === "/dashboard/calendar" &&
          element.matches(
            "input[type=date],input[type=month],input[type=week],input[type=number],select",
          )
        )
          return true;
        const description = [
          element.getAttribute("type"),
          element.getAttribute("placeholder"),
          element.getAttribute("aria-label"),
          element.id,
        ].join(" ");
        return /search|filter|sort/i.test(description);
      }
      return isViewControl(label, element.getAttribute("role"));
    };
    const apply = () => {
      for (const el of container.querySelectorAll<HTMLElement>(
        'button,[role="button"],[role="menuitem"],input,textarea,select,[contenteditable],canvas',
      )) {
        const allowed = permitted(el);
        if (!allowed) {
          if ("disabled" in el && !(el as HTMLButtonElement).disabled) {
            (el as HTMLButtonElement).disabled = true;
            disabled.add(el);
          }
          if (!el.hasAttribute("data-permission-readonly")) {
            el.setAttribute("data-permission-readonly", "true");
            el.setAttribute("aria-disabled", "true");
          }
          if (
            el instanceof HTMLInputElement ||
            el instanceof HTMLTextAreaElement
          ) {
            if (!fields.has(el)) fields.set(el, el.readOnly);
            el.readOnly = true;
          }
          if (el.hasAttribute("contenteditable") && !editable.has(el)) {
            editable.set(el, el.getAttribute("contenteditable"));
            el.setAttribute("contenteditable", "false");
          }
        }
      }
      for (const a of container.querySelectorAll<HTMLAnchorElement>(
        'a[href^="/dashboard"]',
      )) {
        if (a.closest("[data-permission-nav],.sb-dock")) continue;
        if (
          permissions &&
          deniedPermission(permissions, a.getAttribute("href")!.split("?")[0])
        ) {
          if (!hidden.has(a)) hidden.set(a, a.hidden);
          a.hidden = true;
        }
      }
    };
    const refuse = (event: Event) => {
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(
              'button,[role="button"],[role="menuitem"],input,textarea,select,[contenteditable],canvas',
            )
          : null;
      if (target && !permitted(target)) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
      }
    };
    const submit = (event: Event) => {
      if (
        !ready ||
        (permissions && deniedPermission(permissions, path, "POST"))
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "aria-label", "contenteditable"],
    });
    container.addEventListener("click", refuse, true);
    container.addEventListener("pointerdown", refuse, true);
    container.addEventListener("submit", submit, true);
    return () => {
      observer.disconnect();
      container.removeEventListener("click", refuse, true);
      container.removeEventListener("pointerdown", refuse, true);
      container.removeEventListener("submit", submit, true);
      for (const el of disabled) (el as HTMLButtonElement).disabled = false;
      for (const [el, value] of fields) el.readOnly = value;
      for (const [el, value] of editable)
        value === null
          ? el.removeAttribute("contenteditable")
          : el.setAttribute("contenteditable", value);
      for (const [a, value] of hidden) a.hidden = value;
      container.querySelectorAll("[data-permission-readonly]").forEach((el) => {
        el.removeAttribute("data-permission-readonly");
        el.removeAttribute("aria-disabled");
      });
    };
  }, [permissions, ready, role, path]);
  return (
    <div ref={root}>
      {readOnly && (
        <div
          role="status"
          className="mx-4 mt-4 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300"
        >
          <Eye size={17} />
          Read-only access. You can review this module; changes and publishing
          are disabled.
        </div>
      )}
      {children}
    </div>
  );
}
