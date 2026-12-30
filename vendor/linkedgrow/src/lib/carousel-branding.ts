import { FabricImage, Textbox } from "fabric";

export const BRAND_LOGO_LAYER = "CIT · Company logo";
export const BRAND_CONTACT_LAYER = "CIT · Contact details";
export type CarouselBranding = { logo: string; email: string; phone: string; color: string };

/** Brand elements are regular canvas objects, so save, export and templates retain them. */
export async function createCarouselBrandObjects(values: CarouselBranding, width: number, height: number): Promise<Record<string, unknown>[]> {
  const objects: Record<string, unknown>[] = [];
  if (values.logo) {
    if (!/^data:image\/(png|jpeg|webp);base64,/i.test(values.logo)) throw new Error("Upload a PNG, JPEG or WebP company image.");
    const image = await FabricImage.fromURL(values.logo);
    const scale = Math.min(200 / image.width, 100 / image.height);
    image.set({ left: 48, top: 48, originX: "left", originY: "top", scaleX: scale, scaleY: scale });
    image.set("_layerName", BRAND_LOGO_LAYER);
    objects.push({ ...image.toObject(["_layerName"]) });
    image.dispose();
  }
  const lines = [values.email.trim(), values.phone.trim()].filter(Boolean);
  if (lines.length) {
    const text = new Textbox(lines.join("\n"), {
      left: width - 48, top: height - 48, width: Math.min(560, width - 96),
      originX: "right", originY: "bottom", textAlign: "right", fontFamily: "Arial",
      fontSize: 26, lineHeight: 1.25, fill: values.color,
    });
    text.set("_layerName", BRAND_CONTACT_LAYER);
    objects.push({ ...text.toObject(["_layerName"]) });
    text.dispose();
  }
  return objects;
}

export function applyCarouselBrandObjects(json: string, objects: Record<string, unknown>[]): string {
  const slide = json ? JSON.parse(json) : { version: "7.2.0", objects: [], background: "#ffffff" };
  if (!slide || typeof slide !== "object" || (slide.objects && !Array.isArray(slide.objects))) throw new Error("This slide could not be read. Nothing was changed.");
  const existing = (slide.objects || []).filter((object: Record<string, unknown>) => object._layerName !== BRAND_LOGO_LAYER && object._layerName !== BRAND_CONTACT_LAYER);
  return JSON.stringify({ ...slide, objects: [...existing, ...objects] });
}

/** Saved brand layers are the defaults: prefer this slide, then this carousel. */
export function newBrandedCarouselSlide(currentJSON: string, slideJSONs: string[]): string {
  for (const json of [currentJSON, ...slideJSONs]) {
    try {
      const objects = JSON.parse(json).objects;
      if (!Array.isArray(objects)) continue;
      const branding = objects.filter((object: Record<string, unknown>) => object._layerName === BRAND_LOGO_LAYER || object._layerName === BRAND_CONTACT_LAYER);
      if (branding.length) return applyCarouselBrandObjects("", branding);
    } catch { /* Skip blank slides and continue looking in this carousel. */ }
  }
  return "";
}

export function readCarouselBranding(json: string): CarouselBranding {
  const result = { logo: "", email: "", phone: "", color: "#111111" };
  try {
    const objects = JSON.parse(json).objects || [];
    const logo = objects.find((item: Record<string, unknown>) => item._layerName === BRAND_LOGO_LAYER);
    const contact = objects.find((item: Record<string, unknown>) => item._layerName === BRAND_CONTACT_LAYER);
    if (/^data:image\/(png|jpeg|webp);base64,/i.test(logo?.src || "")) result.logo = logo.src;
    if (typeof contact?.text === "string") {
      const lines = contact.text.split("\n");
      result.email = lines.find((line: string) => line.includes("@")) || "";
      result.phone = lines.filter((line: string) => !line.includes("@")).join(" ");
    }
    if (/^#[a-f\d]{6}$/i.test(contact?.fill || "")) result.color = contact.fill;
  } catch { /* Unbranded or blank slides start with empty settings. */ }
  return result;
}
