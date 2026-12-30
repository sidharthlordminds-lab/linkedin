"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Search, TrendingUp, ExternalLink, Sparkles, PenLine, Loader2, ArrowRight } from "lucide-react";
import { PageShell, PageHeader } from "@/components/dashboard/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TrendResults, TrendPost } from "@/lib/linkedin-trends";

type Idea={hook:string;type?:string};
type FeedAccount={id:string;label:string};
type FeedJob={id:string;status:string;step:string;scanned:number;error:string;subject:string;days:number;result:TrendResults|null};
const subjects=['AI and software engineering','Digital marketing','Startup growth','Leadership'];
export default function TrendingPage() {
  const {data:session}=useSession();
  const [filtersOpen,setFiltersOpen]=useState(false);const [preview,setPreview]=useState<TrendPost|null>(null);const [page,setPage]=useState(0);const [pageSize,setPageSize]=useState(4);
  useEffect(()=>{const media=matchMedia('(min-width:1024px)');const update=()=>{setPageSize(media.matches?4:2);setPage(0);};update();media.addEventListener('change',update);return()=>media.removeEventListener('change',update);},[]);
  useEffect(()=>{const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){setFiltersOpen(false);setPreview(null);setIdeaTopic('');}};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[]);
  const [source,setSource]=useState<'feed'|'public'>('feed');
  const [accounts,setAccounts]=useState<FeedAccount[]>([]);const [accountId,setAccountId]=useState('');const [feedJob,setFeedJob]=useState<FeedJob|null>(null);const appliedFeed=useRef('');const autoRequested=useRef(new Set<string>());
  const [subject,setSubject]=useState('');const [days,setDays]=useState(30);const [region,setRegion]=useState('');
  const [searchKey,setSearchKey]=useState('');const [keyConfigured,setKeyConfigured]=useState(false);const [canEditKey,setCanEditKey]=useState(false);const [savingKey,setSavingKey]=useState(false);const [keyMessage,setKeyMessage]=useState('');
  useEffect(()=>{if(source!=='public')return;fetch('/api/linkedin/trending/settings',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{if(data){setKeyConfigured(data.configured);setCanEditKey(data.canEdit);}}).catch(()=>{});},[source]);
  async function saveKey(){
    setSavingKey(true);setKeyMessage('');
    try{const res=await fetch('/api/linkedin/trending/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey:searchKey})});const data=await res.json();if(!res.ok)throw new Error(data.error||'Could not save key.');setSearchKey('');setKeyConfigured(true);setKeyMessage('Search key saved. You can find posts now.');}catch(err){setKeyMessage(err instanceof Error?err.message:'Could not save key.');}finally{setSavingKey(false);}
  }
  const [results,setResults]=useState<TrendResults|null>(null);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const [selected,setSelected]=useState<string|null>(null);const [ideaTopic,setIdeaTopic]=useState('');const [ideas,setIdeas]=useState<Idea[]>([]);const [generating,setGenerating]=useState(false);const [ideaError,setIdeaError]=useState('');
  const storageKey=session?.user?.id?'cit-trending:'+session.user.id+':'+source+(source==='feed'?':'+accountId:''):null;
  const feedActive=feedJob?.status==='queued'||feedJob?.status==='running';
  useEffect(()=>{
    setResults(null);setSubject('');
    if(!storageKey)return;
    try{
      const saved=JSON.parse(sessionStorage.getItem(storageKey)||'null');
      if(saved?.results && Date.now()-Date.parse(saved.results.fetchedAt)<24*60*60_000){setResults(saved.results);setSubject(saved.subject);setDays(saved.days);setRegion(saved.region);}
    }catch{ /* Start with an empty workspace if saved results cannot be read. */ }
  },[storageKey]);
  useEffect(()=>{
    if(source!=='feed'||!session?.user?.id)return;
    let cancelled=false;
    fetch('/api/linkedin/feed',{cache:'no-store'}).then(async response=>{
      const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not load LinkedIn accounts.');
      if(cancelled)return;
      setAccounts(data.accounts||[]);setAccountId(current=>data.accounts.some((a:FeedAccount)=>a.id===current)?current:data.accounts[0]?.id||'');
    }).catch(err=>{if(!cancelled)setError(err.message);});
    return()=>{cancelled=true;};
  },[source,session?.user?.id]);
  useEffect(()=>{
    if(source!=='feed'||!accountId)return;
    let cancelled=false;let timer:ReturnType<typeof setTimeout>;
    const poll=async()=>{
      let active=false;
      try{
        const response=await fetch('/api/linkedin/feed?accountId='+encodeURIComponent(accountId),{cache:'no-store'});
        const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not check feed progress.');
        if(cancelled)return;
        let job:FeedJob|null=data.job;
        if(!job&&!autoRequested.current.has(accountId)){
          autoRequested.current.add(accountId);
          const queued=await fetch('/api/linkedin/feed',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accountId,subject:'',days:30})});
          const response=await queued.json();
          if(!queued.ok)throw new Error(response.error||'Could not load your feed automatically.');
          if(cancelled)return;
          job=response.job;
        }
        setFeedJob(job);active=job?.status==='queued'||job?.status==='running';
        if(job?.status==='completed'&&job.result&&appliedFeed.current!==job.id){
          appliedFeed.current=job.id;setResults(job.result);setSelected(null);setError('');
          if(storageKey)try{sessionStorage.setItem(storageKey,JSON.stringify({subject:job.subject,days:job.days,region:'',results:job.result}));}catch{}
        }
        if(job?.status==='failed')setError(job.error||'Could not read your LinkedIn feed.');
      }catch(err){if(!cancelled)setError(err instanceof Error?err.message:'Could not check feed progress.');}
      if(!cancelled)timer=setTimeout(poll,active?2500:15000);
    };
    setFeedJob(null);void poll();
    return()=>{cancelled=true;clearTimeout(timer);};
  },[source,accountId,storageKey]);
  async function search() {
    if(busy||(source==='public'&&subject.trim().length<2)||(source==='feed'&&(!accountId||feedActive)))return;
    setBusy(true);setError('');setSelected(null);setIdeas([]);setIdeaTopic('');
    try {
      if(source==='feed'){
        const response=await fetch('/api/linkedin/feed',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accountId,subject,days})});
        const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not request your feed.');
        setFeedJob(data.job);return;
      }
      const response=await fetch('/api/linkedin/trending',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subject,days,region})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not load posts.');
      setResults(data);
      if(storageKey)try{sessionStorage.setItem(storageKey,JSON.stringify({subject,days,region,results:data}));}catch{}
    }catch(err){setError(err instanceof Error?err.message:'Could not load posts.');}
    finally{setBusy(false);}
  }
  async function generate(topic:string) {
    if(generating)return;
    setIdeaTopic(topic);setIdeas([]);setIdeaError('');setGenerating(true);
    try {
      const response=await fetch('/api/ideas/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({theme:topic,count:3})});
      const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not generate ideas.');
      setIdeas((data.ideas||[]).slice(0,3));
    }catch(err){setIdeaError(err instanceof Error?err.message:'Could not generate ideas.');}
    finally{setGenerating(false);}
  }
  const topic=results?.topics.find(t=>t.id===selected);
  const posts=results?.posts.filter(p=>!topic||topic.postIds.includes(p.id))||[];
  const start=(label:string)=>'/dashboard/studio?mode=manual&content='+encodeURIComponent(label+'\n\n');
  const totalPages=Math.max(1,Math.ceil(posts.length/pageSize));
  const currentPage=Math.min(page,totalPages-1);
  const shown=posts.slice(currentPage*pageSize,(currentPage+1)*pageSize);
  const choose=(id:string|null)=>{setSelected(id);setPage(0);};
  const modal=(title:string,close:()=>void,children:React.ReactNode)=><div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" onClick={close}><section role="dialog" aria-modal="true" aria-label={title} onClick={event=>event.stopPropagation()} className="max-h-[85dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-2xl"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2><Button variant="ghost" size="sm" onClick={close} aria-label="Close dialog">×</Button></div>{children}</section></div>;
  return <PageShell className="cit-trending-workspace !p-4 !pb-4 lg:flex lg:h-[calc(100dvh-52px)] lg:min-h-0 lg:flex-col lg:gap-3 lg:overflow-hidden">
    <style>{`@media(min-width:1024px){body:has(.cit-trending-workspace){overflow:hidden}}`}</style>
    <header className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3 lg:mb-0"><div><h1 className="text-2xl font-semibold tracking-tight">Trending</h1><p className="mt-1 text-xs text-muted-foreground">{source==='feed'?'Your LinkedIn feed · ranked by visible engagement':'Public LinkedIn search · Exa'}</p></div><div className="flex gap-2"><Button variant="outline" size="sm" onClick={()=>setFiltersOpen(true)}>Filters & source</Button><Button size="sm" onClick={()=>{setPage(0);void search();}} disabled={busy||(source==='feed'?(!accountId||feedActive):subject.trim().length<2)}>{busy||feedActive?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Search className="mr-2 h-4 w-4"/>}{source==='feed'?(feedActive?'Reading feed…':'Refresh my feed'):'Find posts'}</Button></div></header>
    <form className="mb-3 flex shrink-0 items-center gap-2 lg:mb-0" onSubmit={event=>{event.preventDefault();setPage(0);void search();}}><Input aria-label="Subject" value={subject} onChange={event=>setSubject(event.target.value)} maxLength={160} placeholder={source==='feed'?'Topic filter (optional) — AI, marketing, leadership…':'Search a subject…'} className="h-9"/><span className="shrink-0 text-xs text-muted-foreground">{days} days</span></form>
    <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground lg:mb-0" aria-live="polite"><span>{feedActive?feedJob?.step:results?`${results.posts.length} posts · ${results.topics.length} topics${results.undatedCount?' · Dates unconfirmed for '+results.undatedCount:''}`:source==='feed'?'Your saved feed loads automatically.':'Enter a subject to find posts.'}</span><button className="underline" onClick={()=>setFiltersOpen(true)}>About these results</button></div>
    {error&&<p role="alert" className="shrink-0 rounded-xl border border-red-500/30 p-2 text-sm text-red-500">{error}</p>}
    {source==='feed'&&!accounts.length&&<p className="shrink-0 text-sm">Connect an account in <Link href="/dashboard/settings/linkedin-accounts" className="text-primary underline">LinkedIn accounts</Link>.</p>}
    <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="min-h-0 rounded-2xl border border-border bg-card p-3 lg:flex lg:flex-col"><h2 className="mb-3 text-sm font-semibold">Topics</h2><div className="flex flex-wrap gap-2 lg:flex-col lg:overflow-y-auto"><button onClick={()=>choose(null)} className={`rounded-lg border px-3 py-2 text-left text-sm ${selected===null?'border-primary bg-primary/10':'border-border'}`}>All posts <span className="float-right ml-2 text-xs text-muted-foreground">{results?.posts.length||0}</span></button>{results?.topics.map(item=><button key={item.id} onClick={()=>choose(item.id)} className={`rounded-lg border px-3 py-2 text-left text-sm ${selected===item.id?'border-primary bg-primary/10':'border-border'}`}>{item.label}<span className="float-right ml-2 text-xs text-muted-foreground">{item.postIds.length}</span></button>)}</div>{topic&&<div className="mt-3 flex flex-wrap gap-3 border-t border-border pt-3"><Link href={start(topic.label)} className="text-xs text-primary">Write manually</Link><button onClick={()=>generate(topic.label)} disabled={generating} className="text-xs text-primary">Generate ideas</button></div>}</aside>
      <section className="flex min-h-0 flex-col gap-3"><div className="flex shrink-0 items-center justify-between gap-2"><h2 className="truncate text-sm font-semibold">{topic?.label||'Posts in your results'}</h2><span className="text-xs text-muted-foreground">{posts.length?currentPage*pageSize+1:0}–{Math.min((currentPage+1)*pageSize,posts.length)} of {posts.length}</span></div>
        {shown.length?<div className="grid min-h-0 flex-1 gap-3 sm:grid-cols-2 lg:grid-rows-2">{shown.map(post=><article key={post.id} className="flex min-h-0 flex-col rounded-2xl border border-border bg-card p-4"><div className="mb-2 flex shrink-0 justify-between gap-2 text-xs text-muted-foreground"><span className="truncate">{post.author||'LinkedIn member'}</span><span className="shrink-0">{post.publishedAt?new Date(post.publishedAt).toLocaleDateString():'Date unavailable'}</span></div><button className="text-left" onClick={()=>setPreview(post)}><h3 className="line-clamp-2 text-sm font-semibold leading-5">{post.title}</h3></button><p className="my-2 line-clamp-3 text-xs leading-5 text-muted-foreground">{post.excerpt}</p><div className="mt-auto shrink-0">{results?.provider==='My LinkedIn Feed'&&<p className="mb-2 text-xs text-muted-foreground">{post.reactions??'—'} reactions · {post.comments??'—'} comments · {post.reposts??'—'} reposts</p>}<div className="flex flex-wrap items-center gap-3 text-xs"><button onClick={()=>setPreview(post)} className="font-medium text-primary">Read more</button><button onClick={()=>generate(subject.trim()||post.title)} disabled={generating} className="inline-flex items-center gap-1 font-medium"><Sparkles className="h-3 w-3"/>AI ideas</button></div></div></article>)}</div>:<div className="flex min-h-48 flex-1 items-center justify-center rounded-2xl border border-dashed border-border p-5 text-center"><div><TrendingUp className="mx-auto mb-3 h-7 w-7 text-primary"/><h3 className="font-semibold">{busy||feedActive?'Reading your feed…':results?'No matching posts':'Your trending workspace'}</h3><p className="mt-2 text-sm text-muted-foreground">{feedActive?feedJob?.step:results?'Clear the topic filter or refresh your feed.':'Saved posts will appear here automatically.'}</p></div></div>}
        <footer className="flex shrink-0 items-center justify-between gap-2"><span className="text-xs text-muted-foreground">Page {currentPage+1} of {totalPages}</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Previous</Button><Button variant="outline" size="sm" disabled={currentPage>=totalPages-1} onClick={()=>setPage(currentPage+1)}>Next</Button></div></footer>
      </section>
    </div>
    {filtersOpen&&modal('Filters and source',()=>setFiltersOpen(false),<>
    <form onSubmit={event=>{event.preventDefault();setFiltersOpen(false);void search();}} className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-2 text-sm font-medium">Source<select aria-label="Source" className="block h-10 rounded-xl border border-border bg-background px-3" value={source} onChange={event=>{setSource(event.target.value as 'feed'|'public');setError('');setFeedJob(null);}}><option value="feed">My LinkedIn Feed</option><option value="public">Public search (Exa)</option></select></label>
        {source==='feed'&&<label className="space-y-2 text-sm font-medium">LinkedIn account<select aria-label="LinkedIn account" className="block h-10 max-w-64 rounded-xl border border-border bg-background px-3" value={accountId} onChange={event=>setAccountId(event.target.value)}>{!accounts.length&&<option value="">No active account</option>}{accounts.map(account=><option key={account.id} value={account.id}>{account.label}</option>)}</select></label>}
        <label className="min-w-52 flex-1 space-y-2 text-sm font-medium">{source==='feed'?'Topic filter (optional)':'Subject'}<Input aria-label="Subject" value={subject} onChange={event=>setSubject(event.target.value)} maxLength={160} placeholder="AI, digital marketing, SaaS…" /></label>
        <label className="space-y-2 text-sm font-medium">Published<select aria-label="Published" className="block h-10 rounded-xl border border-border bg-background px-3" value={days} onChange={event=>setDays(Number(event.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label>
        {source==='public'&&<label className="space-y-2 text-sm font-medium">Search region<select aria-label="Search region" className="block h-10 rounded-xl border border-border bg-background px-3" value={region} onChange={event=>setRegion(event.target.value)}><option value="">Anywhere</option><option value="IN">India</option><option value="US">United States</option><option value="GB">United Kingdom</option><option value="CA">Canada</option><option value="AU">Australia</option></select></label>}
        <Button type="submit" disabled={busy||(source==='public'&&subject.trim().length<2)||(source==='feed'&&(!accountId||feedActive))}>{busy||(source==='feed'&&feedActive)?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Search className="mr-2 h-4 w-4"/>}{source==='feed'?(feedActive?'Reading feed…':busy?'Requesting feed…':'Refresh my feed'):(busy?'Finding posts…':'Find posts')}</Button>
      </div>
      <div className="flex flex-wrap gap-2">{subjects.map(label=><button type="button" key={label} onClick={()=>setSubject(label)} className="rounded-full border border-border px-3 py-1.5 text-xs hover:bg-accent">{label}</button>)}</div>
      <p className="text-xs leading-relaxed text-muted-foreground">{source==='feed'?'Reads a limited section of your connected LinkedIn feed. Posts are ranked by visible engagement in the captured set. Topic counts refer to captured posts. Missing engagement counts stay unavailable. No Exa key is required.':'Search-based discovery from public LinkedIn pages through Exa. Topic counts refer to the results below. LinkedIn-wide popularity and engagement counts are not verified. Region influences search relevance.'}</p>
      {source==='feed'&&!accounts.length&&<p className="text-sm text-muted-foreground">Connect an account under <Link href="/dashboard/settings/linkedin-accounts" className="text-primary underline">LinkedIn accounts</Link> to read your feed.</p>}
      {source==='feed'&&feedJob&&<p role="status" aria-live="polite" className="text-sm">{feedJob.step}{feedJob.scanned?` · ${feedJob.scanned} posts scanned`:''}</p>}
    </form>
    {source==='public'&&<details className="mt-4 rounded-xl border border-border bg-card p-4"><summary className="cursor-pointer text-sm font-medium">Search settings · {keyConfigured?'Your Exa key is configured':'Shared Exa allowance'}</summary><p className="mt-3 text-sm text-muted-foreground">Add your own Exa key if the shared search limit is reached. Search allowance depends on your Exa account.</p><a href="https://dashboard.exa.ai/mcp-key" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm text-primary underline">Get an Exa search key</a>{canEditKey?<div className="mt-3 flex flex-wrap gap-2"><Input aria-label="Exa API key" type="password" autoComplete="new-password" value={searchKey} onChange={e=>setSearchKey(e.target.value)} placeholder={keyConfigured?'Enter a new key to replace the saved key':'Exa API key'} className="max-w-sm"/><Button type="button" variant="outline" disabled={savingKey||!searchKey.trim()} onClick={saveKey}>{savingKey?'Saving…':'Save search key'}</Button></div>:<p className="mt-2 text-xs text-muted-foreground">Your workspace owner manages this key.</p>}{keyMessage&&<p role="status" className="mt-2 text-sm">{keyMessage}</p>}</details>}

      <p className="mt-3 text-xs text-muted-foreground">{results?`Results retrieved ${new Date(results.fetchedAt).toLocaleString()}. `:''}Unknown dates and engagement counts are shown as unavailable. Feed-only links open your LinkedIn feed.</p>
    </>)}
    {preview&&modal('Post details',()=>setPreview(null),<><h3 className="text-lg font-semibold">{preview.title}</h3><p className="mt-2 text-xs text-muted-foreground">{preview.author||'LinkedIn member'}</p><p className="my-5 whitespace-pre-line text-sm leading-relaxed">{preview.excerpt}</p><div className="flex flex-wrap gap-4"><a href={preview.url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">{preview.sourceLink==='feed'?'Open my LinkedIn feed':'View on LinkedIn'}</a><Link href={start(subject.trim()||preview.title)} className="text-sm text-primary">Write manually</Link><button onClick={()=>{setPreview(null);void generate(subject.trim()||preview.title);}} disabled={generating} className="text-sm text-primary">Generate ideas</button></div></>)}
    {!!ideaTopic&&modal('Ideas about '+ideaTopic,()=>setIdeaTopic(''),<><p className="text-xs text-muted-foreground">Uses your configured text AI provider. Review the facts before publishing.</p>{generating&&<p className="mt-4 flex gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin"/>Generating ideas…</p>}{ideaError&&<p role="alert" className="mt-3 text-sm text-red-500">{ideaError} <Link href="/dashboard/settings/ai-api" className="underline">Text AI settings</Link></p>}<div className="mt-4 space-y-3">{ideas.map((idea,index)=><div key={index} className="rounded-xl border border-border p-4"><p className="whitespace-pre-line text-sm">{idea.hook}</p><Link href={start(idea.hook)} className="mt-3 inline-block text-sm text-primary">Open in editor →</Link></div>)}</div></>)}
  </PageShell>;
}
