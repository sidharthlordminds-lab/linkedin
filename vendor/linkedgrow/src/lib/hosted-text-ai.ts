import { CLOUDFLARE_ACCOUNT_ID } from "./cloudflare-image";

export const HOSTED_TEXT_MODELS = {
  nvidia: "nvidia/nemotron-3-nano-30b-a3b",
  cloudflare: "@cf/google/gemma-4-26b-a4b-it",
} as const;

type HostedTextProvider = keyof typeof HOSTED_TEXT_MODELS;

export function isHostedTextProvider(provider: string): provider is HostedTextProvider {
  return provider === "nvidia" || provider === "cloudflare";
}

export async function generateHostedText(
  provider: HostedTextProvider,
  apiKey: string,
  model: string,
  prompt: string,
  cloudflareAccountId?: string | null,
  systemPrompt?: string,
): Promise<string> {
  const name = provider === "nvidia" ? "NVIDIA" : "Cloudflare";
  if (provider === "cloudflare" && !CLOUDFLARE_ACCOUNT_ID.test(cloudflareAccountId ?? "")) {
    throw new Error("Add your Cloudflare Account ID in Text AI settings.");
  }
  const endpoint = provider === "nvidia"
    ? "https://integrate.api.nvidia.com/v1/chat/completions"
    : `https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/ai/v1/chat/completions`;
  const selectedModel = model || HOSTED_TEXT_MODELS[provider];
  const disableThinking = selectedModel === HOSTED_TEXT_MODELS[provider];
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: selectedModel,
      messages: [
        ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
        { role: "user", content: prompt },
      ],
      max_tokens: 4096,
      stream: false,
      ...(disableThinking ? { chat_template_kwargs: { enable_thinking: false } } : {}),
    }),
    signal: AbortSignal.timeout(60_000),
    redirect: "error",
  });
  const data = await response.json().catch(() => null);
  if (response.status === 401 || response.status === 403) {
    throw new Error(`${name} refused the request. Check your Text AI credentials and model access.`);
  }
  if (provider === "cloudflare" && response.status === 429 &&
      Array.isArray(data?.errors) && data.errors.some((error: { code?: number }) => error?.code === 3036)) {
    throw new Error("Cloudflare's daily free quota is used up. Try again after 00:00 UTC.");
  }
  if (response.status === 429) {
    throw new Error(`${name} is busy or rate limiting requests. Try again shortly.`);
  }
  if (provider === "cloudflare" && response.status === 410) {
    throw new Error("Cloudflare has retired the selected Text AI model.");
  }
  if (!response.ok) {
    throw new Error(`${name} text generation failed (HTTP ${response.status}).`);
  }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error(`${name} returned no generated text.`);
  }
  return content;
}
