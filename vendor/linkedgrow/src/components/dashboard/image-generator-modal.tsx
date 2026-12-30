"use client";

import { ImageAspectRatioPicker } from "./image-aspect-ratio-picker";
import type { ImageAspectRatio } from "@/lib/image-aspect-ratios";
import { imageStyles, type ImageStyle } from "@/lib/image-styles";
import { CLOUDFLARE_PROMPT_LIMIT, shortenCloudflarePrompt } from "@/lib/cloudflare-image";
import { uploadFileToStorage } from "@/lib/upload-client";
import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Image,
  Sparkles,
  RefreshCw,
  Download,
  Check,
  Wand2, Camera, Workflow, Network, ChartColumn, Columns2, Box, Shapes, Pencil,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { PlanId, canAccessFeature, UPGRADE_PATH } from "@/lib/plans";

const styleIcons = { photo: Camera, workflow: Workflow, architecture: Network, infographic: ChartColumn,
  comparison: Columns2, threeD: Box, minimal: Shapes, custom: Pencil };
type Choice = ImageStyle | "custom";
const choices = { ...imageStyles, custom: { label: "Custom Prompt", hint: "Write your own" } };
const stylePreview = (choice: Choice) => `/dashboard/image-style-previews/${choice}.${choice === "photo" || choice === "threeD" ? "webp" : "svg"}`;

interface ImageGeneratorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  postContent: string;
  postTopic?: string;
  userPlan?: PlanId;
  hasImageApiKey?: boolean;
  hasTextApiKey?: boolean;
  userEmail?: string;
  onImageGenerated?: (imageData: { base64: string; mimeType: string; preview: string; storageUrl: string; storageKey: string }) => void;
}

export function ImageGeneratorModal({
  open,
  onOpenChange,
  postContent,
  userPlan = "free",
  hasImageApiKey = false,
  hasTextApiKey = false,
  userEmail = "",
  onImageGenerated,
}: ImageGeneratorModalProps) {
  const [step, setStep] = useState<"loading" | "prompt" | "generating" | "result">("loading");
  const [style, setStyle] = useState<Choice | null>(null);
  const [showStyles, setShowStyles] = useState(true);
  const drafts = useRef<Record<string, string>>({});
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>("16:9");
  const aspectRatioRef = useRef(aspectRatio);
  aspectRatioRef.current = aspectRatio;
  const canDraft = Boolean(postContent.trim() && hasTextApiKey);
  const [prompt, setPrompt] = useState("");
  const [cloudflare, setCloudflare] = useState(false);
  const length = Array.from(prompt.trim()).length;
  const overLimit = cloudflare && length > CLOUDFLARE_PROMPT_LIMIT;
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [generatedFilename, setGeneratedFilename] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [isGeneratingPrompt, setIsGeneratingPrompt] = useState(false);

  // Check if user has access to image generation
  const hasAccess = true;

  const abortControllerRef = useRef<AbortController | null>(null);

  // Store postContent in a ref so the async function always has the latest value
  const postContentRef = useRef(postContent);
  postContentRef.current = postContent;

  const generateImagePrompt = useCallback(async (choice: ImageStyle, ratio: ImageAspectRatio = aspectRatioRef.current) => {
    // Cancel any previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setStep("loading");
    setIsGeneratingPrompt(true);
    setError(null);

    try {
      const response = await fetch("/api/ai/generate-image-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postContent: postContentRef.current, style: choice, aspectRatio: ratio }),
        signal: controller.signal,
      });

      const data = await response.json();

      if (controller.signal.aborted) return;

      if (!response.ok) {
        throw new Error(data.error || "Failed to generate image prompt");
      }

      if (!data.prompt || !data.prompt.trim()) {
        throw new Error("AI returned an empty prompt. Please try again.");
      }

      setCloudflare(data.imageProvider === "cloudflare");
      setPrompt(data.prompt);
      setStep("prompt");
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : "Failed to generate prompt");
      setStep("prompt");
    } finally {
      if (!controller.signal.aborted) setIsGeneratingPrompt(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    drafts.current = {};
    setStyle(canDraft ? null : "custom");
    setShowStyles(true);
    setPrompt("");
    setGeneratedImage(null);
    setError(null);
    setStep("prompt");
    setIsGeneratingPrompt(false);
    setCloudflare(false);
    const settings = new AbortController();
    fetch("/api/user/settings", { signal: settings.signal })
      .then(r => r.json()).then(data => {
        if (!settings.signal.aborted) setCloudflare(data.imageProvider === "cloudflare");
      }).catch(() => {});
    return () => {
      settings.abort();
      abortControllerRef.current?.abort();
    };
  }, [open, canDraft]);

  const chooseStyle = (choice: Choice) => {
    setShowStyles(false);
    if (style === choice) return;
    abortControllerRef.current?.abort();
    if (style && step === "prompt") drafts.current[`${style}:${aspectRatio}`] = prompt;
    setStyle(choice);
    setError(null);
    setIsGeneratingPrompt(false);
    const draft = drafts.current[`${choice}:${aspectRatio}`];
    setPrompt(draft ?? "");
    setStep("prompt");
    if (choice !== "custom" && draft === undefined) void generateImagePrompt(choice);
  };

  const chooseAspectRatio = (ratio: ImageAspectRatio) => {
    if (style && step === "prompt") drafts.current[`${style}:${aspectRatio}`] = prompt;
    setAspectRatio(ratio);
    setError(null);
    if (style && style !== "custom" && canDraft) {
      const draft = drafts.current[`${style}:${ratio}`];
      if (draft !== undefined) setPrompt(draft);
      else void generateImagePrompt(style, ratio);
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || overLimit) return;

    setStep("generating");
    setError(null);

    try {
      const response = await fetch("/api/ai/generate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim(), postContent, aspectRatio }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to generate image");
      }

      setGeneratedImage(data.imageUrl);
      setGeneratedFilename(data.filename || "image.webp");
      setStep("result");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate image");
      setStep("prompt");
    }
  };

  const [isUploading, setIsUploading] = useState(false);

  const handleUseImage = async () => {
    if (!generatedImage || !onImageGenerated) {
      onOpenChange(false);
      return;
    }

    // Extract base64 and mime type from data URL
    const match = generatedImage.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      onOpenChange(false);
      return;
    }

    const mimeType = match[1];
    const base64Data = match[2];

    setIsUploading(true);
    try {
      // Convert base64 to blob for the upload
      const byteCharacters = atob(base64Data);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: mimeType });

      const filename = generatedFilename || `ai-image-${Date.now().toString(36)}.webp`;
      const stored = await uploadFileToStorage(blob, filename, mimeType, "image to storage");

      onImageGenerated({
        base64: base64Data,
        mimeType: stored.mimeType,
        preview: generatedImage,
        storageUrl: stored.publicUrl,
        storageKey: stored.key,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload image");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownload = () => {
    if (!generatedImage) return;

    const link = document.createElement("a");
    link.href = generatedImage;
    link.download = generatedFilename || `linkedin-image-${Date.now().toString(36)}.webp`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRegenerate = () => {
    setStep("prompt");
    setGeneratedImage(null);
  };

  const handleRegeneratePrompt = () => {
    if (style && style !== "custom") void generateImagePrompt(style);
  };

  // No Image API key connected
  if (!hasImageApiKey) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md z-200" overlayClassName="z-200">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Image className="w-5 h-5 text-cyan-600" />
              AI Image Generation
            </DialogTitle>
          </DialogHeader>
          <div className="text-center py-6">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mb-4">
              <AlertCircle className="w-8 h-8 text-amber-600" />
            </div>
            <h3 className="font-semibold mb-2">Add your image key first</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
              Images run on a separate key from the text models. Add one under Settings, AI keys.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Works with Google (Nano Banana), OpenAI (GPT Image) and Replicate (FLUX).
            </p>
            <Button onClick={() => window.location.href = "/dashboard/settings/ai-api"}>
              <Sparkles className="w-4 h-4 mr-2" />
              Connect a key
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  // No access to feature
  if (!hasAccess) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md z-200" overlayClassName="z-200">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Image className="w-5 h-5 text-cyan-600" />
              AI Image Generation
            </DialogTitle>
          </DialogHeader>
          <div className="text-center py-6">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-100 dark:bg-cyan-900/30 flex items-center justify-center mb-4">
              <Image className="w-8 h-8 text-cyan-600" />
            </div>
            <h3 className="font-semibold mb-2">Pro Feature</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
              AI image generation is available on the Pro plan and above. Upgrade to create stunning visuals for your LinkedIn posts.
            </p>
            <a href={UPGRADE_PATH}>
              <Button variant="linkedin">
                Upgrade to Pro
              </Button>
            </a>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto z-200" overlayClassName="z-200">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Image className="w-5 h-5 text-cyan-600" />
            Generate AI Image
          </DialogTitle>
          <DialogDescription>
            Choose a style to draft a prompt from your post, or write your own.
          </DialogDescription>
        </DialogHeader>

        {(step === "prompt" || step === "loading") && (
          <ImageAspectRatioPicker value={aspectRatio} onChange={chooseAspectRatio} disabled={step === "loading"} />
        )}

        {(step === "prompt" || step === "loading") && canDraft && (
          <fieldset>
            <legend className="text-sm font-medium mb-2">Image style</legend>
            {showStyles || !style ? <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(Object.keys(choices) as Choice[]).map(key => {
                const Icon = styleIcons[key];
                return (
                  <button key={key} type="button" aria-pressed={style === key}
                    onClick={() => chooseStyle(key)}
                    aria-describedby="image-style-examples-note"
                    className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-background text-left transition-colors hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-pressed:border-primary aria-pressed:bg-primary/10">
                    <img src={stylePreview(key)} alt={key === "custom" ? "Custom prompt illustration" : `${choices[key].label} style example`} width={640} height={360} className="aspect-video w-full object-cover" />
                    <span className="flex flex-1 flex-col p-3"><span className="flex items-start justify-between gap-2"><span className="text-xs font-semibold">{choices[key].label}</span><Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" /></span><span className="mt-1 block text-xs text-muted-foreground">{choices[key].hint}</span></span>
                  </button>
                );
              })}
            </div>
            <p id="image-style-examples-note" className="mt-3 text-xs text-muted-foreground">Style examples only. Your post, prompt and image provider determine the final image.</p>
            </> : <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3"><img src={stylePreview(style)} alt="" width={80} height={45} className="h-11 w-20 rounded-md object-cover" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{choices[style].label}</p><p className="text-xs text-muted-foreground">{choices[style].hint}</p></div><Button type="button" variant="outline" size="sm" onClick={() => setShowStyles(true)}>Change style</Button></div>}
          </fieldset>
        )}

        {/* Loading Step - Generating Prompt */}
        {step === "loading" && (
          <div className="text-center py-12">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-linear-to-br from-cyan-500 to-blue-600 flex items-center justify-center mb-6 animate-pulse">
              <Sparkles className="w-10 h-10 text-white" />
            </div>
            <div className="flex items-center justify-center gap-2 mb-3">
              <Loader2 className="w-5 h-5 animate-spin text-cyan-600" />
              <span className="font-medium">Analyzing your post...</span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Preparing your {style ? choices[style].label : "image"} prompt…
            </p>
          </div>
        )}

        {/* Prompt Step */}
        {step === "prompt" && style && (
          <div className="space-y-4">
            {!hasTextApiKey && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-sm text-amber-700 dark:text-amber-300">
                <strong>Tip:</strong> Add a Text AI API key in{" "}
                <a href="/dashboard/settings/ai-api" className="underline font-medium hover:text-amber-800 dark:hover:text-amber-200">
                  Settings &gt; AI API
                </a>{" "}
                to auto-generate detailed image prompts from your post content.
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium">Image Prompt</label>
                {style !== "custom" && hasTextApiKey && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleRegeneratePrompt}
                    disabled={isGeneratingPrompt}
                    className="text-xs h-7"
                  >
                    {isGeneratingPrompt ? (
                      <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3 mr-1" />
                    )}
                    Regenerate Prompt
                  </Button>
                )}
              </div>
              <Textarea
                value={prompt}
                onChange={(e) => { setPrompt(e.target.value); setError(null); }}
                aria-invalid={overLimit}
                placeholder={style !== "custom" && hasTextApiKey
                  ? "Edit the prompt or describe your image..."
                  : "Describe the image you want to generate. Be specific about the scene, lighting, composition, and style..."
                }
                className="min-h-[130px] max-h-[220px] text-sm"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                {cloudflare ? (
                  <span aria-live="polite">
                    {length.toLocaleString("en-US")} / 2,048 characters
                    {overLimit && (
                      <button type="button" className="ml-3 font-medium underline"
                        onClick={() => { setPrompt(shortenCloudflarePrompt(prompt)); setError(null); }}>
                        Trim to Cloudflare limit
                      </button>
                    )}
                  </span>
                ) : "Edit the description before generating your image."}
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => onOpenChange(false)} className="flex-1">
                Cancel
              </Button>
              <Button
                onClick={handleGenerate}
                disabled={!prompt.trim() || overLimit}
                className="flex-1 bg-cyan-600 hover:bg-cyan-700"
              >
                <Wand2 className="w-4 h-4 mr-2" />
                Generate Image
              </Button>
            </div>

            <p className="text-xs text-center text-slate-500 dark:text-slate-400">
              Uses your configured image provider and its available quota.
            </p>
          </div>
        )}

        {/* Generating Step */}
        {step === "generating" && (
          <div className="text-center py-12">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-linear-to-br from-cyan-500 to-blue-500 flex items-center justify-center mb-6 animate-pulse">
              <Image className="w-10 h-10 text-white" />
            </div>
            <div className="flex items-center justify-center gap-2 mb-3">
              <RefreshCw className="w-5 h-5 animate-spin text-cyan-600" />
              <span className="font-medium">Generating your image...</span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              This usually takes 10-30 seconds depending on your AI provider
            </p>
          </div>
        )}

        {/* Result Step */}
        {step === "result" && generatedImage && (
          <div className="space-y-4">
            <div className="rounded-xl overflow-hidden border border-border bg-accent/30">
              <img
                src={generatedImage}
                alt="Generated image"
                className="w-full h-auto max-h-[400px] object-contain"
              />
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={handleRegenerate} className="flex-1">
                <RefreshCw className="w-4 h-4 mr-2" />
                Regenerate
              </Button>
              <Button variant="outline" onClick={handleDownload}>
                <Download className="w-4 h-4" />
              </Button>
              <Button onClick={handleUseImage} disabled={isUploading} className="flex-1 bg-green-600 hover:bg-green-700">
                {isUploading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Check className="w-4 h-4 mr-2" />
                )}
                {isUploading ? "Saving..." : "Use This Image"}
              </Button>
            </div>

            <p className="text-xs text-center text-slate-500 dark:text-slate-400">
              Image will be automatically attached to your LinkedIn post
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
