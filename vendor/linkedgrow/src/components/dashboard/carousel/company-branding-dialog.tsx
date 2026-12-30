"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Mail, Phone, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CarouselBranding } from "@/lib/carousel-branding";
import { readCarouselBranding } from "@/lib/carousel-branding";

type Props = {
  open: boolean; onOpenChange: (open: boolean) => void; slideJSON: string; slideCount: number;
  onApply: (values: CarouselBranding, allSlides: boolean) => Promise<void>;
};

export function CompanyBrandingDialog({ open, onOpenChange, slideJSON, slideCount, onApply }: Props) {
  const [values, setValues] = useState<CarouselBranding>({ logo: "", email: "", phone: "", color: "#111111" });
  const [allSlides, setAllSlides] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => { if (open) { setValues(readCarouselBranding(slideJSON)); setError(""); setAllSlides(true); } }, [open, slideJSON]);

  async function upload(file?: File) {
    if (!file) return;
    setError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) { setError("Choose a PNG, JPEG or WebP image smaller than 5 MB."); return; }
    setReading(true);
    try {
      const bitmap = await createImageBitmap(file);
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error();
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const logo = canvas.toDataURL("image/png");
        if (openRef.current) setValues(current => ({ ...current, logo }));
      } finally { bitmap.close(); }
    } catch { if (openRef.current) setError("This image could not be opened. Please choose another file."); }
    finally { setReading(false); if (input.current) input.current.value = ""; }
  }

  async function apply(remove = false) {
    setError(""); setBusy(true);
    try {
      await onApply(remove ? { logo: "", email: "", phone: "", color: values.color } : values, allSlides);
      onOpenChange(false);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not apply branding. Please try again."); }
    finally { setBusy(false); }
  }

  return <Dialog open={open} onOpenChange={value => { if (!busy && !reading) onOpenChange(value); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>Company branding</DialogTitle><DialogDescription>Add your company image at the top-left and contact details at the bottom-right.</DialogDescription></DialogHeader>
    <div className="space-y-4">
      <div className="relative mx-auto aspect-[4/5] w-full max-w-48 rounded-xl border border-border bg-white text-black" aria-label="Branding placement preview">
        {values.logo ? <img src={values.logo} alt="Company logo preview" className="absolute left-3 top-3 h-8 w-16 object-contain object-left-top" /> : <span className="absolute left-3 top-3 rounded border border-dashed border-gray-300 px-2 py-2 text-[9px] text-gray-500">Company image</span>}
        <span className="absolute inset-x-5 top-1/2 -translate-y-1/2 text-center text-xs text-gray-400">Your slide content</span>
        <span className="absolute bottom-3 right-3 max-w-[80%] break-words text-right text-[8px] leading-relaxed" style={{ color: values.color }}>{values.email || values.phone ? <>{values.email}{values.email && values.phone && <br />}{values.phone}</> : "Email or phone"}</span>
      </div>
      <div className="space-y-2"><label htmlFor="company-logo-upload" className="text-sm font-medium">Company logo or image</label><input id="company-logo-upload" ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy || reading} onChange={event => void upload(event.target.files?.[0])} /><div className="flex gap-2"><Button type="button" variant="outline" size="sm" disabled={busy || reading} onClick={() => input.current?.click()}>{reading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{values.logo ? "Replace image" : "Upload image"}</Button>{values.logo && <Button type="button" variant="ghost" size="sm" disabled={busy || reading} onClick={() => setValues(current => ({ ...current, logo: "" }))}><X className="h-4 w-4" />Remove image</Button>}</div><p className="text-xs text-muted-foreground">PNG, JPEG or WebP, up to 5 MB. Transparent PNG works well.</p></div>
      <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><label htmlFor="company-brand-email" className="flex items-center gap-1.5 text-xs font-medium"><Mail className="h-3.5 w-3.5" />Email (optional)</label><Input id="company-brand-email" type="email" maxLength={100} value={values.email} disabled={busy} placeholder="hello@company.com" onChange={event => setValues(current => ({ ...current, email: event.target.value }))} /></div><div className="space-y-1.5"><label htmlFor="company-brand-phone" className="flex items-center gap-1.5 text-xs font-medium"><Phone className="h-3.5 w-3.5" />Phone (optional)</label><Input id="company-brand-phone" type="tel" maxLength={45} value={values.phone} disabled={busy} placeholder="+91 98765 43210" onChange={event => setValues(current => ({ ...current, phone: event.target.value }))} /></div></div>
      <div className="flex flex-wrap items-center justify-between gap-3"><label className="flex items-center gap-2 text-xs">Contact text color<input aria-label="Contact text color" type="color" value={values.color} disabled={busy} onChange={event => setValues(current => ({ ...current, color: event.target.value }))} className="h-8 w-10 rounded border border-border bg-transparent" /></label><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={allSlides} disabled={busy} onChange={event => setAllSlides(event.target.checked)} />Apply to all {slideCount} slides</label></div>
      <p className="text-xs text-muted-foreground">Reapplying replaces these branding elements. Other content stays in place. New slides inherit branding from the current slide, or another branded slide in this carousel. Leave room in the corners; you can move or resize the elements on the canvas.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-3"><Button type="button" variant="ghost" size="sm" disabled={busy || reading} onClick={() => void apply(true)}>Remove branding</Button><Button type="button" disabled={busy || reading || (!values.logo && !values.email.trim() && !values.phone.trim())} onClick={() => void apply()}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? "Applying…" : allSlides ? "Apply to all slides" : "Apply to this slide"}</Button></div>
    </div>
  </DialogContent></Dialog>;
}
