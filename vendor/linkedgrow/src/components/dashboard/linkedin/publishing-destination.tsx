"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";

export type PublishingDestination = { linkedinAccountId?: string | null; linkedinPageId?: string | null };
type DestinationData = {
  accounts: { id: string; label: string }[];
  pages: { id: string; accountId: string; name: string; status: string }[];
};

export function PublishingDestinationPicker({ value, onChange, disabled=false }: {
  value: PublishingDestination;
  onChange: (destination: PublishingDestination) => void;
  disabled?: boolean;
}) {
  const id=useId();
  const [data,setData]=useState<DestinationData|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/linkedin/pages",{cache:"no-store",signal:controller.signal}).then(async response=>{
      if(!response.ok)throw new Error("Could not load publishing destinations. Refresh this page to try again.");
      const body=await response.json();
      setData(body);
    }).catch(err=>{if(!controller.signal.aborted)setError(err.message);});
    return()=>controller.abort();
  },[]);
  useEffect(()=>{
    if(data?.accounts.length && !value.linkedinAccountId && !value.linkedinPageId) {
      onChange({linkedinAccountId:data.accounts[0].id,linkedinPageId:null});
    }
  },[data,value.linkedinAccountId,value.linkedinPageId,onChange]);
  const options=data ? [
    ...data.accounts.map(account=>({key:"profile:"+account.id,label:account.label+" · Personal profile",accountId:account.id,pageId:null as string|null})),
    ...data.pages.filter(page=>page.status==="connected" && data.accounts.some(account=>account.id===page.accountId)).map(page=>({key:"page:"+page.id,label:page.name+" · Company Page",accountId:page.accountId,pageId:page.id})),
  ]:[];
  const selected=value.linkedinPageId ? "page:"+value.linkedinPageId : value.linkedinAccountId ? "profile:"+value.linkedinAccountId : "";
  return <div className="space-y-2">
    <label htmlFor={id} className="block text-sm font-medium">Publish as</label>
    <select id={id} value={selected} disabled={disabled || !data || !options.length}
      onChange={event=>{const option=options.find(item=>item.key===event.target.value);if(option)onChange({linkedinAccountId:option.accountId,linkedinPageId:option.pageId});}}
      className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm text-foreground disabled:opacity-60">
      {!options.some(option=>option.key===selected) && <option value={selected}>{selected ? "Saved destination unavailable — reconnect it" : data ? "Connect your LinkedIn account" : "Loading destinations…"}</option>}
      {options.map(option=><option key={option.key} value={option.key}>{option.label}</option>)}
    </select>
    {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
    {value.linkedinPageId && <p className="text-xs text-muted-foreground">Posts publish as this Page. Automatic first comments and likes are currently available for profile posts only.</p>}
    <Link href="/dashboard/settings/linkedin-accounts#company-pages" className="inline-block text-xs font-medium text-primary underline underline-offset-4">Connect or manage company Pages</Link>
  </div>;
}
