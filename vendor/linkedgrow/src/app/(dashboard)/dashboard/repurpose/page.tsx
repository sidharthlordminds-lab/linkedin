"use client";
import { PublishingDestinationPicker, type PublishingDestination } from "@/components/dashboard/linkedin/publishing-destination";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AiKeyGate } from "@/components/dashboard/ai-key-gate";
import { StepRail } from "@/components/dashboard/step-rail";
import { Input } from "@/components/ui/input";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { PostEditor, isVideoMedia } from "@/components/dashboard/post-editor";
import { VideoModal } from "@/components/dashboard/video-modal";
import { FirstComment } from "@/components/dashboard/first-comment";
import {
  ArrowRight,
  Sparkles,
  RefreshCw,
  Check,
  Copy,
  Wand2,
  Image,
  Send,
  Calendar,
  Save,
  Pencil,
  X,
  Key,
  Settings,
  Loader2,
  AlertCircle,
  Lock,
  Youtube,
  FileText,
  Globe,
  Info,
  HelpCircle,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { FeatureGate } from "@/components/dashboard/feature-gate";
import { PlanId, canAccessFeature } from "@/lib/plans";
import { ImageGeneratorModal } from "@/components/dashboard/image-generator-modal";
import { localToUTC, resolveTimezone } from "@/lib/timezone";
import { queuePost } from "@/lib/publish-client";
import Link from "next/link";

// Reddit icon component
function RedditIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 -40 512 512" xmlns="http://www.w3.org/2000/svg" className={className} fill="currentColor">
      <path d="m327.832031 316.355469c-17.761719 13.488281-43.945312 21.226562-71.832031 21.226562s-54.070312-7.734375-71.832031-21.226562c-6.597657-5.007813-16.003907-3.722657-21.015625 2.875-5.011719 6.597656-3.722656 16.007812 2.875 21.019531 22.871094 17.367188 55.664062 27.332031 89.972656 27.332031s67.101562-9.964843 89.972656-27.332031c6.597656-5.011719 7.886719-14.421875 2.875-21.019531-5.007812-6.59375-14.417968-7.878907-21.015625-2.875zm0 0"></path>
      <path d="m512 207.804688c0-34.851563-28.351562-63.199219-63.195312-63.199219-13.597657 0-26.691407 4.375-37.449219 12.300781-36.09375-24.6875-83.078125-40.0625-132.953125-43.632812l34.433594-80.335938 73.152343 20.128906c2.925781 23.199219 22.765625 41.207032 46.746094 41.207032 25.988281 0 47.132813-21.144532 47.132813-47.136719 0-25.992188-21.144532-47.136719-47.132813-47.136719-17.417969 0-32.644531 9.5-40.804687 23.585938l-83.75-23.046876c-7.222657-1.980468-14.8125 1.664063-17.769532 8.554688l-44.371094 103.539062c-54.472656 1.726563-106.316406 17.542969-145.402343 44.277344-10.761719-7.925781-23.847657-12.308594-37.433594-12.308594-34.851563.003907-63.203125 28.351563-63.203125 63.203126 0 23.386718 12.644531 44.269531 32.484375 55.226562-.234375 3.011719-.351563 6.027344-.351563 9.035156 0 43.695313 24.019532 84.386719 67.636719 114.582032 41.933594 29.03125 97.417969 45.023437 156.230469 45.023437 58.808594 0 114.292969-15.988281 156.226562-45.023437 43.617188-30.195313 67.640626-70.886719 67.640626-114.582032 0-2.992187-.117188-5.992187-.351563-8.992187 19.839844-10.960938 32.484375-31.855469 32.484375-55.269531zm-79.269531-177.804688c9.449219 0 17.136719 7.6875 17.136719 17.136719s-7.6875 17.136719-17.136719 17.136719c-9.445313 0-17.132813-7.6875-17.132813-17.136719.003906-9.449219 7.6875-17.136719 17.132813-17.136719zm26.003906 209.492188c-7.226563 2.265624-11.632813 9.554687-10.277344 17 .9375 5.144531 1.410157 10.386718 1.410157 15.574218 0 33.558594-19.433594 65.492188-54.714844 89.917969-36.964844 25.589844-86.382813 39.6875-139.152344 39.6875s-102.1875-14.097656-139.152344-39.6875c-35.28125-24.425781-54.714844-56.359375-54.714844-89.917969 0-5.210937.476563-10.460937 1.414063-15.601562 1.359375-7.449219-3.046875-14.746094-10.273437-17.011719-13.917969-4.359375-23.273438-17.078125-23.273438-31.648437 0-18.308594 14.894531-33.199219 33.210938-33.199219 9.597656 0 18.730468 4.179687 25.058593 11.46875 5.234375 6.03125 14.273438 6.90625 20.566407 1.988281 37.050781-28.960938 90.65625-45.578125 147.09375-45.589844h.0625.085937c56.425781.015625 110.027344 16.625 147.078125 45.582032 6.289062 4.917968 15.332031 4.042968 20.566406-1.988282 6.320313-7.285156 15.460938-11.460937 25.078125-11.460937 18.304688 0 33.199219 14.890625 33.199219 33.199219 0 14.597656-9.351562 27.332031-23.265625 31.6875zm0 0"></path>
      <path d="m222.800781 239.9375c0-25.988281-21.144531-47.132812-47.136719-47.132812-25.988281 0-47.132812 21.144531-47.132812 47.132812s21.144531 47.132812 47.132812 47.132812c25.992188 0 47.136719-21.144531 47.136719-47.132812zm-64.269531 0c0-9.449219 7.6875-17.132812 17.132812-17.132812 9.449219 0 17.136719 7.683593 17.136719 17.132812 0 9.445312-7.6875 17.132812-17.136719 17.132812-9.445312 0-17.132812-7.6875-17.132812-17.132812zm0 0"></path>
      <path d="m336.335938 192.804688c-25.992188 0-47.136719 21.144531-47.136719 47.132812s21.144531 47.132812 47.136719 47.132812c25.988281 0 47.132812-21.144531 47.132812-47.132812 0-25.992188-21.144531-47.132812-47.132812-47.132812zm0 64.265624c-9.449219 0-17.136719-7.6875-17.136719-17.132812 0-9.449219 7.6875-17.132812 17.136719-17.132812 9.445312 0 17.132812 7.683593 17.132812 17.132812 0 9.445312-7.6875 17.132812-17.132812 17.132812zm0 0"></path>
    </svg>
  );
}

type SourceType = "reddit" | "youtube" | "webpage" | "blog" | null;

const BLOG_DOMAINS = ["medium.com", "substack.com", "dev.to", "hashnode.dev", "wordpress.com", "ghost.io", "beehiiv.com", "mirror.xyz"];
const BLOG_PATH_INDICATORS = ["/blog/", "/post/", "/article/", "/posts/", "/articles/", "/p/", "/note/"];

function detectSourceType(url: string): SourceType {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.replace("www.", "");
    if (hostname.includes("reddit.com") || hostname.includes("old.reddit.com")) return "reddit";
    if (hostname.includes("youtube.com") || hostname.includes("youtu.be")) return "youtube";

    // Check for blog domains
    for (const domain of BLOG_DOMAINS) {
      if (hostname.includes(domain)) return "blog";
    }
    // Check for blog path indicators
    const lowerPath = parsed.pathname.toLowerCase();
    for (const indicator of BLOG_PATH_INDICATORS) {
      if (lowerPath.includes(indicator)) return "blog";
    }

    return "webpage";
  } catch {
    return null;
  }
}

const sourceLabels: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  reddit: { label: "Reddit thread", icon: RedditIcon, color: "text-[#FF4500] bg-card border-border" },
  youtube: { label: "YouTube video", icon: Youtube, color: "text-[#FF0000] bg-card border-border" },
  webpage: { label: "Web page", icon: Globe, color: "text-slate-500 dark:text-slate-400 bg-card border-border" },
  blog: { label: "Blog article", icon: FileText, color: "text-slate-500 dark:text-slate-400 bg-card border-border" },
};

interface ContentData {
  source: "reddit" | "youtube" | "webpage" | "blog";
  title: string;
  content: string;
  wordCount?: number;
  metadata?: {
    subreddit?: string;
    score?: number;
    commentCount?: number;
    duration?: number;
    durationMinutes?: number;
    excerpt?: string;
    comments?: Array<{ body: string; score: number }>;
  };
}

// Arctic Shift API - free Reddit mirror with CORS (Access-Control-Allow-Origin: *)
// Browser fetches directly using user's residential IP. Zero server load, scales infinitely.
const ARCTIC_SHIFT = "https://arctic-shift.photon-reddit.com/api";

function extractRedditPostId(url: string): string | null {
  const match = url.match(/reddit\.com\/r\/\w+\/comments\/(\w+)/);
  return match ? match[1] : null;
}

async function fetchRedditViaArcticShift(url: string): Promise<ContentData> {
  const postId = extractRedditPostId(url);
  if (!postId) throw new Error("Invalid Reddit URL");

  const subredditMatch = url.match(/reddit\.com\/r\/(\w+)/);
  const subreddit = subredditMatch ? subredditMatch[1] : "";

  // Fetch post + comments in parallel from Arctic Shift (CORS enabled)
  const [postRes, commentsRes] = await Promise.all([
    fetch(`${ARCTIC_SHIFT}/posts/ids?ids=${postId}`),
    fetch(`${ARCTIC_SHIFT}/comments/search?link_id=${postId}&limit=60`),
  ]);

  if (!postRes.ok) throw new Error("Arctic Shift post fetch failed");

  const postJson = await postRes.json();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post: any = postJson.data?.[0];
  if (!post?.title) throw new Error("Post not found");

  // Parse comments
  let comments: Array<{ body: string; score: number }> = [];
  if (commentsRes.ok) {
    const commentsJson = await commentsRes.json();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    comments = (commentsJson.data || [])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((c: any) => c.body && c.body !== "[deleted]" && c.body !== "[removed]")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .sort((a: any, b: any) => (b.score || 0) - (a.score || 0))
      .slice(0, 60)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((c: any) => ({ body: c.body.substring(0, 500), score: c.score || 0 }));
  }

  return {
    source: "reddit",
    title: post.title || "",
    content: post.selftext || "",
    metadata: {
      subreddit: post.subreddit || subreddit,
      score: post.score || 0,
      commentCount: post.num_comments || 0,
      comments,
    },
  };
}

async function fetchRedditPost(url: string): Promise<ContentData> {
  // Primary: Arctic Shift via browser (CORS, user's IP, always works)
  try {
    return await fetchRedditViaArcticShift(url);
  } catch {
    // Fall through to server fallback
  }

  // Fallback: Server route (tries Reddit .json direct, then Arctic Shift from server)
  const response = await fetch("/api/reddit/fetch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to fetch Reddit post. Please try again.");
  }

  const data = await response.json();

  return {
    source: "reddit",
    title: data.title || "",
    content: data.selftext || "",
    metadata: {
      subreddit: data.subreddit,
      score: data.score,
      commentCount: data.num_comments,
      comments: data.trimmedJson?.comments || [],
    },
  };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/<[^>]*>/g, "").replace(/\n/g, " ").trim();
}

// An optional edge worker for YouTube caption tracks, called from the browser
// (CORS enabled). Without one the server route asks YouTube directly.
const YT_WORKER = process.env.NEXT_PUBLIC_YOUTUBE_WORKER_URL || "";

// An optional edge proxy that fetches webpage/blog HTML from the browser, for
// hosts whose firewalls block the server's own address. Without one the
// server route fetches the page itself.
const WEBPAGE_PROXY = process.env.NEXT_PUBLIC_WEBPAGE_PROXY_URL || "/api/content/webpage";

function extractYoutubeVideoId(url: string): string | null {
  const match = url.match(/(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

async function fetchYoutubeContent(url: string): Promise<ContentData & { warning?: string }> {
  // Step 1: Get caption track URL
  // Primary: CF Worker directly from browser (Cloudflare edge IPs, not Vercel)
  // Fallback: Server route (Vercel, may be blocked by YouTube)
  let trackUrl = "";
  let title = "";

  const videoId = extractYoutubeVideoId(url);

  // Try the edge worker directly from the browser when one is configured.
  // It retries the watch page on 429 internally, so give it time; if the
  // first attempt fails, retry once after 3s (YouTube rate limit clears fast)
  if (videoId && YT_WORKER) {
    for (let attempt = 0; attempt < 2 && !trackUrl; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 3000));
      try {
        const workerResp = await fetch(YT_WORKER, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ videoId }),
        });
        if (workerResp.ok) {
          const data = await workerResp.json();
          if (data.trackUrl) {
            trackUrl = data.trackUrl;
            title = data.title || "";
          }
        }
      } catch {
        // Worker unavailable, retry or fall through
      }
    }
  }

  // Fallback: the server route (worker with secret when configured, then
  // InnerTube and the watch page from the server itself)
  if (!trackUrl) {
    const trackResponse = await fetch("/api/content/youtube-tracks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });

    if (trackResponse.ok) {
      const data = await trackResponse.json();
      trackUrl = data.trackUrl;
      title = data.title || "";
    } else {
      let errorMsg = "Failed to extract YouTube content";
      try {
        const data = await trackResponse.json();
        errorMsg = data.error || errorMsg;
      } catch {}
      throw new Error(errorMsg);
    }
  }

  // Step 2: Fetch the actual transcript XML from the user's browser (CORS allowed on timedtext)
  // This uses the user's residential IP, so YouTube never blocks it
  const xmlResponse = await fetch(trackUrl);
  if (!xmlResponse.ok) {
    throw new Error("Failed to download transcript from YouTube");
  }

  const xml = await xmlResponse.text();

  // Parse XML transcript segments
  const segments: { start: number; dur: number; text: string }[] = [];
  const regex = /<text\s+start="([^"]*)"(?:\s+dur="([^"]*)")?[^>]*>([\s\S]*?)<\/text>/g;
  let match;
  while ((match = regex.exec(xml)) !== null) {
    const text = decodeHtmlEntities(match[3]);
    if (text) segments.push({ start: parseFloat(match[1]), dur: parseFloat(match[2] || "0"), text });
  }

  if (segments.length === 0) {
    throw new Error("Could not parse transcript from this video. Try a different video.");
  }

  // Combine into full transcript
  const transcript = segments.map((s) => s.text).join(" ");
  const lastSegment = segments[segments.length - 1];
  const videoDurationSeconds = lastSegment.start + lastSegment.dur;
  const durationMinutes = Math.round(videoDurationSeconds / 60);

  // Trim to 4,000 words (~30 min of content)
  const words = transcript.split(/\s+/);
  const trimmedTranscript = words.slice(0, 4000).join(" ");

  let warning: string | undefined;
  if (videoDurationSeconds > 3600) {
    warning = "This video is over 60 minutes. The AI will focus on the first ~30 minutes of content.";
  }

  return {
    source: "youtube",
    title,
    content: trimmedTranscript,
    wordCount: words.length,
    metadata: {
      duration: Math.round(videoDurationSeconds),
      durationMinutes,
    },
    warning,
  };
}

async function fetchWebpageContent(url: string): Promise<ContentData & { warning?: string }> {
  // With an edge proxy configured, the browser fetches the page HTML through
  // it first. Without one the server route fetches the page itself.
  let prefetchedHtml: string | null = null;
  if (WEBPAGE_PROXY !== "/api/content/webpage") {
    try {
      const workerResp = await fetch(WEBPAGE_PROXY, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (workerResp.ok) {
        const data = await workerResp.json();
        if (data?.html && typeof data.html === "string") {
          prefetchedHtml = data.html;
        }
      }
    } catch {
      // Proxy unavailable - fall through to the server-side fetch
    }
  }

  const response = await fetch("/api/content/webpage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(prefetchedHtml ? { url, html: prefetchedHtml } : { url }),
  });

  if (!response.ok) {
    let errorMsg = "Failed to extract page content";
    try {
      const data = await response.json();
      errorMsg = data.error || errorMsg;
    } catch {
      // Server returned non-JSON error
    }
    throw new Error(errorMsg);
  }

  return response.json();
}

const steps = [
  { num: 1, label: "Paste a URL" },
  { num: 2, label: "Pick a hook" },
  { num: 3, label: "Pick a post" },
  { num: 4, label: "Edit and publish" },
];

interface SettingsResponse {
  hasApiKey: boolean;
  hasImageApiKey: boolean;
  aiProvider: string | null;
  timezone: string | null;
}

function ContentRepurposingContent() {
  const [publishingDestination,setPublishingDestination]=useState<PublishingDestination>({});
  const { data: session } = useSession();
  const userPlan = (session?.user?.plan as PlanId) || "free";
  const [step, setStep] = useState(1);
  const [url, setUrl] = useState("");
  const [detectedSource, setDetectedSource] = useState<SourceType>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hooks, setHooks] = useState<string[]>([]);
  const [selectedHook, setSelectedHook] = useState<number | null>(null);
  const [posts, setPosts] = useState<string[]>([]);
  const [selectedPost, setSelectedPost] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [contentData, setContentData] = useState<ContentData | null>(null);

  // Manual YouTube transcript fallback
  const [showManualTranscript, setShowManualTranscript] = useState(false);
  const [manualTranscript, setManualTranscript] = useState("");

  // API key state
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  const [isCheckingApiKey, setIsCheckingApiKey] = useState(true);
  const [hasImageApiKey, setHasImageApiKey] = useState(false);

  // Step 4: Editing and Image Generation State
  const [isEditing, setIsEditing] = useState(false);
  const [editedPost, setEditedPost] = useState("");
  const [showImageModal, setShowImageModal] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{ base64: string; mimeType: string; preview?: string; storageUrl?: string; storageKey?: string } | null>(null);

  // Save/Publish/Schedule State
  const [firstComment, setFirstComment] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  // Publishing runs in a browser on the server, so it takes a minute. This is
  // what the wait says while it happens.
  const [showScheduler, setShowScheduler] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const [userTimezone, setUserTimezone] = useState<string | null>(null);

  // Toast state
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // AI Edit state
  const [isAiEditing, setIsAiEditing] = useState(false);
  const [activeAiInstruction, setActiveAiInstruction] = useState("");
  const [aiEditStatus, setAiEditStatus] = useState("");
  const [customAiInstruction, setCustomAiInstruction] = useState("");

  // Router and refs
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (message: string, type: "success" | "error" = "error") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Check if user has access to image generation
  const hasImageAccess = true;
  const hasCarouselAccess = true;

  // Get current post content
  const getCurrentPost = () => {
    if (selectedPost === null) return "";
    return isEditing ? editedPost : posts[selectedPost];
  };

  // Auto-detect source from URL
  useEffect(() => {
    if (url.trim()) {
      setDetectedSource(detectSourceType(url.trim()));
    } else {
      setDetectedSource(null);
    }
  }, [url]);

  // Persist state to localStorage
  const STORAGE_KEY = "linkedgrow_repurpose_draft";

  // Save state to localStorage when it changes
  useEffect(() => {
    if (step > 1 || hooks.length > 0 || posts.length > 0) {
      const stateToSave = {
        step,
        url,
        hooks,
        selectedHook,
        posts,
        selectedPost,
        contentData,
        editedPost,
        attachedImage,
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    }
  }, [step, url, hooks, selectedHook, posts, selectedPost, contentData, editedPost, attachedImage]);

  // Restore state from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);

      if (saved) {
        const state = JSON.parse(saved);
        const savedAt = new Date(state.savedAt);
        const hoursSinceSave = (Date.now() - savedAt.getTime()) / (1000 * 60 * 60);

        if (hoursSinceSave < 24) {
          if (state.url) setUrl(state.url);
          if (state.hooks?.length > 0) setHooks(state.hooks);
          if (state.selectedHook !== null && state.selectedHook !== undefined) setSelectedHook(state.selectedHook);
          if (state.posts?.length > 0) setPosts(state.posts);
          if (state.selectedPost !== null && state.selectedPost !== undefined) setSelectedPost(state.selectedPost);
          if (state.contentData) setContentData(state.contentData);
          if (state.editedPost) setEditedPost(state.editedPost);
          if (state.attachedImage) setAttachedImage(state.attachedImage);

          if (state.step) {
            if (state.step >= 3 && (!state.posts || state.posts.length === 0)) {
              setStep(state.hooks?.length > 0 ? 2 : 1);
            } else if (state.step >= 2 && (!state.hooks || state.hooks.length === 0)) {
              setStep(1);
            } else {
              setStep(state.step);
            }
          }
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  // Clear draft after successful publish or save
  const clearDraft = () => {
    localStorage.removeItem(STORAGE_KEY);
  };

  // Check if user has API key configured and fetch timezone
  useEffect(() => {
    const checkApiKey = async () => {
      try {
        const response = await fetch("/api/user/settings");
        if (response.ok) {
          const data = await response.json();
          setHasApiKey(data.hasApiKey);
          setHasImageApiKey(data.hasImageApiKey);
          if (data.timezone) {
            setUserTimezone(data.timezone);
          }
        } else {
          setHasApiKey(false);
          setHasImageApiKey(false);
        }
      } catch {
        setHasApiKey(false);
      } finally {
        setIsCheckingApiKey(false);
      }
    };

    checkApiKey();
  }, []);

  const handleExtractContent = async () => {
    if (!url.trim() || !detectedSource || !hasApiKey) return;
    setIsLoading(true);
    setError(null);
    setWarning(null);

    try {
      let extracted: ContentData & { warning?: string };

      if (detectedSource === "reddit") {
        extracted = await fetchRedditPost(url);
      } else if (detectedSource === "youtube") {
        // Use manual transcript if user pasted one
        if (manualTranscript.trim()) {
          const words = manualTranscript.trim().split(/\s+/);
          extracted = {
            source: "youtube",
            title: "YouTube Video",
            content: words.slice(0, 4000).join(" "),
            wordCount: words.length,
          };
        } else {
          try {
            extracted = await fetchYoutubeContent(url);
          } catch (ytError) {
            // Auto-extraction failed - open manual transcript and show helpful error
            setShowManualTranscript(true);
            throw new Error(
              "Could not auto-extract the transcript. Please paste it manually below (on YouTube: click \"...\" under the video, then \"Show transcript\", copy all text)."
            );
          }
        }
      } else {
        // Both "blog" and "webpage" use the same extraction endpoint
        extracted = await fetchWebpageContent(url);
      }

      if (extracted.warning) {
        setWarning(extracted.warning);
      }

      setContentData(extracted);

      // Send to analyze endpoint to generate hooks
      const analyzeResponse = await fetch("/api/content/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(extracted),
      });

      if (!analyzeResponse.ok) {
        const text = await analyzeResponse.text();
        let errorMsg = "Failed to analyze content";
        try { errorMsg = JSON.parse(text).error || errorMsg; } catch { /* HTML error page */ }
        throw new Error(errorMsg);
      }

      const data = await analyzeResponse.json();
      const generatedHooks = data.hooks || [];

      if (generatedHooks.length === 0) {
        throw new Error("No hooks were generated. Please try again.");
      }

      setHooks(generatedHooks);
      setSelectedHook(null);
      setSelectedPost(null);
      setIsEditing(false);
      setEditedPost("");
      setAiEditStatus("");
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract content");
    } finally {
      setIsLoading(false);
    }
  };

  const handleGeneratePosts = async () => {
    if (selectedHook === null || !hasApiKey || !contentData) return;
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/content/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hook: hooks[selectedHook],
          content: contentData,
          count: 3,
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        let errorMsg = "Failed to generate posts";
        try { errorMsg = JSON.parse(text).error || errorMsg; } catch { /* HTML error page */ }
        throw new Error(errorMsg);
      }

      const data = await response.json();
      // The card list is one per entry, so it never takes more than it asked
      // for, whatever comes back.
      setPosts(Array.isArray(data.posts) ? data.posts.slice(0, 3) : []);
      setSelectedPost(null);
      setIsEditing(false);
      setEditedPost("");
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate posts");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = () => {
    if (selectedPost !== null) {
      const textToCopy = isEditing ? editedPost : posts[selectedPost];
      navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Save as draft
  const handleSaveAsDraft = async () => {
    const currentPost = getCurrentPost();
    if (!currentPost.trim()) {
      showToast("No post content to save");
      return;
    }

    setIsSaving(true);
    try {
      // If image was uploaded via PostEditor, it's already on R2 (storageUrl/storageKey set, base64 empty)
      // If image was uploaded via sidebar button, it only has base64
      const hasR2Media = attachedImage?.storageUrl && attachedImage?.storageKey;
      const mediaInfo = hasR2Media ? {
        storageUrl: attachedImage.storageUrl,
        storageKey: attachedImage.storageKey,
        mimeType: attachedImage.mimeType,
      } : undefined;
      const mediaData = (!hasR2Media && attachedImage?.base64) ? {
        base64: attachedImage.base64,
        mimeType: attachedImage.mimeType,
      } : undefined;

      const response = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: currentPost,
          ...publishingDestination,
          status: "draft",
          postType: attachedImage ? "image" : "text",
          mediaInfo,
          mediaData,
          firstComment: firstComment || null,
          metadata: {
            source: contentData?.source || "unknown",
            sourceUrl: url,
            sourceTitle: contentData?.title,
            hook: selectedHook !== null ? hooks[selectedHook] : null,
          },
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to save draft");
      }

      clearDraft();
      showToast("Draft saved successfully!", "success");
      setTimeout(() => router.push("/dashboard/posts"), 1500);
    } catch (error) {
showToast(error instanceof Error ? error.message : "Failed to save draft");
    } finally {
      setIsSaving(false);
    }
  };

  // Publish to LinkedIn
  const handlePublish = async () => {
    const currentPost = getCurrentPost();
    if (!currentPost.trim()) {
      showToast("No post content to publish");
      return;
    }

    setIsPublishing(true);
    try {
      const isVideo = attachedImage?.mimeType?.startsWith("video/");
      // Videos are not stored in the DB media table - passed inline below.
      const hasR2Media = attachedImage?.storageUrl && attachedImage?.storageKey && !isVideo;
      const mediaInfo = hasR2Media ? {
        storageUrl: attachedImage.storageUrl,
        storageKey: attachedImage.storageKey,
        mimeType: attachedImage.mimeType,
      } : undefined;
      const mediaData = (!hasR2Media && !isVideo && attachedImage?.base64) ? {
        base64: attachedImage.base64,
        mimeType: attachedImage.mimeType,
      } : undefined;

      const saveResponse = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: currentPost,
          ...publishingDestination,
          status: "draft",
          postType: isVideo ? "video" : (attachedImage ? "image" : "text"),
          mediaInfo,
          mediaData,
          firstComment: firstComment || null,
          metadata: {
            source: contentData?.source || "unknown",
            sourceUrl: url,
            sourceTitle: contentData?.title,
          },
        }),
      });

      if (!saveResponse.ok) {
        const err = await saveResponse.json().catch(() => null);
        throw new Error(err?.error || "Failed to save post before publishing");
      }

      const { post } = await saveResponse.json();

      // The worker types this into the composer, so the answer arrives on the
      // post's own row rather than in the response to this call.
      // Queued, not awaited: the LinkedIn session takes minutes on purpose,
      // and My posts is where its badge moves from Publishing to Published.
      // Holding people on a spinner for that long read as broken
      // (Nicolas, 2026-08-22).
      await queuePost({
        ...publishingDestination,
        linkedinAccountId: publishingDestination.linkedinAccountId ?? undefined,
        postId: post.id,
        text: currentPost,
        videoUrl: isVideo ? attachedImage?.storageUrl : undefined,
        videoMimeType: isVideo ? attachedImage?.mimeType : undefined,
        videoStorageKey: isVideo ? attachedImage?.storageKey : undefined,
      });

      clearDraft();
      showToast("Your post is on its way. Track it in My posts.", "success");
      setTimeout(() => router.push("/dashboard/posts"), 1200);
    } catch (error) {
showToast(error instanceof Error ? error.message : "Failed to publish");
    } finally {
      setIsPublishing(false);
    }
  };

  // Schedule post
  const handleSchedulePost = async () => {
    const currentPost = getCurrentPost();
    if (!currentPost.trim()) {
      showToast("No post content to schedule");
      return;
    }
    if (!scheduleDate || !scheduleTime) {
      showToast("Please select both date and time");
      return;
    }

    const effectiveTimezone = resolveTimezone(userTimezone);
    const scheduledAtISO = localToUTC(scheduleDate, scheduleTime, effectiveTimezone);
    const scheduledAt = new Date(scheduledAtISO);
    if (scheduledAt <= new Date()) {
      showToast("Please select a future date and time");
      return;
    }

    setIsSaving(true);
    try {
      // If image was uploaded via PostEditor, it's already on R2 (storageUrl/storageKey set, base64 empty)
      // If image was uploaded via sidebar button, it only has base64
      const hasR2Media = attachedImage?.storageUrl && attachedImage?.storageKey;
      const mediaInfo = hasR2Media ? {
        storageUrl: attachedImage.storageUrl,
        storageKey: attachedImage.storageKey,
        mimeType: attachedImage.mimeType,
      } : undefined;
      const mediaData = (!hasR2Media && attachedImage?.base64) ? {
        base64: attachedImage.base64,
        mimeType: attachedImage.mimeType,
      } : undefined;

      const response = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: currentPost,
          ...publishingDestination,
          status: "scheduled",
          scheduledAt: scheduledAtISO,
          postType: attachedImage ? "image" : "text",
          mediaInfo,
          mediaData,
          firstComment: firstComment || null,
          metadata: {
            source: contentData?.source || "unknown",
            sourceUrl: url,
            sourceTitle: contentData?.title,
            hook: selectedHook !== null ? hooks[selectedHook] : null,
          },
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to schedule post");
      }

      clearDraft();
      showToast(`Post scheduled for ${scheduledAt.toLocaleString()}`, "success");
      setTimeout(() => router.push("/dashboard/calendar"), 1500);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Failed to schedule post");
    } finally {
      setIsSaving(false);
      setShowScheduler(false);
    }
  };

  // Handle file upload
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const validTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!validTypes.includes(file.type)) {
      showToast("Please upload a valid image file (JPEG, PNG, WebP, or GIF)");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast("Image must be less than 5MB (LinkedIn limit)");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = (e.target?.result as string).split(",")[1];
      setAttachedImage({
        base64,
        mimeType: file.type,
        preview: previewUrl,
      });
    };
    reader.readAsDataURL(file);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Handle AI edit
  const handleAiEdit = async (instruction: string) => {
    if (!instruction.trim() || selectedPost === null || isAiEditing) return;
    setActiveAiInstruction(instruction);
    setAiEditStatus("");

    setIsAiEditing(true);
    try {
      const currentContent = getCurrentPost();

      const response = await fetch("/api/ai/edit-post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: currentContent,
          instruction: instruction,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to edit post");
      }

      const data = await response.json();
      if (!data.content?.trim()) throw new Error("AI returned an empty draft. Please try again.");
      if (data.content) {
        if (isEditing) setEditedPost(data.content);
        else { const newPosts = [...posts]; newPosts[selectedPost] = data.content; setPosts(newPosts); }
        setAiEditStatus("Draft updated.");
        setCustomAiInstruction("");

      }
    } catch (err) {
      setAiEditStatus(err instanceof Error ? `Could not update the draft. ${err.message}` : "Could not update the draft. Please try again.");
    } finally {
      setIsAiEditing(false);
      setActiveAiInstruction("");
    }
  };

  // Loading state while checking API key
  if (isCheckingApiKey) {
    return (
      <div className="cit-tool-page mx-auto w-full max-w-5xl p-4 pb-24 sm:p-6 lg:p-7 lg:pb-10">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200 dark:bg-white/10" />
        <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded bg-slate-100 dark:bg-white/5" />
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <div className="h-64 animate-pulse rounded-2xl border border-border bg-card" />
          <div className="h-64 animate-pulse rounded-2xl border border-border bg-card" />
        </div>
      </div>
    );
  }

  // No API key configured - show setup prompt
  if (!hasApiKey) {
    return (
      <div className="cit-tool-page mx-auto w-full max-w-5xl p-4 pb-24 sm:p-6 lg:p-7 lg:pb-10 space-y-6">
        <div data-tool-heading className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-[26px] sm:text-[32px] font-semibold tracking-[-0.035em] text-slate-900 dark:text-white">
              Repurpose
            </h1>
            <p className="mt-2 text-[15px] text-slate-500 dark:text-slate-400">
              Turn an article, web page or video into a LinkedIn post.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <VideoModal videoId="YQIP3Fvk1VU" />
            <Link href="/docs/content-creation/content-repurposing" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[13px] font-medium text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-white/20 dark:hover:text-white">
              <HelpCircle className="w-3.5 h-3.5" />
              Docs
            </Link>
          </div>
        </div>

        <AiKeyGate what="turn a link or a file into posts" />

        <Card>
          <CardHeader>
            <CardTitle className="text-base">How it works</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 flex-wrap">
              {steps.map((s, i) => (
                <div key={s.num} className="flex items-center">
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-sm bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300">
                    <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs bg-slate-200 dark:bg-white/10">
                      {s.num}
                    </span>
                    <span>{s.label}</span>
                  </div>
                  {i < 3 && (
                    <ArrowRight className="w-4 h-4 mx-2 text-slate-500 dark:text-slate-400 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="cit-tool-page mx-auto w-full max-w-5xl p-4 pb-24 sm:p-6 lg:p-7 lg:pb-10 space-y-4">
      {/* Header */}
      <div data-tool-heading className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[32px] font-semibold tracking-[-0.035em] text-slate-900 dark:text-white">
            Repurpose
          </h1>
          <p className="mt-2 text-[15px] text-slate-500 dark:text-slate-400">
            Turn an article, web page or video into a LinkedIn post.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <VideoModal videoId="YQIP3Fvk1VU" />
          <Link href="/docs/content-creation/content-repurposing" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[13px] font-medium text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-white/20 dark:hover:text-white">
            <HelpCircle className="w-3.5 h-3.5" />
            Docs
          </Link>
        </div>
      </div>

      <Card className="cit-repurpose-card overflow-hidden">
        <CardHeader className="gap-4 border-b border-border !space-y-0 !p-4 sm:!p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="mb-1 text-[11px] font-semibold uppercase tracking-[.14em] text-primary">Repurpose</p><CardTitle className="text-lg">{step === 4 ? "Your repurposed draft" : "Turn one source into your next post"}</CardTitle><CardDescription className="mt-1 text-xs">{step === 1 ? "Bring a link. Keep the ideas, make the writing yours." : step === 2 ? "Choose the angle you want to lead with." : step === 3 ? "Compare your drafts and choose one to refine." : "Refine your text, add media and choose when to publish."}</CardDescription></div>
          {step === 4 && selectedPost !== null && <>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={handleCopy} aria-label={copied ? "Post copied" : "Copy post"}>
                      {copied ? (
                        <Check className="w-4 h-4 text-green-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                    {isEditing ? (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isAiEditing}
                          aria-label="Cancel editing"
                          onClick={() => {
                            setIsEditing(false);
                            setEditedPost("");
                          }}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            const newPosts = [...posts];
                            newPosts[selectedPost] = editedPost;
                            setPosts(newPosts);
                            setIsEditing(false);
                          }}
                          disabled={isAiEditing}
                        >
                          <Check className="w-4 h-4 mr-1" />
                          Save
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isAiEditing}
                        onClick={() => {
                          setEditedPost(posts[selectedPost]);
                          setIsEditing(true);
                        }}
                      >
                        <Pencil className="w-4 h-4 mr-1" />
                        Edit
                      </Button>
                    )}
                  </div>

          </>}
          </div>
            {step === 4 && selectedPost !== null && <div className="flex flex-wrap items-center gap-2" aria-label="Repurpose draft actions">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                />
              
              <Popover>
                <PopoverTrigger asChild><Button size="sm" variant="outline"><Image className="h-4 w-4" />Add media</Button></PopoverTrigger>
                <PopoverContent align="start" aria-label="Add media options" className="w-80 max-w-[calc(100vw-2rem)] max-h-[70dvh] overflow-y-auto space-y-3"><h3 className="text-sm font-semibold">Add media</h3>
{hasImageApiKey && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      const currentPost = getCurrentPost();
                      if (!currentPost || !currentPost.trim()) {
                        setToast({ message: "Add some text to your post first before generating an image.", type: "error" });
                        return;
                      }
                      setShowImageModal(true);
                    }}
                  >
                    <Sparkles className="w-4 h-4 mr-2 text-slate-500 dark:text-slate-400" />
                    Generate AI Image
                    {!hasImageAccess && (
                      <span className="ml-2 text-xs text-amber-600 flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        Pro
                      </span>
                    )}
                  </Button>
                )}

                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Image className="w-4 h-4 mr-2" />
                  Upload an image
                </Button>
                </PopoverContent>
              </Popover>
              <Popover>
                <PopoverTrigger asChild><Button size="sm" variant="outline" disabled={isAiEditing}><RefreshCw className="h-4 w-4" />Start over</Button></PopoverTrigger>
                <PopoverContent align="start" aria-label="Start over options" className="w-80 max-w-[calc(100vw-2rem)] max-h-[70dvh] overflow-y-auto space-y-3"><h3 className="text-sm font-semibold">Start over</h3>
<Button variant="outline" className="w-full" onClick={() => { setIsEditing(false); setEditedPost(""); setStep(3); }}>
                  Pick another version
                </Button>
                <Button variant="outline" className="w-full" onClick={() => { setIsEditing(false); setEditedPost(""); setStep(1); }}>
                  Start again
                </Button>
                </PopoverContent>
              </Popover>
            </div>}
          <StepRail steps={steps} current={step} className="!pb-0" />
          {step > 1 && contentData && <p className="flex min-w-0 items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground"><Globe className="h-3.5 w-3.5 shrink-0" /><span className="truncate" title={url}>Source: {contentData.title || url}</span></p>}
        </CardHeader>
        <CardContent className="space-y-4 !p-4 sm:!p-5">


      {/* Warning Message */}
      {warning && (
        <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 text-sm flex items-start gap-2">
          <Info className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{warning}</span>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div role="alert" className="p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm flex items-start gap-2">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <span>{error}</span>
            {detectedSource === "youtube" && !manualTranscript.trim() && error.toLowerCase().includes("transcript") && (
              <button
                type="button"
                onClick={() => setShowManualTranscript(true)}
                className="ml-1 underline hover:no-underline font-medium"
              >
                Paste it manually
              </button>
            )}
          </div>
        </div>
      )}

      {/* Step 1: Paste a URL */}
      {step === 1 && (
        <Card className="border-0 bg-transparent shadow-none">
          <CardHeader className="!p-0">
            <CardTitle>Paste a link</CardTitle>
            <CardDescription>
              Reddit, YouTube, a blog or any web page. We work out which it is.
            </CardDescription>
          </CardHeader>
          <CardContent className="!p-0 mt-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 space-y-2">
                <label htmlFor="repurpose-source-url" className="block text-xs font-medium text-muted-foreground">Source URL</label>
                <Input
                  id="repurpose-source-url"
                  aria-label="Source URL"
                  type="url"
                  inputMode="url"
                  placeholder="https://example.com/article"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && detectedSource && !isLoading) {
                      handleExtractContent();
                    }
                  }}
                  className="w-full"
                />
                {/* Detected source badge */}
                {detectedSource && url.trim() && (
                  <div className="flex items-center gap-2">
                    {(() => {
                      const info =
                        sourceLabels[detectedSource] ?? sourceLabels.webpage;
                      const Icon = info.icon;
                      return (
                        <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border", info.color)}>
                          <Icon className="w-3.5 h-3.5" />
                          Detected: {info.label}
                        </span>
                      );
                    })()}
                  </div>
                )}

                {/* Manual YouTube transcript toggle */}
                {detectedSource === "youtube" && url.trim() && (
                  <div className="mt-1">
                    <button
                      type="button"
                      onClick={() => setShowManualTranscript(!showManualTranscript)}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-foreground transition-colors"
                    >
                      <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", showManualTranscript && "rotate-180")} />
                      Paste transcript manually
                    </button>
                    {showManualTranscript && (
                      <textarea
                        aria-label="YouTube transcript"
                        value={manualTranscript}
                        onChange={(e) => setManualTranscript(e.target.value)}
                        placeholder={'On YouTube: click "..." under the video, then "Show transcript", copy all the text and paste it here'}
                        className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-slate-500 dark:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 min-h-30 resize-y"
                      />
                    )}
                  </div>
                )}
              </div>
              <Button
                onClick={handleExtractContent}
                disabled={!detectedSource || isLoading}
                className="h-11 px-6 shrink-0 sm:mt-6"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Reading source…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 mr-2" />
                    Read source
                  </>
                )}
              </Button>
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Object.entries(sourceLabels).map(([key, info]) => {
                const Icon = info.icon;
                return (
                  <div key={key} className="flex items-center gap-2 rounded-xl border border-border bg-muted/20 p-3 text-xs">
                    <Icon className="h-4 w-4 shrink-0 text-primary" />
                    <span className="text-slate-500 dark:text-slate-400">{info.label}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Pick a hook */}
      {step === 2 && hooks.length > 0 && (
        <Card className="border-0 bg-transparent shadow-none">
          <CardHeader className="!p-0">
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-slate-500 dark:text-slate-400" />
              Pick a hook
            </CardTitle>
            <CardDescription>
              Select the hook that will grab attention
              {contentData && (
                <span className="ml-2">
                  {(() => {
                    // A source the map does not know about used to throw on
                    // .icon and white-screen the whole page, for a decorative
                    // pill. It falls back to the generic web label instead.
                    const info =
                      sourceLabels[contentData.source] ?? sourceLabels.webpage;
                    const Icon = info.icon;
                    return (
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ml-1", info.color)}>
                        <Icon className="w-3 h-3" />
                        {contentData.title ? contentData.title.substring(0, 60) + (contentData.title.length > 60 ? "..." : "") : info.label}
                      </span>
                    );
                  })()}
                </span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="!p-0 mt-4">
            <div className="space-y-3">
              {/* Same treatment as the generator's idea list: a hover border
                  alone was easy to read as a selection, especially next to a
                  disabled primary button. */}
              {hooks.map((hook, index) => {
                const picked = selectedHook === index;
                return (
                  <button
                    key={index}
                    onClick={() => setSelectedHook(index)}
                    aria-pressed={picked}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors",
                      picked
                        ? "border-primary bg-primary/10"
                        : "border-border hover:border-slate-300 dark:hover:border-white/20"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-medium",
                        picked
                          ? "bg-primary text-primary-foreground"
                          : "bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400"
                      )}
                    >
                      {picked ? <Check className="h-3.5 w-3.5" /> : index + 1}
                    </span>
                    <span className="whitespace-pre-line text-[15px] leading-relaxed text-slate-900 dark:text-white">
                      {hook}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center">
              <Button
                onClick={handleGeneratePosts}
                disabled={selectedHook === null || isLoading}
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Wand2 className="mr-2 h-4 w-4" />
                    Write 3 posts
                  </>
                )}
              </Button>
              <Button variant="ghost" onClick={() => setStep(1)}>
                Back
              </Button>
              {selectedHook === null && !isLoading && (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Pick a hook to carry on.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Pick a post */}
      {step === 3 && posts.length > 0 && <section className="space-y-4" aria-label="Choose a draft"><div><h2 className="text-base font-semibold">Pick a draft</h2><p className="mt-1 text-xs text-muted-foreground">{posts.length} versions of the same idea. Select one, then edit it in the next step.</p></div><div className="grid items-stretch gap-3 xl:grid-cols-3">{posts.map((post, index) => <button key={index} type="button" aria-pressed={selectedPost === index} onClick={() => { setSelectedPost(index); setIsEditing(false); setEditedPost(""); }} className={cn("flex min-w-0 flex-col rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary", selectedPost === index ? "border-primary bg-primary/10" : "border-border hover:border-primary/50")}><span className="mb-3 flex w-full items-center justify-between text-xs font-medium text-muted-foreground">Version {index + 1}{selectedPost === index && <Check className="h-4 w-4 text-primary" />}</span><span className="max-h-64 w-full flex-1 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed">{post}</span><span className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">{post.length} characters</span></button>)}</div><div className="flex flex-wrap items-center gap-3 border-t border-border pt-4"><Button onClick={() => setStep(4)} disabled={selectedPost === null}>Edit selected draft<ArrowRight className="h-4 w-4" /></Button><Button variant="ghost" onClick={() => setStep(2)}>Back to hooks</Button></div></section>}

      {/* Final draft and all editing controls share the same workspace card. */}
      {step === 4 && selectedPost !== null && (
        <section className="space-y-4" aria-label="Repurposed draft">
          <div role="status" aria-live="polite" aria-atomic="true">
            {(isAiEditing || aiEditStatus) && <p className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2 text-sm text-primary">{isAiEditing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{isAiEditing ? "Updating draft…" : aiEditStatus}</p>}
          </div>

                {isEditing ? (
                  <PostEditor
                    value={editedPost}
                    onChange={setEditedPost}
                    placeholder="Edit your post..."
                    minHeight="min-h-64"
                    showImageButton={true}
                    showVideoButton={true}
                    showCarouselButton={hasCarouselAccess}
                    attachedImage={attachedImage}
                    onImageChange={setAttachedImage}
                    onError={showToast}
                  />
                ) : (
                  <div className="rounded-xl border border-border bg-background px-4 py-5 sm:px-6">
                    <div className="mx-auto max-w-3xl whitespace-pre-wrap break-words text-[15px] leading-7 text-foreground">
                      {posts[selectedPost]}
                    </div>
                  </div>
                )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>{getCurrentPost().length} / 3000 characters</span><span>Review and edit before publishing</span></div>
          {!isEditing && attachedImage?.preview && <section className="rounded-xl border border-border bg-muted/20 p-3" aria-label="Attached image"><div className="mb-3 flex items-center justify-between gap-3"><h3 className="flex items-center gap-2 text-sm font-medium"><Image className="h-4 w-4 text-muted-foreground" />Attached image</h3><Button variant="ghost" size="icon-sm" aria-label="Remove attached image" onClick={() => setAttachedImage(null)}><X className="h-4 w-4" /></Button></div><div className="mx-auto flex h-40 w-full max-w-xs items-center justify-center overflow-hidden rounded-lg border border-border bg-background"><img src={attachedImage.preview} alt="Attached image" className="max-h-full max-w-full object-contain" /></div></section>}
          <section className="border-t border-border pt-4" aria-labelledby="repurpose-quick-actions"><h3 id="repurpose-quick-actions" className="mb-3 flex items-center gap-2 text-sm font-medium"><Wand2 className="h-4 w-4 text-muted-foreground" />Quick actions</h3>
<div className="flex flex-wrap gap-2">
                  {/* value is the string /api/ai/edit-post's instructionMap
                      matches on, so it stays; only the label is ours. */}
                  {[
                    { value: "Make Shorter", label: "Shorter" },
                    { value: "Add Emojis", label: "Add emojis" },
                    { value: "Add Hashtags", label: "Add hashtags" },
                    { value: "Stronger Hook", label: "Stronger hook" },
                    { value: "Add CTA", label: "Better ending" },
                    { value: "More Casual", label: "More casual" },
                  ].map((action) => (
                    <Button
                      key={action.value}
                      variant="outline"
                      size="sm"
                      onClick={() => handleAiEdit(action.value)}
                      disabled={isAiEditing}
                      aria-busy={isAiEditing && activeAiInstruction === action.value}
                      className={cn(isAiEditing && activeAiInstruction === action.value && "border-primary bg-primary/10 text-primary disabled:opacity-100")}
                    >
                      {isAiEditing && activeAiInstruction === action.value && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                      {action.label}
                    </Button>
                  ))}
                </div>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    aria-label="AI rewrite instruction"
                    placeholder="Tell it what to change"
                    value={customAiInstruction}
                    onChange={(e) => setCustomAiInstruction(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && customAiInstruction.trim()) {
                        handleAiEdit(customAiInstruction);
                      }
                    }}
                    disabled={isAiEditing}
                    className="flex-1"
                  />
                  <Button
                    size="sm"
                    onClick={() => handleAiEdit(customAiInstruction)}
                    disabled={isAiEditing || !customAiInstruction.trim()}
                    aria-label="Apply AI changes"
                  >
                    {isAiEditing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                    Apply
                  </Button>
                </div>
          </section>
          <details className="rounded-xl border border-border p-3"><summary className="cursor-pointer text-sm font-medium">First comment (optional)</summary><div className="mt-3">
{/* First Comment */}
            {getCurrentPost().trim() && (
              <FirstComment
                value={firstComment}
                onChange={setFirstComment}
                postContent={getCurrentPost()}
                onError={showToast}
                hasAccess={true}
              />
            )}
          </div></details>
        </section>
      )}
      {step === 4 && selectedPost !== null && <div className="flex justify-end border-t border-border pt-4" aria-label="Publishing actions"><Popover>
                <PopoverTrigger asChild><Button variant="default" className="w-full sm:w-auto"><Send className="h-4 w-4" />Publish</Button></PopoverTrigger>
                <PopoverContent side="top" align="end" aria-label="Publish options" className="w-80 max-w-[calc(100vw-2rem)] max-h-[70dvh] overflow-y-auto space-y-3"><h3 className="text-sm font-semibold">Publish</h3><PublishingDestinationPicker value={publishingDestination} onChange={setPublishingDestination} disabled={isPublishing || isSaving} />
{isVideoMedia(attachedImage) && (
                  <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-sm">
                    Videos are too large to be stored by CIT. Posts with videos must be published immediately.
                  </div>
                )}
                <Button
                  className="w-full"
                  size="lg"
                  onClick={handlePublish}
                  disabled={isPublishing || isAiEditing || !getCurrentPost().trim()}
                >
                  {isPublishing ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 mr-2" />
                  )}
                  {isPublishing ? "Publishing..." : "Publish to LinkedIn"}
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setShowScheduler(!showScheduler)}
                  disabled={isVideoMedia(attachedImage)}
                >
                  <Calendar className="w-4 h-4 mr-2" />
                  Schedule it
                </Button>
                {showScheduler && (
                  <div className="p-3 rounded-lg bg-accent/50 space-y-2">
                    <Input
                      aria-label="Publish date"
                      type="date"
                      className="w-full"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      min={new Date().toISOString().split("T")[0]}
                    />
                    <Input
                      aria-label="Publish time"
                      type="time"
                      className="w-full"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                    />
                    <Button
                      size="sm"
                      className="w-full"
                      onClick={handleSchedulePost}
                      disabled={isSaving || !scheduleDate || !scheduleTime}
                    >
                      {isSaving ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Calendar className="w-4 h-4 mr-2" />
                      )}
                      {isSaving ? "Scheduling..." : "Schedule Post"}
                    </Button>
                  </div>
                )}
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={handleSaveAsDraft}
                  disabled={isSaving || isAiEditing || !getCurrentPost().trim() || isVideoMedia(attachedImage)}
                >
                  {isSaving ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 mr-2" />
                  )}
                  {isSaving ? "Saving..." : "Save as Draft"}
                </Button>
                </PopoverContent>
              </Popover></div>}
      </CardContent>
      </Card>
      {step === 4 && selectedPost !== null && <ImageGeneratorModal open={showImageModal} onOpenChange={setShowImageModal} postContent={getCurrentPost()} postTopic={hooks[selectedHook ?? 0]} userPlan={userPlan} hasImageApiKey={hasImageApiKey} hasTextApiKey={hasApiKey ?? false} onImageGenerated={setAttachedImage} />}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-4 fade-in duration-300">
          <div className={cn(
            "px-6 py-3 rounded-lg shadow-lg flex items-center gap-3",
            toast.type === "success" ? "bg-green-600 text-white" : "bg-red-600 text-white"
          )}>
            {toast.type === "success" ? (
              <Check className="w-5 h-5" />
            ) : (
              <X className="w-5 h-5" />
            )}
            <span className="font-medium">{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ContentRepurposingPage() {
  return (
      <ContentRepurposingContent />
  );
}
