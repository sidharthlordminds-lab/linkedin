"use client";

import {useSession} from "next-auth/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PenLine, Sparkles, RefreshCw, Layers3, Lightbulb, ArrowUpRight, Newspaper, FileText } from "lucide-react";
import { cn } from "@/lib/utils";

const loading = () => <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground" role="status">Opening your writing tools…</div>;
const ManualEditor = dynamic(() => import("@/app/(dashboard)/dashboard/editor/page"), { loading });
const AIGenerator = dynamic(() => import("@/app/(dashboard)/dashboard/generator/page"), { loading });
const Repurpose = dynamic(() => import("@/app/(dashboard)/dashboard/repurpose/page"), { loading });
const ArticleEditor = dynamic(() => import("./long-form-editor"), { loading });
const modes = [
  { id: "manual", label: "Write manually", icon: PenLine, hint: "Start with your own words. AI edits and image tools are available when you need them." },
  { id: "ai", label: "Draft with AI", icon: Sparkles, hint: "Choose a topic, pick an idea, then refine your draft and add media in one card." },
  { id: "repurpose", label: "Repurpose", icon: RefreshCw, hint: "Turn an existing article, link or piece of content into a LinkedIn post." },
  { id: "article", label: "Article", icon: FileText, hint: "Write and publish a long-form LinkedIn article to your profile or company Page." },
  { id: "newsletter", label: "Newsletter", icon: Newspaper, hint: "Write an issue for an existing LinkedIn newsletter. Publishing can notify subscribers." },
] as const;
type Mode = typeof modes[number]["id"];

export function LinkedInStudio() {
  const {data:session}=useSession();
  const aiEnabled=session?.user?.modules?.ai!==false;
  const params = useSearchParams();
  const requested = params.get("mode");
  const mode: Mode = requested === "ai" || requested === "repurpose" || requested === "article" || requested === "newsletter" ? requested : "manual";
  const [visited, setVisited] = useState<Mode[]>([mode]);
  useEffect(() => { setVisited(current => current.includes(mode) ? current : [...current, mode]); }, [mode]);

  if(!aiEnabled && (mode==="ai"||mode==="repurpose"))return <div className="p-8 text-sm text-muted-foreground">AI tools have been disabled by your Super Admin. <Link className="text-primary underline" href="/dashboard/studio?mode=manual">Write manually</Link></div>;
  return <div className="cit-studio mx-auto w-full max-w-6xl space-y-4 p-4 pb-24 sm:p-6 lg:p-7 lg:pb-10">
    <style>{`.cit-studio [data-tool-heading]{display:none}.cit-studio .cit-tool-page{padding:0!important;max-width:none!important}.cit-studio [hidden]{display:none!important}`}</style>
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="mb-1 text-[11px] font-semibold uppercase tracking-[.16em] text-primary">Create</p><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">One studio. Every way to write.</h1><p className="mt-2 text-sm text-muted-foreground">Choose how to start. Switch tools here while keeping your work in this studio.</p></div><Link href="/dashboard/posts" className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs hover:bg-accent"><FileText className="h-4 w-4" />My posts</Link></header>
    <nav aria-label="Writing tools" className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2">
      {modes.filter(item=>aiEnabled||!["ai","repurpose"].includes(item.id)).map(item => <Link key={item.id} href={`/dashboard/studio?mode=${item.id}`} scroll={false} aria-current={mode === item.id ? "page" : undefined} className={cn("flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors sm:flex-none", mode === item.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground")}><item.icon className="h-4 w-4 shrink-0" />{item.label}</Link>)}
      {session?.user?.modules?.carousel!==false&&<Link href="/dashboard/carousel" className="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-accent sm:ml-auto sm:flex-none"><Layers3 className="h-4 w-4" />Carousel builder<ArrowUpRight className="h-3.5 w-3.5" /></Link>}
    </nav>
    <div className="flex flex-wrap items-center justify-between gap-2 px-1"><p className="max-w-2xl text-xs text-muted-foreground">{modes.find(item => item.id === mode)?.hint}</p><Link href="/dashboard/ideas" className="flex items-center gap-1.5 text-xs text-primary"><Lightbulb className="h-3.5 w-3.5" />Need an idea?</Link></div>
    {modes.filter(item => visited.includes(item.id) || item.id === mode).map(item => <section key={item.id} hidden={mode !== item.id} aria-label={item.label}>{item.id === "manual" ? <ManualEditor /> : item.id === "ai" ? <AIGenerator /> : item.id === "repurpose" ? <Repurpose /> : <ArticleEditor newsletter={item.id === "newsletter"} editId={requested === item.id ? params.get("edit") : null} />}</section>)}
  </div>;
}
