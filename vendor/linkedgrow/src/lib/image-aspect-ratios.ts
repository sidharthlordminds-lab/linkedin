export const imageAspectRatios = {
  "1:1": { label: "Square", width: 1024, height: 1024 },
  "4:5": { label: "Portrait", width: 1024, height: 1280 },
  "16:9": { label: "Landscape", width: 1536, height: 864 },
  "9:16": { label: "Tall", width: 864, height: 1536 },
  "3:2": { label: "Wide photo", width: 1536, height: 1024 },
  "2:3": { label: "Portrait photo", width: 1024, height: 1536 },
} as const;

export type ImageAspectRatio = keyof typeof imageAspectRatios;

export function isImageAspectRatio(value: unknown): value is ImageAspectRatio {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(imageAspectRatios, value);
}

export function openAIImageSize(ratio: ImageAspectRatio): string {
  const { width, height } = imageAspectRatios[ratio];
  return width === height ? "1024x1024" : width > height ? "1536x1024" : "1024x1536";
}
