const URL = "https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.2-klein-4b";

export async function generateWithNvidia(apiKey: string, prompt: string): Promise<string> {
  const response = await fetch(URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prompt, width: 1024, height: 1024, steps: 4 }),
    redirect: "error",
    signal: AbortSignal.timeout(90_000),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error("NVIDIA rejected the API key or the key does not have access to FLUX.2 Klein 4B.");
  }
  if (!response.ok) {
    throw new Error(`NVIDIA image generation failed (HTTP ${response.status}).`);
  }

  const result = await response.json() as {
    artifacts?: { base64?: string; finishReason?: string }[];
  };
  const image = result.artifacts?.[0];
  if (image?.finishReason === "CONTENT_FILTERED") {
    throw new Error("NVIDIA blocked the generated image with its content filter.");
  }
  if (image?.finishReason !== "SUCCESS" || !image.base64) {
    throw new Error("NVIDIA did not return a generated image.");
  }
  return image.base64;
}
