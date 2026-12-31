"use client";

import {missingModule,allModules} from "../../../shared/module-policy";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { ArrowUpRight, ArrowRight, TrendingUp, PenLine, Sparkles, Layers3, CalendarDays, FileText, BarChart3, Users, MessagesSquare, Settings2, RefreshCw, Link2, Lightbulb, Wand2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TrendPost } from "@/lib/linkedin-trends";

type SavedPost = { id: string; content: string; status: string; scheduledAt?: string | null };
type Settings = { hasApiKey: boolean; linkedinConnected: boolean; aiProvider: string | null };
type Feed = { accounts: { id: string; label: string }[]; job?: { status: string; step: string; result?: { posts: TrendPost[]; fetchedAt: string } | null } | null };
type PostData = { posts: SavedPost[]; counts?: Record<string, number> };

const toolGroups: { title: string; description: string; items: { title: string; hint: string; href: string; icon: LucideIcon }[] }[] = [
  { title: "Discover", description: "Find a subject worth sharing.", items: [
    { title: "My LinkedIn feed", hint: "Trending posts and topics", href: "/dashboard/trending", icon: TrendingUp },
    { title: "Ideas", hint: "Explore and save angles", href: "/dashboard/ideas", icon: Lightbulb },
    { title: "Hooks", hint: "Find your opening line", href: "/dashboard/hooks", icon: Wand2 },
  ] },
  { title: "Publish", description: "Review your work and plan ahead.", items: [
    { title: "My posts", hint: "Drafts, scheduled and published", href: "/dashboard/posts", icon: FileText },
    { title: "Calendar", hint: "See the publishing schedule", href: "/dashboard/calendar", icon: CalendarDays },
    { title: "Analytics", hint: "Review synced performance", href: "/dashboard/analytics", icon: BarChart3 },
  ] },
  { title: "Grow", description: "Manage people and conversations.", items: [
    { title: "Lead agents", hint: "Find and review prospects", href: "/dashboard/agents", icon: Users },
    { title: "Replies", hint: "Continue conversations", href: "/dashboard/replies", icon: MessagesSquare },
    { title: "Network activity", hint: "Review LinkedIn notifications", href: "/dashboard/network-notifications", icon: Link2 },
  ] },
];

async function read<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Could not load workspace data.");
  return response.json();
}

export function LinkedInWorkspace() {
  const { data: session } = useSession();
  const access=session?.user?.modules??allModules();
  const allowed=(href:string)=>!missingModule(access,href.split("?")[0])&&(!href.includes("mode=ai")&&!href.includes("mode=repurpose")||access.ai);
  const member = session?.user?.isTeamMember === true;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [posts, setPosts] = useState<PostData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    const values = await Promise.allSettled([
      read<Settings>("/api/user/settings", signal),
      access.content?read<PostData>("/api/posts?limit=12", signal):Promise.resolve({posts:[]} as PostData),
      access.trending?read<Feed>("/api/linkedin/feed", signal):Promise.resolve({accounts:[]} as Feed),
    ]);
    if (signal?.aborted) return;
    if (values[0].status === "fulfilled") setSettings(values[0].value);
    if (values[1].status === "fulfilled") setPosts(values[1].value);
    if (values[2].status === "fulfilled") setFeed(values[2].value);
    setError(values.some(value => value.status === "rejected"));
    setLoading(false);
  }, [access.content,access.trending]);

  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  const connected = settings?.linkedinConnected || Boolean(feed?.accounts.length);
  const captured = feed?.job?.result?.posts.slice(0, 2) || [];
  const drafts = posts?.posts.filter(post => post.status === "draft").slice(0, 2) || [];

  return (
    <div className="cit-linkedin-workspace mx-auto w-full max-w-7xl space-y-5 p-4 pb-24 sm:p-6 lg:p-7 lg:pb-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="mb-2 text-[11px] font-semibold uppercase tracking-[.18em] text-primary">LinkedIn workspace</p><h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Find your next idea.<br className="hidden sm:block" /> Make it yours.</h1><p className="mt-3 max-w-xl text-sm text-muted-foreground">Discover, create, publish and grow. Your manual and AI tools, together.</p></div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />Refresh workspace</Button>
          {!member && <Button variant="outline" size="sm" asChild><Link href="/dashboard/settings/linkedin-accounts"><Settings2 className="h-4 w-4" />Connections</Link></Button>}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-border bg-card px-4 py-3 text-xs" aria-live="polite">
        <span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${loading && !settings ? "bg-muted-foreground" : connected ? "bg-emerald-500" : "bg-amber-500"}`} />{loading && !settings ? "Checking LinkedIn…" : connected ? "LinkedIn connected" : !settings && !feed ? "LinkedIn status unavailable" : "LinkedIn connection needed"}</span>
        <span className="flex items-center gap-2"><Sparkles className="h-3.5 w-3.5 text-primary" />{settings ? settings.hasApiKey ? `AI ready${settings.aiProvider ? " · " + settings.aiProvider : ""}` : "Manual tools ready · AI setup needed" : loading ? "Checking AI setup…" : "AI setup unavailable"}</span>
        {!member && <Link href="/dashboard/settings/ai-api" className="text-muted-foreground underline underline-offset-4 sm:ml-auto">AI settings</Link>}
      </div>
      {error && <p role="alert" className="rounded-xl border border-amber-500/30 px-4 py-3 text-sm text-muted-foreground">Some workspace data could not be refreshed. Try Refresh workspace. Your tools are still available below.</p>}

      <section className="grid items-stretch gap-4 lg:grid-cols-[1.15fr_1fr]" aria-label="Start creating">
        <div className="cit-create-feature flex min-w-0 flex-col rounded-2xl border border-primary/30 bg-primary/10 p-5 sm:p-6">
          <div className="flex items-center justify-between"><span className="text-[11px] font-semibold uppercase tracking-[.15em] text-primary">Create studio</span><Sparkles className="h-5 w-5 text-primary" /></div>
          <h2 className="mt-5 text-2xl font-semibold tracking-tight">Your voice. Your way.</h2>
          <p className="mb-5 mt-2 max-w-md text-sm text-muted-foreground">Write from scratch, ask AI for a draft, or turn existing content into a post. Add media and refine it before publishing.</p>
          <div className="mt-auto grid gap-2 sm:grid-cols-2">
            <Link className="cit-workspace-choice rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary focus-visible:outline-primary" hidden={!access.content} href="/dashboard/studio?mode=manual"><PenLine className="mb-3 h-5 w-5 text-primary" /><span className="flex items-center justify-between text-sm font-semibold">Write manually<ArrowUpRight className="h-4 w-4" /></span><span className="mt-1 block text-xs text-muted-foreground">Start with a blank post</span></Link>
            <Link className="cit-workspace-choice rounded-xl border border-primary bg-primary p-4 text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-primary" hidden={!access.ai||!access.content} href="/dashboard/studio?mode=ai"><Sparkles className="mb-3 h-5 w-5" /><span className="flex items-center justify-between text-sm font-semibold">Create with AI<ArrowUpRight className="h-4 w-4" /></span><span className="mt-1 block text-xs opacity-80">Topic, ideas and a draft</span></Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs"><Link hidden={!access.ai||!access.content} href="/dashboard/studio?mode=repurpose" className="flex items-center gap-1.5 hover:underline"><RefreshCw className="h-3.5 w-3.5" />Repurpose content</Link><Link hidden={!access.carousel} href="/dashboard/carousel" className="flex items-center gap-1.5 hover:underline"><Layers3 className="h-3.5 w-3.5" />Build a carousel</Link></div>
        </div>

        <div className="min-w-0 rounded-2xl border border-border bg-card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-base font-semibold"><TrendingUp className="h-4 w-4 text-primary" />From your feed</h2><Link href="/dashboard/trending" className="flex items-center gap-1 text-xs text-primary">Trending<ArrowUpRight className="h-3.5 w-3.5" /></Link></div>
          {loading && !feed ? <div className="h-40 animate-pulse rounded-xl bg-muted" aria-label="Loading feed preview" /> : captured.length ? <div className="space-y-2">{captured.map(post => <Link key={post.id} href="/dashboard/trending" className="block rounded-xl border border-border p-3 transition-colors hover:bg-accent"><p className="truncate text-[11px] text-muted-foreground">{post.author || "LinkedIn member"}</p><p className="mt-1 line-clamp-2 text-sm font-medium">{post.title}</p><p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{post.excerpt}</p></Link>)}<p className="pt-1 text-[11px] text-muted-foreground">Saved feed sample, ranked by captured engagement. Open Trending to refresh.</p></div> : <div className="rounded-xl border border-dashed border-border p-5"><TrendingUp className="mb-3 h-6 w-6 text-muted-foreground" /><p className="text-sm font-medium">Start with what people are talking about.</p><p className="mb-4 mt-2 text-xs text-muted-foreground">{feed?.job && ["queued", "running"].includes(feed.job.status) ? feed.job.step : "Read your connected feed, explore topics, then write in your own voice."}</p><Button variant="outline" size="sm" asChild><Link href="/dashboard/trending">Explore Trending<ArrowRight className="h-4 w-4" /></Link></Button></div>}
        </div>
      </section>

      <section className="grid grid-cols-3 gap-2 sm:gap-4" aria-label="Publishing summary">
        {[{ key: "draft", label: "Drafts", href: "/dashboard/posts?status=draft" }, { key: "scheduled", label: "Scheduled", href: "/dashboard/calendar" }, { key: "published", label: "Published", href: "/dashboard/posts?status=published" }].map(stat => <Link key={stat.key} href={stat.href} className="rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/50 sm:p-4"><span className="text-xs text-muted-foreground">{stat.label}</span><span className="mt-2 block text-2xl font-semibold tabular-nums">{posts?.counts ? posts.counts[stat.key] ?? 0 : "—"}</span></Link>)}
      </section>

      <section className="grid gap-4 md:grid-cols-3" aria-label="All LinkedIn tools">
        {toolGroups.filter(group=>group.items.some(item=>allowed(item.href))).map(group => <div key={group.title} className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5"><h2 className="text-base font-semibold">{group.title}</h2><p className="mb-4 mt-1 text-xs text-muted-foreground">{group.description}</p><div className="space-y-1">{group.items.filter(item=>allowed(item.href)).map(item => <Link key={item.href} href={item.href} className="group flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-accent"><item.icon className="h-4 w-4 shrink-0 text-primary" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{item.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{item.hint}</p></div><ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary" /></Link>)}</div></div>)}
      </section>

      {drafts.length > 0 && <section className="rounded-2xl border border-border bg-card p-4 sm:p-5" aria-label="Recent drafts"><div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold">Pick up where you left off</h2><Link href="/dashboard/posts" className="text-xs text-primary">All posts</Link></div><div className="grid gap-2 sm:grid-cols-2">{drafts.map(post => <Link key={post.id} href={`/dashboard/studio?mode=manual&edit=${encodeURIComponent(post.id)}`} className="rounded-xl border border-border p-3 hover:bg-accent"><span className="text-[11px] text-muted-foreground">Draft</span><p className="mt-1 line-clamp-2 text-sm">{post.content || "Untitled draft"}</p><span className="mt-2 inline-flex items-center gap-1 text-xs text-primary">Continue editing<ArrowRight className="h-3 w-3" /></span></Link>)}</div></section>}
    </div>
  );
}
