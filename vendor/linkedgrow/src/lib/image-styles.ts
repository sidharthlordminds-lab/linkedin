import type { ImageAspectRatio } from "./image-aspect-ratios";

export const imageStyles = {
  photo: {
    label: "Realistic Image",
    hint: "A real-world scene",
    direction: "Editorial photograph. Show one natural, believable moment with a clear subject, realistic lighting, and carefully framed surroundings.",
  },
  workflow: {
    label: "Workflow Diagram",
    hint: "Steps and arrows",
    direction: "Flat workflow diagram. Extract the actual steps in order. Lay out 3 to 5 distinct icons from left to right, linked by one continuous path with clear directional arrows. Highlight the start and outcome. No photographic background.",
  },
  architecture: {
    label: "Architecture Diagram",
    hint: "Systems and connections",
    direction: "Technical architecture diagram. Represent components as distinct blocks grouped by layer. Connect only the relationships described in the post, showing data direction and emphasizing the key path. Use consistent symbols and generous spacing.",
  },
  infographic: {
    label: "Infographic",
    hint: "Facts and comparisons",
    direction: "Editorial infographic with one focal fact, 2 to 4 supporting visual callouts and a clear reading order. Use only figures and comparisons explicitly in the post. Do not invent statistics or draw misleading chart scales.",
  },
  comparison: {
    label: "Before vs After",
    hint: "Problem and outcome",
    direction: "Split-screen comparison. Depict the problem on the left and the improvement on the right. Repeat the same subject and framing, using contrast and color to make the difference immediately visible.",
  },
  threeD: {
    label: "3D Illustration",
    hint: "Depth and texture",
    direction: "A sculptural 3D render with tactile materials, isometric perspective, dimensional depth, soft shadows and one striking visual metaphor.",
  },
  minimal: {
    label: "Minimalist Illustration",
    hint: "One simple idea",
    direction: "Minimal vector illustration. Communicate the central idea with one bold visual metaphor, simple geometric shapes, two accent colors and generous negative space.",
  },
} as const;

export type ImageStyle = keyof typeof imageStyles;

export function isImageStyle(value: unknown): value is ImageStyle {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(imageStyles, value);
}

export function imageInstructions(style: ImageStyle, aspectRatio: ImageAspectRatio = "16:9"): string {
  return `Write one ${aspectRatio} image prompt for a LinkedIn post. Start with the requested visual style.
${imageStyles[style].direction}
Use the post only as source material. Preserve its main idea. Specify composition, color and the subject clearly.
Keep the composition legible on a phone. Use icons instead of long text. Only include essential short labels
when a diagram or infographic needs them. Avoid logos, watermarks and invented claims.
Aim for 80-140 words, under 1,500 characters. Return only the image prompt.`;
}
