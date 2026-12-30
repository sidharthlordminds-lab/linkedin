"use client";

import { useId } from "react";
import { imageAspectRatios, isImageAspectRatio, type ImageAspectRatio } from "@/lib/image-aspect-ratios";

export function ImageAspectRatioPicker({ value, onChange, disabled = false }: {
  value: ImageAspectRatio;
  onChange: (ratio: ImageAspectRatio) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const { width, height } = imageAspectRatios[value];
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">Aspect ratio</label>
      <div className="flex items-center gap-3">
        <select id={id} value={value} disabled={disabled}
          onChange={event => { if (isImageAspectRatio(event.target.value)) onChange(event.target.value); }}
          aria-describedby={`${id}-note`}
          className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">
          {Object.entries(imageAspectRatios).map(([ratio, details]) => (
            <option key={ratio} value={ratio}>{details.label} · {ratio}</option>
          ))}
        </select>
        <span aria-hidden="true" className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/30">
          <span className="rounded-sm border-2 border-primary bg-primary/10" style={{ width: 28 * Math.min(width / height, 1), height: 28 * Math.min(height / width, 1) }} />
        </span>
      </div>
      <p id={`${id}-note`} className="text-xs text-muted-foreground">Some providers use fixed sizes. CIT adds padding when needed to keep the whole image.</p>
    </div>
  );
}
