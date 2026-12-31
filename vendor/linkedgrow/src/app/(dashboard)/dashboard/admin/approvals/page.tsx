"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, Clock3, Loader2, Users, X } from "lucide-react";

type Applicant = {
  id: string;
  name: string | null;
  email: string;
  created_at: number | null;
  approval_status: "pending" | "rejected";
};

export default function ApprovalsPage() {
  const [users, setUsers] = useState<Applicant[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/approvals", { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load sign-up requests.");
      setUsers((await response.json()).users);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function decide(user: Applicant, status: "approved" | "rejected") {
    setBusy(user.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/approvals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id, status }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      await load();
      window.dispatchEvent(new Event("cit:approvals-updated"));
      setNotice(`${user.name || user.email} ${status}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update request.");
    } finally {
      setBusy("");
    }
  }

  const pending = users.filter((user) => user.approval_status === "pending");
  const rejected = users.filter((user) => user.approval_status === "rejected");
  return (
    <div className="mx-auto w-full max-w-6xl space-y-7 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <Link href="/dashboard/admin" className="text-sm text-muted-foreground hover:text-foreground">← Administration</Link>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Sign-up approvals</h1>
          <p className="mt-2 text-sm text-muted-foreground">Review new users before they access CIT.</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm">
          <Clock3 size={16} className="text-orange-500" />
          <span className="font-semibold">{pending.length}</span> waiting
        </div>
      </header>
      {error && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-500">{notice}</div>}
      <section aria-label="Pending requests" className="space-y-3">
        {loading ? <div role="status" className="flex items-center gap-2 rounded-2xl border border-border bg-card p-8 text-muted-foreground"><Loader2 size={18} className="animate-spin" /> Loading requests…</div>
          : pending.length === 0 ? <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center"><Users size={24} className="text-orange-500" /><h2 className="mt-4 text-lg font-semibold">No pending requests</h2><p className="mt-1 text-sm text-muted-foreground">New sign-ups will appear here for review.</p></div>
          : pending.map((user) => <article key={user.id} className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="min-w-0"><h2 className="truncate font-semibold">{user.name || user.email}</h2><p className="break-all text-sm text-muted-foreground">{user.email}</p>{user.created_at && <p className="mt-2 text-xs text-muted-foreground">Signed up {new Date(Number(user.created_at)).toLocaleString()}</p>}</div>
            <div className="flex shrink-0 gap-2"><button disabled={!!busy} onClick={() => decide(user, "approved")} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Check size={16} />{busy === user.id ? "Saving…" : "Approve"}</button><button disabled={!!busy} onClick={() => decide(user, "rejected")} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium disabled:opacity-50"><X size={16} />Reject</button></div>
          </article>)}
      </section>
      {rejected.length > 0 && <section className="space-y-3"><h2 className="text-lg font-semibold">Rejected requests</h2>{rejected.map((user) => <div key={user.id} className="rounded-xl border border-border bg-card px-5 py-4 text-sm"><span className="font-medium">{user.name || user.email}</span><span className="ml-2 text-muted-foreground">{user.email}</span></div>)}</section>}
    </div>
  );
}
