"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Applicant={id:string;name:string|null;email:string;created_at:number|null;approval_status:string};
export default function ApprovalsPage(){
  const [users,setUsers]=useState<Applicant[]>([]);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const load=useCallback(async()=>{
    const response=await fetch("/api/admin/approvals",{cache:"no-store"});
    if(!response.ok){setError("Could not load sign-up requests.");return;}
    setUsers((await response.json()).users);
  },[]);
  useEffect(()=>{void load();},[load]);
  async function decide(id:string,status:"approved"|"rejected"){
    setBusy(id);setError("");
    try {
      const response=await fetch("/api/admin/approvals",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,status})});
      if(!response.ok) throw Error((await response.json()).error);
      await load();
    }catch(e){setError(e instanceof Error?e.message:"Could not update request.");}
    finally{setBusy("");}
  }
  return <main className="mx-auto max-w-4xl space-y-6 p-6 lg:p-10">
    <Link href="/dashboard/admin" className="text-sm text-orange-500">← Administration</Link>
    <div><h1 className="text-3xl font-bold">Sign-up approvals</h1><p className="mt-2 text-muted-foreground">Review new users before they access CIT.</p></div>
    {error&&<p role="alert" className="text-red-500">{error}</p>}
    <div className="space-y-3">{users.filter(u=>u.approval_status==="pending").length===0&&<p className="rounded-xl border border-border p-6">No requests waiting for approval.</p>}
      {users.filter(u=>u.approval_status==="pending").map(u=><article key={u.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5"><div><h2 className="font-semibold">{u.name||u.email}</h2><p className="text-sm text-muted-foreground">{u.email}</p></div><div className="flex gap-2"><button disabled={!!busy} onClick={()=>decide(u.id,"approved")} className="rounded-lg bg-orange-500 px-4 py-2 text-white disabled:opacity-50">{busy===u.id?"Saving…":"Approve"}</button><button disabled={!!busy} onClick={()=>decide(u.id,"rejected")} className="rounded-lg border border-border px-4 py-2 disabled:opacity-50">Reject</button></div></article>)}</div>
    {users.some(u=>u.approval_status==="rejected")&&<section><h2 className="mb-3 text-lg font-semibold">Rejected</h2>{users.filter(u=>u.approval_status==="rejected").map(u=><p key={u.id} className="rounded-xl border border-border p-4">{u.name||u.email} · {u.email}</p>)}</section>}
  </main>;
}
