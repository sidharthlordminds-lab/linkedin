"use client";
import {useEffect,useState} from "react";
import {Button} from "@/components/ui/button";
import type {PublishingDestination} from "./publishing-destination";

export function NewsletterPicker({destination,value,onChange,disabled,onReady}:{destination:PublishingDestination;value:string;onChange:(value:string)=>void;disabled:boolean;onReady:(ready:boolean)=>void}){
  const [refresh,setRefresh]=useState(0);
  const [result,setResult]=useState<{key:string;status:string;newsletters:{name:string}[];error?:string}|null>(null);
  const key=(destination.linkedinAccountId||"")+":"+(destination.linkedinPageId||"");
  useEffect(()=>{
    onReady(false);
    if(!destination.linkedinAccountId)return;
    const abort=new AbortController();let timer:ReturnType<typeof setTimeout>;
    const url="/api/linkedin/newsletters?"+new URLSearchParams({accountId:destination.linkedinAccountId,pageId:destination.linkedinPageId||""});
    async function load(first:boolean){
      try{
        const response=await fetch(url,{method:first&&refresh?"POST":"GET",signal:abort.signal,cache:"no-store"});
        const data=await response.json();
        if(!response.ok)throw Error(data.error||"Could not load newsletters.");
        if(abort.signal.aborted)return;
        setResult({...data,key});

        if(data.status==="queued"||data.status==="checking")timer=setTimeout(()=>void load(false),3000);
      }catch(error){if(!abort.signal.aborted)setResult({key,status:"failed",newsletters:[],error:error instanceof Error?error.message:"Could not load newsletters."});}
    }
    void load(true);
    return()=>{abort.abort();clearTimeout(timer);};
  },[key,refresh,onReady,destination.linkedinAccountId,destination.linkedinPageId]);
  const current=result?.key===key?result:null;
  useEffect(()=>onReady(current?.status==="completed"&&current.newsletters.some(item=>item.name===value)),[current,value,onReady]);
  const waiting=!current||["queued","checking"].includes(current.status);
  return <div className="space-y-2">
    <label htmlFor="newsletter-picker" className="block text-sm font-medium">Newsletter</label>
    <div className="flex gap-2">
      <select id="newsletter-picker" value={value} disabled={disabled||waiting||current?.status!=="completed"}
        onChange={event=>onChange(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm">
        <option value="">{waiting?"Loading newsletters…":"Choose a newsletter"}</option>
        {value&&!current?.newsletters.some(item=>item.name===value)&&<option value={value}>{value} · refresh to verify</option>}
        {current?.newsletters.map(item=><option key={item.name} value={item.name}>{item.name}</option>)}
      </select>
      <Button type="button" variant="outline" disabled={disabled||waiting||!destination.linkedinAccountId} onClick={()=>{setResult(null);setRefresh(n=>n+1);}}>Refresh</Button>
    </div>
    <p role="status" className="text-xs text-muted-foreground">
      {!destination.linkedinAccountId?"Choose a connected author first.":waiting?"Checking LinkedIn. This may wait for other activity on your account.":current?.status==="failed"?current.error:current?.newsletters.length?"Choose the newsletter for this issue. Publishing may notify subscribers.":"No newsletters were found for this author."}
    </p>
    <a href="https://www.linkedin.com/article/new/" target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline">Create or manage newsletters on LinkedIn</a>
  </div>;
}
