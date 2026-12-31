"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";

type Account = { id:string; name:string|null; email:string; role:string };

export function ViewAsSwitcher() {
  const {data:session} = useSession();
  const viewing = Boolean(session?.user?.viewAsActorId);
  const allowed = session?.user?.role === "super_admin" || viewing;
  const [open,setOpen] = useState(false);
  const [accounts,setAccounts] = useState<Account[]>([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  useEffect(() => {
    if (!open || !allowed) return;
    void fetch("/api/admin/view-as",{cache:"no-store"}).then(async response => {
      if (!response.ok) throw Error("Could not load accounts.");
      setAccounts((await response.json()).accounts);
    }).catch(cause => setError(cause instanceof Error ? cause.message : "Could not load accounts."));
  },[open,allowed]);

  async function switchTo(id:string|null) {
    setBusy(true);setError("");
    try {
      const response = await fetch("/api/admin/view-as",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
      if (!response.ok) throw Error((await response.json()).error);
      window.location.assign(id ? "/dashboard/workspace" : "/dashboard/admin");
    } catch(cause) {setError(cause instanceof Error ? cause.message : "Could not switch account.");setBusy(false);}
  }

  if (!allowed) return null;
  return <div data-permission-nav="true" className="relative">
    <button type="button" onClick={()=>setOpen(value=>!value)} aria-expanded={open} className="rounded-xl border border-border px-3 py-2 text-xs font-semibold hover:bg-accent">
      {viewing ? `Viewing ${session?.user?.name || session?.user?.email} · Return or switch` : "View as account"}
    </button>
    {open && <div className="absolute right-0 top-full z-50 mt-2 max-h-96 w-[min(90vw,320px)] overflow-y-auto rounded-xl border border-border bg-card p-3 shadow-xl">
      {viewing && <button disabled={busy} onClick={()=>switchTo(null)} className="mb-2 w-full rounded-lg bg-orange-500 px-3 py-2 text-left text-sm font-semibold text-white disabled:opacity-50">Return to Super Admin</button>}
      <p className="px-2 pb-2 text-xs text-muted-foreground">Select an account to inspect its workspace. Changes are blocked while viewing.</p>
      {error && <p role="alert" className="px-2 pb-2 text-xs text-red-500">{error}</p>}
      {accounts.map(account=><button key={account.id} disabled={busy} onClick={()=>switchTo(account.id)} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-accent disabled:opacity-50"><span className="block font-medium">{account.name || account.email}</span><span className="block truncate text-xs text-muted-foreground">{account.role} · {account.email}</span></button>)}
    </div>}
  </div>;
}
