"use client";

import {blogUrl, type ArticleSource} from "@/lib/article-source";
import {draftFromBlog} from "@/lib/article-blog-client";

import {NewsletterPicker} from "./linkedin/newsletter-picker";
import { useEffect, useState, useRef } from "react";
import { FileText, Image as ImageIcon, Loader2, Send, Save, Calendar, X, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  PublishingDestinationPicker,
  type PublishingDestination,
} from "@/components/dashboard/linkedin/publishing-destination";
import {
  publishAndWatch,
  publishStageLabel,
  PUBLISH_STILL_RUNNING,
} from "@/lib/publish-client";

export default function LongFormEditor({newsletter=false, editId=null}: {newsletter?: boolean; editId?: string|null}) {
  const [seriesReady,setSeriesReady]=useState(false);
  const [series,setSeries] = useState("");
  const [locked,setLocked] = useState(false);
  const [loading,setLoading] = useState(Boolean(editId));
  const [savedCover,setSavedCover] = useState("");
  const [removeCover,setRemoveCover] = useState(false);
  const kind = newsletter ? "newsletter" : "article";
  const label = newsletter ? "Newsletter issue" : "Article";
  const [destination, setDestination] = useState<PublishingDestination>({});
  const [draftMode,setDraftMode]=useState<"topic"|"blog">("topic");
  const [blogInput,setBlogInput]=useState("");
  const [blogPreview,setBlogPreview]=useState<ArticleSource|null>(null);
  const [draftSource,setDraftSource]=useState<{url:string;title:string}|null>(null);
  const [generationStage,setGenerationStage]=useState<""|"fetching"|"generating">("");
  const [blogWarning,setBlogWarning]=useState("");
  const [aiTopic, setAiTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [caption, setCaption] = useState("");
  const [coverData, setCoverData] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [scheduledAt, setScheduledAt] = useState("");
  const [showSchedule, setShowSchedule] = useState(false);
  const [saving, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");
  const [postId, setPostId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const busy = saving || loading || locked || generating;
  const ready = !busy && !generating && !!title.trim() && !!body.trim() &&
    (!newsletter || (seriesReady && !!series.trim() && !!destination.linkedinAccountId));
  useEffect(() => {
    if (!editId || editId === postId) return;
    const controller = new AbortController();
    setLoading(true);
    fetch("/api/posts/"+encodeURIComponent(editId), {signal:controller.signal})
      .then(r=>r.json()).then(({post})=>{
        if(controller.signal.aborted) return;
        if(post?.postType !== kind || !["draft","scheduled","failed"].includes(post.status)) throw Error();
        setPostId(post.id);
        setDestination({linkedinAccountId:post.linkedinAccountId,linkedinPageId:post.linkedinPageId});
        setTitle(post.title || "");
        setBody(post.content || "");
        setCaption(post.metadata?.caption || "");
        try {
          if(kind === "article" && post.metadata?.sourceUrl){
            const source={url:blogUrl(post.metadata.sourceUrl),title:String(post.metadata.sourceTitle||"Blog source")};
            setDraftSource(source);setBlogInput(source.url);setDraftMode("blog");
          }
        }catch { setDraftSource(null); }
        setSeries(post.metadata?.newsletterName || "");
        setSavedCover(post.media?.[0]?.storageUrl || "");
        setLocked(false);
        setLoading(false);
      }).catch(()=>{if(!controller.signal.aborted){setError("Could not open this draft. Check My posts.");setLocked(true);setLoading(false);}});
    return ()=>controller.abort();
  },[editId,kind,postId]);

  const handleCoverSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file for the article cover.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCoverData({ base64: reader.result, mimeType: file.type, name: file.name });
        setError("");
      }
    };
    reader.readAsDataURL(file);
  };

  const saveArticle = async (status: "draft" | "scheduled") => {
    if (!title.trim()) {
      setError("A title is required.");
      return null;
    }
    if (!body.trim()) {
      setError("Body text is required.");
      return null;
    }
    if (status === "scheduled" && (!scheduledAt || Date.parse(scheduledAt) <= Date.now())) {
      setError("Choose a future date and time.");
      return null;
    }

    const payload = {
      postType: kind,
      title: title.trim(),
      content: body.trim(),
      status,
      scheduledAt: status === "scheduled" ? new Date(scheduledAt).toISOString() : undefined,
      linkedinAccountId: destination.linkedinAccountId ?? undefined,
      linkedinPageId: destination.linkedinPageId ?? null,
      metadata: { caption: caption.trim(), ...(newsletter ? {newsletterName:series.trim()} : {}),
        ...(!newsletter && draftSource ? {sourceUrl:draftSource.url,sourceTitle:draftSource.title,sourceType:"blog"} : {}) },
      removeMedia: removeCover && !coverData,
      mediaData: coverData ? { base64: coverData.base64, mimeType: coverData.mimeType } : undefined,
    };

    const url = postId ? `/api/posts/${postId}` : "/api/posts";
    const method = postId ? "PATCH" : "POST";
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Could not save draft.");
    }
    const savedId = data.post?.id as string | undefined;
    if (savedId) {
      setPostId(savedId);
      if (coverData) { setSavedCover(coverData.base64); setCoverData(null); }
      setRemoveCover(false);
    }
    return savedId ?? null;
  };

  const handleGenerateAI = async () => {
    if(busy)return;
    const fromBlog=!newsletter && draftMode==="blog";
    if (!fromBlog && !aiTopic.trim()) {setError("Enter a topic or prompt to generate an article.");return;}
    setGenerating(true);setError("");setStatusMessage("");setBlogWarning("");
    try {
      let data:{title:string;body:string;caption:string};
      let source:ArticleSource|null=null;
      let warning="";
      if(fromBlog){
        const result=await draftFromBlog(blogInput,aiTopic,stage=>{
          setGenerationStage(stage);
          setStatusMessage(stage==="fetching"?"Fetching blog content…":"Generating your LinkedIn article…");
        });
        data=result.draft;source=result.source;warning=result.warning;
      }else{
        setGenerationStage("generating");setStatusMessage("Generating your draft…");
        const response=await fetch("/api/ai/generate-post",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({postType:"article",topic:newsletter?"Write a newsletter edition for "+series.trim()+" about "+aiTopic.trim():aiTopic.trim()}),
        });
        const result=await response.json();
        if(!response.ok)throw new Error(result.error||"Could not generate draft.");
        if(typeof result.title!=="string"||!result.title.trim()||typeof result.body!=="string"||!result.body.trim())throw new Error("The AI returned an incomplete draft. Please try again.");
        data={...result,caption:typeof result.caption==="string"?result.caption:""};
      }
      setTitle(data.title);setBody(data.body);setCaption(data.caption);
      setBlogPreview(source);setDraftSource(source?{url:source.url,title:source.title}:null);setBlogWarning(warning);
      setStatusMessage(label+" generated. Review and edit before publishing.");
    }catch(err){
      setStatusMessage("");setError(err instanceof Error?err.message:"Could not generate draft.");
    }finally{setGenerating(false);setGenerationStage("");}
  };

  const handleSaveDraft = async () => {
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      if(await saveArticle("draft")) setStatusMessage(label+" saved to drafts.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save draft.");
    } finally {
      setBusy(false);
    }
  };

  const handleSchedule = async () => {
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      if(!await saveArticle("scheduled")) return;
      setLocked(true);
      setShowSchedule(false);
      setStatusMessage(label+" scheduled. Manage it in My posts.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not schedule this draft.");
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    if (newsletter && !window.confirm("Publish this issue of " + series.trim() + " now? LinkedIn may notify subscribers.")) return;
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const id = await saveArticle("draft");
      if (!id) return;
      const outcome = await publishAndWatch(
        {
          postId: id,
          title: title.trim(),
          text: body.trim(),
          linkedinAccountId: destination.linkedinAccountId ?? undefined,
          linkedinPageId: destination.linkedinPageId ?? undefined,
        },
        (stage) => setStatusMessage(publishStageLabel(stage))
      );
      if(outcome.state !== "failed") setLocked(true);
      if (outcome.state === "published") {
        setStatusMessage(
          outcome.url
            ? `${label} published! View on LinkedIn: ${outcome.url}`
            : label+" published on LinkedIn."
        );
      } else if (outcome.state === "failed") {
        setStatusMessage("");
        if(newsletter && /submitted|submission uncertain/i.test(outcome.message)) setLocked(true);
        setError(outcome.message);
      } else {
        setStatusMessage(PUBLISH_STILL_RUNNING);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish this draft.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cit-tool-page mx-auto w-full max-w-4xl space-y-5 p-4 pb-24 sm:p-6 lg:p-8">
      <div data-tool-heading>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <FileText className="h-6 w-6 shrink-0 text-primary" />
          {newsletter ? "Write a LinkedIn newsletter" : "Write a LinkedIn article"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Write, review, and publish from your profile or a connected company Page.
        </p>
      </div>

      <div className="@container mx-auto w-full min-w-0 max-w-4xl overflow-hidden rounded-2xl border border-border bg-card">
        <header className="border-b border-border px-4 py-5 sm:px-6">
          <h2 className="text-lg font-semibold">{label} draft</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Start with your own words or use AI, then review your draft before publishing.
          </p>
        </header>

        <section aria-label="Publishing destination"
          className={"grid gap-5 border-b border-border px-4 py-5 sm:px-6 [&_select]:h-11 [&_button]:h-11 "+(newsletter?"@2xl:grid-cols-2":"grid-cols-1")}>
          <div className="min-w-0">
            <PublishingDestinationPicker value={destination} disabled={busy}
              onChange={next=>{setDestination(next);if(destination.linkedinAccountId) setSeries("");}} />
          </div>
          {newsletter && <div className="min-w-0">
            <NewsletterPicker destination={destination} value={series} onChange={setSeries}
              disabled={busy} onReady={setSeriesReady} />
          </div>}
        </section>

        <section aria-labelledby={kind+"-ai-heading"} className="space-y-4 border-b border-border bg-muted/20 px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 id={kind+"-ai-heading"} className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 shrink-0 text-primary" />Draft with AI
            </h3>
            {!newsletter && <div className="inline-flex gap-1 rounded-lg border border-border bg-background p-1" role="group" aria-label="Article starting point">
              <Button type="button" size="sm" variant={draftMode==="topic"?"secondary":"ghost"} aria-pressed={draftMode==="topic"} disabled={busy} onClick={()=>setDraftMode("topic")}>Topic</Button>
              <Button type="button" size="sm" variant={draftMode==="blog"?"secondary":"ghost"} aria-pressed={draftMode==="blog"} disabled={busy} onClick={()=>setDraftMode("blog")}>Blog URL</Button>
            </div>}
          </div>

          <div className={"grid items-start gap-4 "+(!newsletter&&draftMode==="blog"?"@xl:grid-cols-2":"grid-cols-1")}>
            {!newsletter&&draftMode==="blog"&&<div className="min-w-0 space-y-2">
              <label htmlFor="article-blog-url" className="block text-sm font-medium">Blog URL</label>
              <Input id="article-blog-url" type="url" value={blogInput} onChange={event=>setBlogInput(event.target.value)}
                placeholder="https://example.com/blog/your-article" disabled={busy} className="h-11 w-full min-w-0"/>
              <p className="text-xs leading-relaxed text-muted-foreground">Use a public blog post. Long pages may be shortened. The draft includes a source link.</p>
            </div>}
            <div className="min-w-0 space-y-2">
              <label htmlFor={kind+"-ai-topic"} className="block text-sm font-medium">
                {!newsletter&&draftMode==="blog"?"Angle or instructions (optional)":"Topic or angle"}
              </label>
              <Input id={kind+"-ai-topic"} value={aiTopic} onChange={event=>setAiTopic(event.target.value)}
                placeholder={!newsletter&&draftMode==="blog"?"What would you like to focus on?":newsletter?"What should this issue cover?":"What would you like to write about?"}
                disabled={busy} className="h-11 w-full min-w-0"/>
            </div>
          </div>

          <div className="flex flex-col gap-3 @xl:flex-row @xl:items-center @xl:justify-end">
            {generating&&<p role="status" className="min-w-0 flex-1 text-sm leading-relaxed text-muted-foreground">{statusMessage}</p>}
            <Button type="button" variant="secondary" onClick={()=>void handleGenerateAI()}
              disabled={busy||(!newsletter&&draftMode==="blog"?!blogInput.trim():!aiTopic.trim())} className="h-11 w-full shrink-0 @xl:w-auto">
              {generating?<Loader2 className="h-4 w-4 animate-spin"/>:<Sparkles className="h-4 w-4"/>}
              {generating?(generationStage==="fetching"?"Fetching blog…":"Generating…"):newsletter?"Generate issue":draftMode==="blog"?"Fetch blog and generate article":"Generate article"}
            </Button>
          </div>

          {!newsletter&&draftSource&&<div className="min-w-0 space-y-2 rounded-lg border border-border bg-background p-3 text-sm">
            <p className="font-medium">Blog source</p>
            <a href={draftSource.url} target="_blank" rel="noopener noreferrer" className="block break-words text-primary underline">{draftSource.title||draftSource.url}</a>
            {blogPreview&&<details><summary className="cursor-pointer text-xs text-muted-foreground">View fetched content</summary>
              <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">{blogPreview.content}</p>
            </details>}
            {blogWarning&&<p className="text-xs leading-relaxed text-muted-foreground">{blogWarning}</p>}
          </div>}
        </section>

        <section aria-label={label+" content"} className="space-y-5 px-4 py-5 sm:px-6">
          <div className="space-y-2">
            <label htmlFor={kind+"-title"} className="block text-sm font-medium">{label} title</label>
            <Input id={kind+"-title"} value={title} onChange={event=>setTitle(event.target.value)}
              placeholder="Give your draft a clear, compelling headline…" disabled={busy} className="h-11 text-base font-medium"/>
          </div>
          <div className="space-y-2">
            <label htmlFor={kind+"-body"} className="block text-sm font-medium">{label} body</label>
            <Textarea id={kind+"-body"} value={body} onChange={event=>setBody(event.target.value)}
              placeholder="Write here. Separate paragraphs with a blank line…" rows={14} disabled={busy}
              className="min-h-80 resize-y text-sm leading-7"/>
          </div>

          <div className="grid items-start gap-5 @xl:grid-cols-[13rem_minmax(0,1fr)]">
            <div className="min-w-0 space-y-2">
              <p className="text-sm font-medium">Cover image <span className="font-normal text-muted-foreground">(optional)</span></p>
              <input ref={fileRef} type="file" accept="image/*" onChange={handleCoverSelect} className="hidden"/>
              {coverData||savedCover?<div className="relative w-52 max-w-full overflow-hidden rounded-xl border border-border bg-background">
                <Dialog>
                  <DialogTrigger asChild>
                    <button type="button" aria-label={"View full "+label.toLowerCase()+" cover image"}
                      className="block w-full cursor-zoom-in rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                      <img src={coverData?.base64||savedCover} alt={label+" cover thumbnail"} className="h-28 w-full object-contain p-2"/>
                      <span className="block border-t border-border px-3 py-2 text-xs text-muted-foreground">Click to view full image</span>
                    </button>
                  </DialogTrigger>
                  <DialogContent className="max-h-[90vh] w-[calc(100vw-2rem)] max-w-5xl overflow-y-auto rounded-xl p-4 sm:p-6" aria-describedby={undefined}>
                    <DialogTitle className="pr-8">{label} cover image</DialogTitle>
                    <img src={coverData?.base64||savedCover} alt={label+" full cover image"} className="max-h-[75vh] w-full object-contain"/>
                  </DialogContent>
                </Dialog>
                <Button type="button" variant="secondary" size="icon" aria-label="Remove cover image" disabled={busy}
                  onClick={()=>{setCoverData(null);setSavedCover("");setRemoveCover(true);if(fileRef.current)fileRef.current.value="";}}
                  className="absolute right-2 top-2 h-8 w-8 rounded-full"><X className="h-4 w-4"/></Button>
              </div>:<Button type="button" variant="outline" onClick={()=>fileRef.current?.click()} disabled={busy}
                className="h-36 w-52 max-w-full flex-col gap-2 border-dashed text-sm">
                <ImageIcon className="h-5 w-5"/>Upload cover image
              </Button>}
            </div>
            <div className="min-w-0 space-y-2">
              <label htmlFor={kind+"-caption"} className="block text-sm font-medium">
                Companion feed post <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Textarea id={kind+"-caption"} value={caption} onChange={event=>setCaption(event.target.value)}
                placeholder="Add a short introduction for your LinkedIn feed…" rows={5} maxLength={3000} disabled={busy}
                className="min-h-36 resize-y text-sm leading-relaxed"/>
            </div>
          </div>
        </section>

        {showSchedule&&<section aria-label="Schedule publication" className="border-t border-border bg-muted/20 px-4 py-5 sm:px-6">
          <div className="grid items-end gap-3 @xl:grid-cols-[minmax(0,1fr)_auto_auto]">
            <div className="min-w-0 space-y-2">
              <label htmlFor={kind+"-schedule"} className="block text-sm font-medium">Schedule date and time</label>
              <Input id={kind+"-schedule"} type="datetime-local" value={scheduledAt}
                onChange={event=>setScheduledAt(event.target.value)} disabled={busy} className="h-11 min-w-0"/>
            </div>
            <Button type="button" onClick={()=>void handleSchedule()} disabled={!ready} className="h-11 w-full @xl:w-auto">Confirm schedule</Button>
            <Button type="button" variant="ghost" onClick={()=>setShowSchedule(false)} disabled={busy} className="h-11 w-full @xl:w-auto">Cancel</Button>
          </div>
        </section>}

        {(locked||error||(statusMessage&&!generating))&&<div className="space-y-3 px-4 pb-5 sm:px-6">
          {locked&&<a className="inline-flex min-h-10 items-center text-sm text-primary underline" href="/dashboard/posts">Open My posts</a>}
          {error&&<p role="alert" className="break-words rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm leading-relaxed text-destructive">{error}</p>}
          {statusMessage&&!generating&&<p role="status" className="break-words rounded-lg bg-muted/50 px-3 py-2.5 text-sm leading-relaxed text-muted-foreground">{statusMessage}</p>}
        </div>}

        <footer className="grid gap-3 border-t border-border bg-muted/20 px-4 py-4 @xl:flex @xl:flex-wrap @xl:items-center @xl:justify-end sm:px-6">
          <Button type="button" variant="outline" onClick={()=>void handleSaveDraft()} disabled={!ready} className="h-11 w-full @xl:w-auto">
            <Save className="h-4 w-4"/>Save draft
          </Button>
          <Button type="button" variant="outline" onClick={()=>setShowSchedule(value=>!value)} aria-expanded={showSchedule} disabled={!ready} className="h-11 w-full @xl:w-auto">
            <Calendar className="h-4 w-4"/>Schedule
          </Button>
          <Button type="button" onClick={()=>void handlePublish()} disabled={!ready} className="h-11 w-full @xl:min-w-40 @xl:w-auto">
            {saving?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}Publish {newsletter?"issue":"article"}
          </Button>
        </footer>
      </div>
    </div>
  );
}
