"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronLeft,
  Eye,
  Loader2,
  RotateCcw,
  Search,
  Shield,
  Users,
} from "lucide-react";
import {
  MODULES,
  type ModuleAccess,
  type ModuleId,
} from "../../../shared/module-policy";
import {
  normalizePermissions,
  type ModulePermissions,
} from "../../../shared/admin-permissions";
type Admin = {
  id: string;
  name: string | null;
  email: string;
  account_disabled: number;
  session_version: number;
  revision: number;
};
type Detail = {
  admin: Admin;
  permissions: ModulePermissions;
  effective: ModulePermissions;
  roleAccess: ModuleAccess;
  inherited: boolean;
  audit: {
    id: string;
    actor_name: string | null;
    created_at: number;
    changes: string;
  }[];
};
const button =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed";
export function AdminPermissionManager() {
  const [admins, setAdmins] = useState<Admin[]>([]),
    [selected, setSelected] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null),
    [draft, setDraft] = useState<ModulePermissions | null>(null);
  const [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [search, setSearch] = useState("");
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const dirty =
    !!draft &&
    !!detail &&
    JSON.stringify(draft) !== JSON.stringify(detail.permissions);
  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/admin/permissions", { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setAdmins(d.admins);
      setSelected((current) => current || d.admins[0]?.id || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Admins.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void loadList();
  }, [loadList]);
  const loadDetail = useCallback(async (id: string, signal?: AbortSignal) => {
    const r = await fetch(
      "/api/admin/permissions?id=" + encodeURIComponent(id),
      { cache: "no-store", signal },
    );
    const d = await r.json();
    if (!r.ok) throw Error(d.error);
    setDetail(d);
    setDraft(d.permissions);
  }, []);
  useEffect(() => {
    if (!selected) return;
    setDetail(null);
    setDraft(null);
    setError("");
    setNotice("");
    const c = new AbortController();
    void loadDetail(selected, c.signal).catch((e) => {
      if (!c.signal.aborted) setError(e.message);
    });
    return () => c.abort();
  }, [selected, loadDetail]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function changeStatus() {
    if (!detail) return;
    const disabled = !detail.admin.account_disabled;
    if (disabled && !window.confirm("Disable " + detail.admin.email + " and revoke their sessions immediately?")) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/permissions", {
        method: "PATCH", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({id:detail.admin.id, disabled, version:detail.admin.session_version})
      });
      if (!response.ok) throw Error((await response.json()).error);
      await loadDetail(selected);
      await loadList();
      setNotice(disabled ? "Account disabled. Existing sessions are revoked." : "Account enabled. The Admin can sign in again.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update account."); }
    finally { setSaving(false); }
  }
  const toggle = (module: ModuleId, action: "visible" | "edit") => {
    if (!draft) return;
    const next = structuredClone(draft);
    const on = !next[module][action];
    next[module][action] = on;
    if (action === "edit" && on) next[module].visible = true;
    if (action === "visible" && !on) next[module].edit = false;
    setDraft(next);
    setNotice("");
  };
  const save = async (reset = false) => {
    if (!detail || !draft) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch("/api/admin/permissions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selected,
          revision: Number(detail.admin.revision),
          permissions: draft,
          reset,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      await loadDetail(selected);
      setNotice(
        reset
          ? "Individual overrides removed. This Admin now inherits the role settings."
          : "Admin permissions saved. New requests and upcoming jobs use these permissions.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save permissions.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-4 pb-28 sm:p-7 lg:p-10">
      <Link
        href="/dashboard/admin"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground"
      >
        <ChevronLeft size={16} />
        Administration overview
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-orange-500">
            <Shield size={15} />
            Super Admin
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Individual Admin permissions
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Choose an Admin, then set View and Edit access for each CIT module.
            Role-wide module switches remain the upper limit.
          </p>
        </div>
        <Link className={button} href="/dashboard/admin/users">
          <Users size={16} />
          Manage accounts
        </Link>
      </header>
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-600 dark:text-green-400"
        >
          {notice}
        </div>
      )}
      {loading ? (
        <div className="flex items-center gap-2 p-8">
          <Loader2 className="animate-spin" size={18} />
          Loading Admin accounts…
        </div>
      ) : !admins.length ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
          <Users className="mx-auto mb-4 text-orange-500" />
          <h2 className="text-xl font-semibold">Create your first Admin</h2>
          <p className="my-3 text-sm text-muted-foreground">
            Only regular Admin accounts appear here. Super Admin permissions are
            always unrestricted.
          </p>
          <Link className={button} href="/dashboard/admin/users">
            Create an Admin account
          </Link>
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-border bg-card p-3 lg:sticky lg:top-20">
            <label className="relative mb-3 block">
              <Search
                size={15}
                className="absolute left-3 top-3 text-muted-foreground"
              />
              <input
                aria-label="Search Admins"
                className="w-full rounded-xl border border-border bg-background py-2.5 pl-9 pr-3 text-sm"
                placeholder="Search Admins…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <div className="max-h-80 space-y-1 overflow-y-auto lg:max-h-[65vh]">
              {admins
                .filter((a) =>
                  (a.name + " " + a.email)
                    .toLowerCase()
                    .includes(search.toLowerCase()),
                )
                .map((a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      if (a.id === selected) return;
                      if (
                        dirty &&
                        !confirm(
                          "Discard unsaved permission changes for this Admin?",
                        )
                      )
                        return;
                      setSelected(a.id);
                    }}
                    disabled={saving}
                    aria-pressed={a.id === selected}
                    className={
                      "w-full rounded-xl border p-3 text-left transition " +
                      (a.id === selected
                        ? "border-orange-500/40 bg-orange-500/10"
                        : "border-transparent hover:bg-accent")
                    }
                  >
                    <p className="truncate text-sm font-semibold">
                      {a.name || a.email}{a.account_disabled ? " (disabled)" : ""}
                    </p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {a.email}
                    </p>
                  </button>
                ))}
            </div>
          </aside>
          {!detail || !draft ? (
            <div
              role="status"
              className="rounded-2xl border border-border bg-card p-10 text-sm text-muted-foreground"
            >
              {error ? "Select an Admin to retry." : "Loading permissions…"}
            </div>
          ) : (
            <section className="min-w-0 space-y-4">
              <div className="rounded-2xl border border-orange-500/20 bg-orange-500/5 p-5">
                <h2 className="text-xl font-semibold">
                  {detail.admin.name || detail.admin.email}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {detail.admin.email} ·{" "}
                  {detail.inherited
                    ? "Inheriting Admin role settings"
                    : "Individual permissions configured"}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span>Account {detail.admin.account_disabled ? "disabled" : "enabled"}</span>
                  <button className={button} disabled={dirty || saving} onClick={changeStatus}>
                    {detail.admin.account_disabled ? "Enable Admin" : "Disable Admin"}
                  </button>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  View allows reviewing existing data. Edit allows changes, AI
                  generation, publishing and other actions. Turning View off
                  also turns Edit off. Personal account security settings remain
                  accessible.
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  LinkedIn and Business CRM are parent modules. A parent set to
                  read-only limits its child tools to read-only too. Work
                  already running may finish.
                </p>
                <Link
                  href="/dashboard/admin/modules"
                  className="mt-3 inline-block text-xs text-orange-500 underline"
                >
                  Manage role-wide module switches
                </Link>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  className={button}
                  disabled={saving}
                  onClick={() =>
                    setDraft(
                      normalizePermissions(
                        Object.fromEntries(
                          MODULES.map((m) => [
                            m.id,
                            { visible: true, edit: true },
                          ]),
                        ),
                      ),
                    )
                  }
                >
                  Enable all
                </button>
                <button
                  className={button}
                  disabled={saving}
                  onClick={() => setDraft(normalizePermissions({}))}
                >
                  Clear all
                </button>
                <button
                  className={button}
                  disabled={saving}
                  onClick={() =>
                    setDraft(
                      normalizePermissions(
                        Object.fromEntries(
                          MODULES.map((m) => [
                            m.id,
                            { visible: true, edit: false },
                          ]),
                        ),
                      ),
                    )
                  }
                >
                  <Eye size={15} />
                  All read-only
                </button>
                <button
                  className={button}
                  disabled={saving || detail.inherited}
                  onClick={() => {
                    if (
                      confirm(
                        "Remove individual permissions and inherit the current Admin role settings?",
                      )
                    )
                      void save(true);
                  }}
                >
                  <RotateCcw size={15} />
                  Use role defaults
                </button>
              </div>
              <div className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="grid grid-cols-[minmax(0,1fr)_64px_64px] gap-2 border-b border-border bg-muted/40 p-4 text-xs font-semibold sm:grid-cols-[minmax(0,1fr)_90px_90px]">
                  <span>CIT MODULE</span>
                  <span className="text-center">VIEW</span>
                  <span className="text-center">EDIT</span>
                </div>
                {MODULES.map((m) => (
                  <div
                    key={m.id}
                    className="grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-2 border-b border-border p-4 last:border-0 sm:grid-cols-[minmax(0,1fr)_90px_90px]"
                  >
                    <div className="pr-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-orange-500">
                        {m.group}
                      </p>
                      <h3 className="mt-1 text-sm font-semibold">{m.name}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {m.description}
                      </p>
                      {!detail.roleAccess[m.id] ? (
                        <p className="mt-1 text-xs text-amber-600">
                          Disabled for the Admin role
                        </p>
                      ) : !detail.effective[m.id].visible &&
                        draft[m.id].visible ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Limited by parent module permissions
                        </p>
                      ) : null}
                    </div>
                    {(["visible", "edit"] as const).map((action) => (
                      <div key={action} className="flex justify-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={draft[m.id][action]}
                          aria-label={`${action === "visible" ? "View" : "Edit"} ${m.name}`}
                          disabled={saving || !detail.roleAccess[m.id]}
                          onClick={() => toggle(m.id, action)}
                          className={
                            "relative h-7 w-12 rounded-full transition disabled:opacity-40 " +
                            (draft[m.id][action]
                              ? "bg-orange-500"
                              : "bg-muted-foreground/30")
                          }
                        >
                          <span
                            className={
                              "absolute left-0 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-orange-600 shadow transition-transform " +
                              (draft[m.id][action]
                                ? "translate-x-6"
                                : "translate-x-1")
                            }
                          >
                            {draft[m.id][action] && <Check size={12} />}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <div className="sticky bottom-24 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-lg backdrop-blur lg:bottom-4">
                <span
                  className="text-sm text-muted-foreground"
                  aria-live="polite"
                >
                  {saving
                    ? "Saving permissions…"
                    : dirty
                      ? "Unsaved permission changes"
                      : "Permissions are up to date"}
                </span>
                <div className="flex gap-2">
                  <button
                    className={button}
                    disabled={saving || !dirty}
                    onClick={() =>
                      setDraft(structuredClone(detail.permissions))
                    }
                  >
                    Discard
                  </button>
                  <button
                    className={
                      button +
                      " border-orange-500 bg-orange-500 text-black hover:bg-orange-400"
                    }
                    disabled={saving || !dirty}
                    onClick={() => void save()}
                  >
                    {saving ? (
                      <Loader2 className="animate-spin" size={15} />
                    ) : (
                      <Check size={15} />
                    )}
                    Save permissions
                  </button>
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="text-lg font-semibold">Permission history</h2>
                {detail.audit.length ? (
                  detail.audit.map((a) => (
                    <div
                      className="border-b border-border py-3 last:border-0"
                      key={a.id}
                    >
                      <p className="text-sm">
                        {a.actor_name || "Super Admin"}{" "}
                        {JSON.parse(a.changes).status ? JSON.parse(a.changes).status.toLowerCase() + " this account" : JSON.parse(a.changes).reset
                          ? "restored role defaults"
                          : "updated individual permissions"}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {new Date(Number(a.created_at)).toLocaleString()}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">
                    No individual permission changes yet.
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
