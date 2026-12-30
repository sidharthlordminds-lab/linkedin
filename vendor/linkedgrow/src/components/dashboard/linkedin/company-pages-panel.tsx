"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Building2, Loader2, RefreshCw, Trash2 } from "lucide-react";

type PageConnection={id:string;accountId:string;url:string;name:string;status:string;error:string};
type Data={accounts:{id:string;label:string}[];pages:PageConnection[];discovery?:PageConnection[]};
export function CompanyPagesPanel(){
  const[data,setData]=useState<Data|null>(null),[accountId,setAccountId]=useState(""),[url,setUrl]=useState("");
  const[busy,setBusy]=useState(false),[error,setError]=useState("");
  const load=useCallback(async()=>{
    try{
      const response=await fetch("/api/linkedin/pages",{cache:"no-store"});
      if(!response.ok)throw new Error("Could not load your company Pages.");
      const body=await response.json() as Data;setData(body);setAccountId(current=>current||body.accounts[0]?.id||"");
    }catch(err){setError(err instanceof Error?err.message:"Could not load company Pages.");}
  },[]);
  useEffect(()=>{void load();},[load]);
  const pending=[...(data?.pages??[]),...(data?.discovery??[])].some(page=>["queued","checking"].includes(page.status));
  useEffect(()=>{if(!pending)return;const interval=setInterval(()=>void load(),4000);return()=>clearInterval(interval);},[load,pending]);
  const connect=async(pageUrl=url,through=accountId,discover=false)=>{
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/linkedin/pages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:pageUrl,accountId:through,discover})});
      const result=await response.json();if(!response.ok)throw new Error(result.error||"Could not connect this Page.");
      setUrl("");await load();
    }catch(err){setError(err instanceof Error?err.message:"Could not connect this Page.");}finally{setBusy(false);}
  };
  const disconnect=async(id:string)=>{
    setBusy(true);setError("");
    try{const response=await fetch("/api/linkedin/pages",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});if(!response.ok)throw new Error("Could not disconnect this Page.");await load();}
    catch(err){setError(err instanceof Error?err.message:"Could not disconnect this Page.");}finally{setBusy(false);}
  };
  return (
    <section
      id="company-pages"
      className="scroll-mt-20 rounded-2xl border border-border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Building2 className="h-5 w-5 shrink-0 text-primary" />
            Company Pages
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Connect a Page managed by your LinkedIn account. CIT checks publishing access before you can select it.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            type="button"
            disabled={busy || !accountId || pending}
            onClick={() => void connect("", accountId, true)}
            className="whitespace-nowrap"
          >
            <RefreshCw className={pending ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            Find my Pages
          </Button>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label="Refresh company Pages"
            onClick={() => void load()}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void connect();
        }}
        className="mt-5 grid gap-3 md:grid-cols-[minmax(190px,1fr)_minmax(0,2fr)_auto] md:items-end"
      >
        <div className="min-w-0">
          <label htmlFor="company-page-account" className="mb-1.5 block text-sm font-medium">
            LinkedIn account
          </label>
          <select
            id="company-page-account"
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
            disabled={busy || !data?.accounts.length}
            className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
          >
            <option value="" disabled>
              Select an account
            </option>
            {data?.accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.label}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label htmlFor="company-page-url" className="mb-1.5 block text-sm font-medium">
            Company Page URL
          </label>
          <Input
            id="company-page-url"
            type="url"
            required
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://www.linkedin.com/company/your-company/"
            disabled={busy}
            className="h-10 w-full min-w-0"
          />
        </div>

        <Button
          type="submit"
          disabled={busy || !accountId || !url.trim()}
          className="h-10 whitespace-nowrap md:px-5"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Building2 className="h-4 w-4" />}
          Connect Page
        </Button>
      </form>

      <p className="mt-2.5 text-xs text-muted-foreground">
        Use an account with super or content admin access. No separate Page password is needed.
      </p>

      {data?.discovery?.map((job) => (
        <p
          key={job.id}
          role="status"
          className="mt-3 rounded-lg border border-border/80 bg-background/50 px-3 py-2 text-sm text-muted-foreground"
        >
          {job.status === "queued"
            ? "Page discovery is waiting for your LinkedIn session…"
            : job.status === "checking"
              ? "Reading your managed Pages…"
              : job.error}
        </p>
      ))}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-500">
          {error}
        </p>
      )}

      <div className="mt-5 space-y-3" aria-live="polite">
        {data?.pages.map((page) => {
          const accountLabel =
            data.accounts.find((account) => account.id === page.accountId)?.label ||
            "Reconnect LinkedIn account";
          const statusStyle =
            page.status === "connected"
              ? "bg-emerald-500/15 text-emerald-400"
              : page.status === "failed"
                ? "bg-red-500/15 text-red-400"
                : "bg-muted text-muted-foreground";
          const statusText =
            page.status === "connected"
              ? "Connected · Ready to publish"
              : page.status === "checking"
                ? "Checking Page publishing access…"
                : page.status === "queued"
                  ? "Waiting for the LinkedIn session…"
                  : "Connection failed";

          return (
            <div
              key={page.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background/40 p-4"
            >
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold">{page.name || page.url}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{accountLabel}</p>
                <span
                  className={`mt-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusStyle}`}
                >
                  {statusText}
                </span>
                {page.error && <p className="mt-2 text-xs text-red-500">{page.error}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {page.status === "failed" && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void connect(page.url, page.accountId)}
                  >
                    Try again
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Disconnect ${page.name || "company Page"}`}
                  disabled={busy}
                  onClick={() => void disconnect(page.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          );
        })}

        {data && !data.pages.length && (
          <div className="rounded-xl border border-dashed border-border bg-background/30 px-4 py-4 text-sm text-muted-foreground">
            No company Pages connected yet. Click <span className="font-medium text-foreground">Find my Pages</span> to load Pages managed by your account, or paste a Page URL above. Your personal profile remains available for publishing.
          </div>
        )}
      </div>
    </section>
  );
}
