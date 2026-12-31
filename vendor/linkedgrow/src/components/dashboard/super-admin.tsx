"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { usePendingApprovals } from "./use-pending-approvals";
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  Search,
  Settings2,
  Shield,
  Users,
  X,
} from "lucide-react";
import {
  MODULES,
  allModules,
  type ModuleAccess,
  type ModuleId,
} from "../../../shared/module-policy";

type Policies = { admin: ModuleAccess; user: ModuleAccess };
type Audit = {
  id: string;
  changes: string;
  created_at: number;
  actor_name: string | null;
};
type Summary = {
  roles: { role: string; count: number }[];
  posts: { status: string; count: number }[];
  accounts: { status: string; count: number }[];
  agents: { status: string; count: number }[];
  recent: {
    id: string;
    name: string | null;
    email: string;
    role: string;
    created_at: number | null;
  }[];
  audit: Audit[];
  policies: Policies;
  updatedAt: number;
};
const label = (v: string) =>
  v.replaceAll("_", " ").replace(/\b\w/g, (s) => s.toUpperCase());
const card = "rounded-2xl border border-border bg-card p-6";
const button =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 py-2.5 text-sm font-medium transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50";
function AuditList({ items }: { items: Audit[] }) {
  return (
    <div className="divide-y divide-border">
      {items.length ? (
        items.map((a) => {
          let changes: { module: string; role: string; enabled: boolean }[] =
            [];
          try {
            changes = JSON.parse(a.changes);
          } catch {}
          return (
            <div key={a.id} className="flex gap-3 py-4">
              <div className="mt-1 rounded-lg bg-orange-500/10 p-2 text-orange-500">
                <Settings2 size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {a.actor_name || "Super Admin"} updated module access
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {changes
                    .slice(0, 3)
                    .map(
                      (c) =>
                        `${MODULES.find((m) => m.id === c.module)?.name || c.module} ${c.enabled ? "enabled" : "disabled"} for ${label(c.role)}`,
                    )
                    .join(" · ")}
                  {changes.length > 3 ? ` · +${changes.length - 3} more` : ""}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {new Date(Number(a.created_at)).toLocaleString()}
                </p>
              </div>
            </div>
          );
        })
      ) : (
        <p className="py-8 text-sm text-muted-foreground">
          No module changes yet. Changes will appear here after you save them.
        </p>
      )}
    </div>
  );
}
export function SuperAdminScreen({ mode }: { mode: "overview" | "modules" }) {
  const { data: session } = useSession();
  const pendingApprovals = usePendingApprovals(session?.user?.role === "super_admin");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [policies, setPolicies] = useState<Policies>({
    admin: allModules(),
    user: allModules(),
  });
  const [saved, setSaved] = useState<Policies | null>(null);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await fetch(
        mode === "modules" ? "/api/admin/modules" : "/api/admin/overview",
        { cache: "no-store" },
      );
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Could not load administration data.");
      setPolicies(d.policies);
      setSaved(d.policies);
      setAudit(d.audit);
      if (mode === "overview") setSummary(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load dashboard.");
    } finally {
      setLoading(false);
    }
  }, [mode]);
  useEffect(() => {
    if (session?.user?.role === "super_admin") void load();
  }, [session?.user?.role, load]);
  const changes = (["admin", "user"] as const).flatMap((role) =>
    MODULES.filter(
      (m) => saved && policies[role][m.id] !== saved[role][m.id],
    ).map((m) => ({ role, module: m.id, enabled: policies[role][m.id] })),
  );
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (changes.length) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes.length]);
  const save = async () => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch("/api/admin/modules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changes }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Could not save access settings.");
      setSaved(structuredClone(policies));
      setNotice(
        "Module access saved. New requests and upcoming worker passes use these settings.",
      );
      const a = await fetch("/api/admin/modules", { cache: "no-store" });
      if (a.ok) setAudit((await a.json()).audit);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };
  if (session?.user?.role !== "super_admin") return null;
  const total = (rows: { count: number }[]) =>
    rows.reduce((n, r) => n + Number(r.count), 0);
  const count = (
    rows: { status: string; count: number }[],
    ...statuses: string[]
  ) =>
    rows
      .filter((r) => statuses.includes(r.status))
      .reduce((n, r) => n + Number(r.count), 0);
  const toggle = (role: "admin" | "user", id: ModuleId) => {
    setPolicies((p) => ({ ...p, [role]: { ...p[role], [id]: !p[role][id] } }));
    setNotice("");
  };
  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-6 sm:px-7 lg:px-10 lg:py-9">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-orange-500/20 bg-orange-500/10 px-3 py-1 text-xs font-semibold text-orange-500">
            <Shield size={13} />
            SUPER ADMIN
          </div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {mode === "overview"
              ? "Your application, at a glance"
              : "Module Management"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {mode === "overview"
              ? "Manage people, review LinkedIn activity and control what each role can access."
              : "Choose the tools available to Admins and Users. Super Admins always retain full access."}
          </p>
        </div>
        <button
          onClick={() => void load()}
          disabled={loading || saving || changes.length > 0}
          className={button}
          title={
            changes.length
              ? "Save or discard changes before refreshing"
              : "Refresh dashboard"
          }
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>
      <nav
        className="flex flex-wrap gap-2 border-b border-border pb-4"
        aria-label="Administration"
      >
        <Link
          className={
            button +
            (mode === "overview"
              ? " border-orange-500/40 bg-orange-500/10 text-orange-500"
              : "")
          }
          href="/dashboard/admin"
        >
          <LayoutDashboard size={16} />
          Overview
        </Link>
        <Link className={button} href="/dashboard/admin/users">
          <Users size={16} />
          Accounts
        </Link>
        <Link
          className={
            button +
            (mode === "modules"
              ? " border-orange-500/40 bg-orange-500/10 text-orange-500"
              : "")
          }
          href="/dashboard/admin/modules"
        >
          <Settings2 size={16} />
          Modules
        </Link>
        <Link className={button} href="/dashboard/admin/approvals">Sign-up approvals{pendingApprovals > 0 && <span className="rounded-full bg-orange-500 px-2 py-0.5 text-xs font-semibold text-white">{pendingApprovals}</span>}</Link>
        <Link className={button} href="/dashboard/admin/permissions"><Shield size={16}/>Admin permissions</Link>
      </nav>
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
          className="flex items-center gap-2 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-600 dark:text-green-400"
        >
          <CheckCircle2 size={18} />
          {notice}
        </div>
      )}
      {loading ? (
        <div
          role="status"
          className={
            card +
            " flex min-h-56 items-center justify-center gap-3 text-muted-foreground"
          }
        >
          <Loader2 className="animate-spin" size={22} />
          Loading administration data…
        </div>
      ) : mode === "overview" && summary ? (
        <>
          {pendingApprovals > 0 && <Link href="/dashboard/admin/approvals" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-500/40 bg-orange-500/10 p-5 text-orange-600 dark:text-orange-400">
            <span className="font-semibold">{pendingApprovals} {pendingApprovals === 1 ? "person is" : "people are"} waiting for approval</span>
            <span className="text-sm font-medium">Review sign-ups <ArrowRight size={16} className="inline" /></span>
          </Link>}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                title: "Total accounts",
                value: total(summary.roles),
                detail: `${summary.roles.find((r) => r.role === "admin")?.count || 0} Admins · ${summary.roles.find((r) => r.role === "user")?.count || 0} Users`,
                icon: Users,
              },
              {
                title: "LinkedIn accounts",
                value: total(summary.accounts),
                detail:
                  summary.accounts
                    .map((r) => `${r.count} ${r.status}`)
                    .join(" · ") || "No accounts connected",
                icon: Shield,
              },
              {
                title: "Published posts",
                value: count(summary.posts, "published"),
                detail: `${count(summary.posts, "queued", "scheduled", "publishing")} in publishing queue`,
                icon: CheckCircle2,
              },
              {
                title: "Lead agents",
                value: total(summary.agents),
                detail:
                  summary.agents
                    .map((r) => `${r.count} ${r.status}`)
                    .join(" · ") || "No lead agents created",
                icon: Activity,
              },
            ].map((m) => (
              <div key={m.title} className={card}>
                <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                  {m.title}
                  <m.icon size={18} className="text-orange-500" />
                </div>
                <p className="mt-5 text-4xl font-semibold tabular-nums">
                  {m.value}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {m.detail}
                </p>
              </div>
            ))}
          </div>
          <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
            <section className={card}>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Account overview</h2>
                <Link
                  href="/dashboard/admin/users"
                  className="flex items-center gap-1 text-xs font-medium text-orange-500"
                >
                  Manage accounts
                  <ArrowRight size={14} />
                </Link>
              </div>
              <div className="my-6 grid grid-cols-3 gap-3">
                {["super_admin", "admin", "user"].map((role) => (
                  <div key={role} className="rounded-xl bg-muted/50 px-3 py-4">
                    <p className="text-2xl font-semibold">
                      {summary.roles.find((r) => r.role === role)?.count || 0}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {label(role)}
                    </p>
                  </div>
                ))}
              </div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Recently created
              </h3>
              <div className="mt-2 divide-y divide-border">
                {summary.recent.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {u.name || u.email}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {u.email}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-border px-2.5 py-1 text-[11px]">
                      {label(u.role)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
            <div className="space-y-6">
              <section className={card}>
                <h2 className="text-lg font-semibold">Role access</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Enabled modules for each role
                </p>
                <div className="mt-5 space-y-4">
                  {(["admin", "user"] as const).map((role) => {
                    const n = MODULES.filter(
                      (m) => policies[role][m.id],
                    ).length;
                    return (
                      <div key={role}>
                        <div className="mb-2 flex justify-between text-sm">
                          <span>{label(role)}</span>
                          <span className="text-muted-foreground">
                            {n} / {MODULES.length}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-orange-500"
                            style={{ width: `${(100 * n) / MODULES.length}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <Link
                  href="/dashboard/admin/modules"
                  className={button + " mt-5 w-full"}
                >
                  Manage module access
                  <ChevronRight size={15} />
                </Link>
              </section>
              <section className={card}>
                <h2 className="text-lg font-semibold">Publishing queue</h2>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {["draft", "scheduled", "failed"].map((status) => (
                    <div key={status}>
                      <p
                        className={
                          "text-2xl font-semibold " +
                          (status === "failed" &&
                          count(summary.posts, status) > 0
                            ? "text-red-500"
                            : "")
                        }
                      >
                        {count(summary.posts, status)}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {label(status)}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs text-muted-foreground">
                  Counts reflect stored records across this instance.
                </p>
              </section>
            </div>
          </div>
          <section className={card}>
            <div className="flex items-center gap-2">
              <Clock3 size={18} className="text-orange-500" />
              <h2 className="text-lg font-semibold">Recent access changes</h2>
            </div>
            <AuditList items={audit} />
          </section>
          <p className="text-xs text-muted-foreground">
            Updated {new Date(summary.updatedAt).toLocaleString()} ·
            Instance-wide totals
          </p>
        </>
      ) : mode === "modules" && saved ? (
        <>
          <div className="rounded-2xl border border-orange-500/20 bg-orange-500/5 p-5 text-sm leading-relaxed">
            <p className="font-semibold">You remain in control</p>
            <p className="mt-1 text-muted-foreground">
              Switches apply to every account with that role. Enabling a module
              does not override existing role permissions. Turning off LinkedIn
              or Business CRM also blocks their child tools. Changes preserve
              existing data.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Queued CIT work waits while its module is disabled. A task already
              running, or a post already handed to LinkedIn’s own scheduler, may
              still finish.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="relative w-full sm:w-80">
              <Search
                size={16}
                className="absolute left-3 top-3.5 text-muted-foreground"
              />
              <input
                aria-label="Search modules"
                placeholder="Search modules…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-border bg-card py-3 pl-10 pr-3 text-sm"
              />
            </div>
            <p className="text-sm text-muted-foreground">
              {changes.length
                ? `${changes.length} unsaved changes`
                : "All changes saved"}
            </p>
          </div>
          <section className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="grid grid-cols-[minmax(0,1fr)_64px_64px] gap-2 border-b border-border bg-muted/40 px-4 py-4 text-xs font-semibold sm:grid-cols-[minmax(0,1fr)_110px_110px] sm:px-6">
              <span>MODULE</span>
              <span className="text-center">ADMIN</span>
              <span className="text-center">USER</span>
            </div>
            {MODULES.filter((m) =>
              (m.name + " " + m.group)
                .toLowerCase()
                .includes(search.toLowerCase()),
            ).map((m) => (
              <div
                key={m.id}
                className="grid grid-cols-[minmax(0,1fr)_64px_64px] items-center gap-2 border-b border-border px-4 py-5 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_110px_110px] sm:px-6"
              >
                <div className="pr-3">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-orange-500">
                    {m.group}
                  </p>
                  <h3 className="text-sm font-semibold">{m.name}</h3>
                  <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">
                    {m.description}
                  </p>
                  {m.id !== "linkedin" && (m.group === "LinkedIn" || (m.group === "Business" && m.id !== "crm")) && (
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      Requires {m.group === "Business" ? "Business CRM" : "LinkedIn workspace"}
                    </p>
                  )}
                </div>
                {(["admin", "user"] as const).map((role) => {
                  const on = policies[role][m.id];
                  return (
                    <div
                      key={role}
                      className="flex flex-col items-center gap-1.5"
                    >
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={`${m.name} for ${label(role)}`}
                        disabled={saving || (role === "user" && m.id === "user_management")}
                        onClick={() => toggle(role, m.id)}
                        className={
                          "relative h-7 w-12 shrink-0 rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 " +
                          (on ? "bg-orange-500" : "bg-muted-foreground/30")
                        }
                      >
                        <span
                          className={
                            "absolute left-0 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-orange-600 shadow transition-transform " +
                            (on ? "translate-x-6" : "translate-x-1")
                          }
                        >
                          {on ? <Check size={12} /> : <X size={11} />}
                        </span>
                      </button>
                      <span className="text-[10px] text-muted-foreground">
                        {role === "user" && m.id === "user_management" ? "Admin only" : on ? "Enabled" : "Disabled"}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </section>
          <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-xl backdrop-blur">
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {saving
                ? "Saving access settings…"
                : changes.length
                  ? `${changes.length} changes ready to save`
                  : "Module access is up to date"}
            </p>
            <div className="flex gap-2">
              <button
                className={button}
                disabled={!changes.length || saving}
                onClick={() => {
                  setPolicies(structuredClone(saved));
                  setNotice("");
                  setError("");
                }}
              >
                Discard
              </button>
              <button
                className={
                  button +
                  " border-orange-500 bg-orange-500 text-black hover:bg-orange-400"
                }
                disabled={!changes.length || saving}
                onClick={() => void save()}
              >
                {saving ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Check size={16} />
                )}
                Save changes
              </button>
            </div>
          </div>
          <section className={card}>
            <h2 className="text-lg font-semibold">Access change history</h2>
            <AuditList items={audit} />
          </section>
        </>
      ) : null}
    </div>
  );
}
