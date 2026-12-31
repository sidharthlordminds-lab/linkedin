"use client";
import {useSession} from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

type Job = {id:string;kind?:"posts"|"account";step?:string;status:string;checked:number;refreshed:number;deleted:number;unreadable:number;message:string};
export function LinkedInSyncButton() {
  const {data:session}=useSession();
  const [jobs,setJobs] = useState<Job[]>([]);
  const [sending,setSending] = useState(false);
  const [error,setError] = useState("");
  const [open,setOpen] = useState(false);
  const watched = useRef(false);
  const active = jobs.some(j=>j.status==='queued'||j.status==='running');
  const running = jobs.some(j=>j.status==='running');
  const current = jobs.find(j=>j.status==='running') || jobs.find(j=>j.status==='queued') || jobs[0];
  const sum = (key:'checked'|'refreshed'|'deleted'|'unreadable') => jobs.reduce((total,j)=>total+Number(j[key]||0),0);
  useEffect(()=>{
    let stopped=false;
    let timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{
      try {
        const res=await fetch('/api/linkedin/sync',{cache:'no-store'});
        if (!res.ok) throw new Error('Could not check sync status.');
        const data=await res.json();
        if (stopped) return;
        const pending=data.jobs.some((j:Job)=>j.status==='queued'||j.status==='running');
        setJobs(data.jobs);
        if (pending) watched.current=true;
        if (!pending && watched.current) {
          watched.current=false;
          window.dispatchEvent(new Event('linkedin-sync-complete'));
        }
      } catch { /* Keep the last known state, and retry while the component is mounted. */ }
      if (!stopped) timer=setTimeout(poll,active?3000:15000);
    };
    void poll();
    return ()=>{stopped=true;clearTimeout(timer);};
  },[active]);
  async function sync(kind: "posts" | "account" = "posts") {
    setOpen(true);setError('');
    if (active||sending) return;
    setSending(true);
    try {
      const res=await fetch('/api/linkedin/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind})});
      const data=await res.json();
      if(!res.ok) throw new Error(data.error||'Could not start the sync.');
      setJobs(data.jobs);watched.current=true;
    } catch(err) {setError(err instanceof Error?err.message:'Could not start the sync.');}
    finally{setSending(false);}
  }
  if(session?.user?.modules?.linkedin===false || session?.user?.modules?.analytics===false)return null;
  return <div className="relative mx-2 flex items-center gap-2">
    {active && current?.step && <span className="hidden max-w-[260px] truncate text-xs text-muted-foreground xl:block" role="status" title={current.step}>{current.step}</span>}
    <Button variant="outline" size="sm" onClick={active?()=>setOpen(!open):()=>sync("posts")} disabled={sending} aria-expanded={open}>
      <RefreshCw className={`mr-2 h-4 w-4 ${active||sending?'animate-spin':''}`} />
      {sending?'Starting…':running?(current?.kind==='account'?'Syncing account…':'Checking posts…'):active?'Sync queued':'Sync Now'}
    </Button>
    <button type="button" onClick={()=>setOpen(!open)} aria-label="Sync options" aria-expanded={open} className="rounded-lg border border-border px-2 py-1 text-sm">▾</button>
    {open&&<div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-border bg-card p-4 text-sm shadow-lg" role="status" aria-live="polite">
      <div className="mb-2 flex items-center justify-between gap-2"><strong>LinkedIn sync</strong><button onClick={()=>setOpen(false)} aria-label="Close sync status">×</button></div>
      {error?<p className="text-red-600">{error}</p>:<>
        <p>{sending?'Requesting sync…':running?(current?.step || (current?.kind==='account'?'Refreshing account analytics…':'Checking posts and deleted status…')):active?'Waiting for the worker or the current LinkedIn session to finish…':jobs.some(j=>j.status==='failed')?'Sync needs attention.':jobs.length?'Sync finished.':'Sync Now checks post analytics and deleted status first.'}</p>
        {jobs.length>0&&current?.kind!=='account'&&<p className="mt-2 text-muted-foreground">{sum('checked')} checked · {sum('refreshed')} updated · {sum('deleted')} deleted{sum('unreadable')?` · ${sum('unreadable')} unavailable`:''}</p>}
        {jobs.filter(j=>j.message).map(j=><p className="mt-2 text-muted-foreground" key={j.id}>{j.message}</p>)}
      </>}
      <div className="mt-3 border-t border-border pt-3">
        <Button variant="outline" size="sm" disabled={active||sending} onClick={()=>sync("account")}>Sync account analytics</Button>
        <p className="mt-2 text-xs text-muted-foreground">Refresh followers, account impressions and audience separately. This can take a few minutes.</p>
      </div>
    </div>}
  </div>;
}
