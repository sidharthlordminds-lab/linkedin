export const CLOUDFLARE_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
export const CLOUDFLARE_ACCOUNT_ID = /^[0-9a-f]{32}$/i;
export const CLOUDFLARE_PROMPT_LIMIT = 2048;

export function shortenCloudflarePrompt(prompt: string): string {
  const clean = prompt.trim();
  const chars = Array.from(clean);
  if (chars.length <= CLOUDFLARE_PROMPT_LIMIT) return clean;
  const prefix = chars.slice(0, CLOUDFLARE_PROMPT_LIMIT).join("");
  const sentence = prefix.replace(/[^.!?。！？]*$/u, "");
  if (sentence.length >= prefix.length * 0.7) return sentence;
  const words = prefix.replace(/\s+\S*$/u, "");
  return (words.length >= prefix.length * 0.7 ? words : prefix).trimEnd();
}

export async function generateWithCloudflare(
  apiKey: string,
  prompt: string,
  accountId?: string | null,
): Promise<string> {
  if (!accountId || !CLOUDFLARE_ACCOUNT_ID.test(accountId)) {
    throw new Error("Add your Cloudflare Account ID in Image AI settings.");
  }
  if (prompt.trim().length === 0 || Array.from(prompt).length > CLOUDFLARE_PROMPT_LIMIT) {
    throw new Error("Cloudflare image prompts must be between 1 and 2,048 characters.");
  }

  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CLOUDFLARE_IMAGE_MODEL}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prompt, steps: 4 }),
      redirect: "error",
      signal: AbortSignal.timeout(90_000),
    },
  );
  const data = await response.json().catch(() => null) as {
    success?: boolean;
    result?: { image?: string };
    errors?: { code?: number }[];
  } | null;

  if (response.status === 401 || response.status === 403 || response.status === 404) {
    throw new Error("Check your Cloudflare Account ID and ensure the API token has Workers AI access.");
  }
  if (data?.errors?.some(error => error.code === 3036)) {
    throw new Error("Cloudflare's daily free quota is used up. Try again after 00:00 UTC.");
  }
  if (response.status === 429) {
    throw new Error("Cloudflare is busy or rate limiting requests. Try again shortly.");
  }
  if (!response.ok || data?.success === false) {
    throw new Error(`Cloudflare image generation failed (HTTP ${response.status}).`);
  }
  if (typeof data?.result?.image !== "string" || !data.result.image) {
    throw new Error("Cloudflare did not return a generated image.");
  }
  return data.result.image;
}
