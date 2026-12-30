import { isImageAspectRatio } from "@/lib/image-aspect-ratios";
import { imageInstructions, isImageStyle } from "@/lib/image-styles";
import { shortenCloudflarePrompt } from "@/lib/cloudflare-image";
import { generateHostedText } from "@/lib/hosted-text-ai";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { decryptApiKey } from "@/lib/encryption";
import { getAISettingsUser } from "@/lib/team-utils";
import { canAccessFeature, type PlanId } from "@/lib/plans";
import { checkAIRateLimit } from "@/lib/rate-limit";
import { anthropicEffort, extractAnthropicText, stripReasoningTags , kimiReasoningEffort} from "@/lib/ai-fetch";

export const maxDuration = 120;

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const aiRateLimit = checkAIRateLimit(session.user.id);
    if (!aiRateLimit.success) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429 }
      );
    }

    // Get the user whose AI settings should be used (owner for team members)
    const result = await getAISettingsUser(session.user.id);
    if (!result) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const { aiSettingsUser } = result;

    // Check plan access - imageGeneration requires Pro+
    const userPlan = (aiSettingsUser.plan || "free") as PlanId;

    const provider = aiSettingsUser.aiProvider || "openai";

    // Get per-provider API key based on selected provider (from owner for team members)
    const providerKeyMap: Record<string, string | null> = {
      openai: aiSettingsUser.openaiApiKey,
      anthropic: aiSettingsUser.anthropicApiKey,
      google: aiSettingsUser.googleApiKey,
      grok: aiSettingsUser.grokApiKey,
      perplexity: aiSettingsUser.perplexityApiKey,
      kimi: aiSettingsUser.kimiApiKey,
      nvidia: aiSettingsUser.nvidiaApiKey,
      cloudflare: aiSettingsUser.cloudflareApiKey,
    };

    const encryptedApiKey = providerKeyMap[provider];
    if (!encryptedApiKey) {
      return NextResponse.json(
        { error: `No API key configured for ${provider}. Please add your API key in Settings.` },
        { status: 400 }
      );
    }

    const apiKey = decryptApiKey(encryptedApiKey);
    if (!apiKey) {
      return NextResponse.json(
        { error: "Failed to decrypt API key. Please re-add your API key in Settings." },
        { status: 400 }
      );
    }

    const { postContent, style = "photo", aspectRatio = "16:9" } = await request.json();
    if (!isImageAspectRatio(aspectRatio)) {
      return NextResponse.json({ error: "Choose a supported image aspect ratio." }, { status: 400 });
    }
    if (!isImageStyle(style)) {
      return NextResponse.json({ error: "Choose an image style." }, { status: 400 });
    }

    if (!postContent || typeof postContent !== "string") {
      return NextResponse.json({ error: "Post content is required" }, { status: 400 });
    }

    // Get per-provider model (from owner for team members)
    const providerModelMap: Record<string, string | null> = {
      openai: aiSettingsUser.openaiModel,
      anthropic: aiSettingsUser.anthropicModel,
      google: aiSettingsUser.googleModel,
      grok: aiSettingsUser.grokModel,
      perplexity: aiSettingsUser.perplexityModel,
      kimi: aiSettingsUser.kimiModel,
      nvidia: aiSettingsUser.nvidiaModel,
      cloudflare: aiSettingsUser.cloudflareModel,
    };

    const defaultModel = provider === "openai" ? "gpt-5.6-terra" :
                         provider === "anthropic" ? "claude-sonnet-5" :
                         provider === "google" ? "gemini-3-flash-preview" :
                         provider === "grok" ? "grok-4.3" :
                         provider === "perplexity" ? "sonar-pro" :
                         provider === "kimi" ? "kimi-k2.6" : "gpt-5.6-terra";
    const model = providerModelMap[provider] || defaultModel;

    const cloudflare = aiSettingsUser.imageProvider === "cloudflare";
    const systemPrompt = imageInstructions(style, aspectRatio);
    let generatedPrompt: string;

    // Generate prompt using user's configured AI provider and model
    switch (provider) {
      case "nvidia":
      case "cloudflare":
        generatedPrompt = await generateHostedText(
          provider,
          apiKey,
          providerModelMap[provider] || "",
          `Create a detailed image prompt for this LinkedIn post:\n\n${postContent}`,
          aiSettingsUser.cloudflareAccountId,
          systemPrompt,
        );
        break;
      case "openai":
        generatedPrompt = await generateWithOpenAI(apiKey, postContent, model, systemPrompt);
        break;
      case "anthropic":
        generatedPrompt = await generateWithAnthropic(apiKey, postContent, model, systemPrompt);
        break;
      case "google":
        generatedPrompt = await generateWithGoogle(apiKey, postContent, model, systemPrompt);
        break;
      case "grok":
        generatedPrompt = await generateWithGrok(apiKey, postContent, model, systemPrompt);
        break;
      case "perplexity":
        generatedPrompt = await generateWithPerplexity(apiKey, postContent, model, systemPrompt);
        break;
      case "kimi":
        generatedPrompt = await generateWithKimi(apiKey, postContent, model, systemPrompt);
        break;
      default:
        return NextResponse.json(
          { error: `Unsupported AI provider: ${provider}` },
          { status: 400 }
        );
    }

    return NextResponse.json({
      success: true,
      prompt: cloudflare ? shortenCloudflarePrompt(generatedPrompt) : generatedPrompt,
      imageProvider: aiSettingsUser.imageProvider,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to generate image prompt" },
      { status: 500 }
    );
  }
}

async function generateWithOpenAI(apiKey: string, postContent: string, model: string, systemPrompt: string): Promise<string> {
  const isOSeries = model.startsWith("o3") || model.startsWith("o4");
  const isGPT5 = model.startsWith("gpt-5");

  // O-series and GPT-5 models don't support temperature parameter
  // GPT-5 models use max_completion_tokens instead of max_tokens
  // GPT-5 models need reasoning_effort set to low to ensure they return content
  const requestBody: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Create a detailed image prompt for this LinkedIn post:\n\n${postContent}` },
    ],
  };
  if (!isOSeries && !isGPT5) {
    requestBody.temperature = 0.7;
    requestBody.max_tokens = 1500;
  }
  // O-series and GPT-5 require max_completion_tokens instead of max_tokens
  if (isOSeries || isGPT5) {
    requestBody.max_completion_tokens = 4000;
  }
  if (isGPT5) {
    // GPT-5 models need reasoning_effort set to low to ensure they return content
    // rather than spending tokens on internal reasoning that doesn't produce output
    requestBody.reasoning_effort = "low";
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || "OpenAI request failed");
  }

  const data = await response.json();

  // Handle different response formats
  if (!data.choices || !data.choices[0]) {
    throw new Error("No choices in OpenAI response");
  }

  const message = data.choices[0].message;
  if (!message || !message.content) {
    throw new Error("No content in OpenAI response message");
  }

  return message.content.trim();
}

async function generateWithAnthropic(apiKey: string, postContent: string, model: string, systemPrompt: string): Promise<string> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      // Thinking tokens count against max_tokens on Sonnet 5 and Fable 5, so
      // this has to leave room for the reasoning and the answer together.
      max_tokens: 8000,
      ...anthropicEffort(model),
      system: systemPrompt,
      messages: [
        { role: "user", content: `Create a detailed image prompt for this LinkedIn post:\n\n${postContent}` },
      ],
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || "Anthropic request failed");
  }

  const data = await response.json();
  return extractAnthropicText(data).trim();
}

async function generateWithGoogle(apiKey: string, postContent: string, model: string, systemPrompt: string): Promise<string> {
  // Create a strong, explicit prompt that forces the model to follow instructions
  const userPrompt = `You MUST follow these instructions EXACTLY. This is MANDATORY.

INSTRUCTIONS:
${systemPrompt}

NOW CREATE THE IMAGE PROMPT FOR THIS LINKEDIN POST:

${postContent}

Follow the length instructions above. Return only the image prompt.`;

  // Check if this is a "Pro" model that has thinking enabled by default
  // Pro models (gemini-2.5-pro, gemini-3-pro) need thinking mode with minimal budget
  const isProModel = model.includes("-pro");

  // Build the request body
  // Pro models need higher maxOutputTokens because thinkingBudget is separate from output
  const requestBody: Record<string, unknown> = {
    contents: [
      {
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: isProModel ? 8000 : 2000,
    },
  };

  // For Pro models, set minimal thinking budget to reduce reasoning overhead
  // Pro models require thinking mode, so we use the minimum budget (1024 tokens)
  // This ensures the model focuses more on following instructions rather than extensive reasoning
  if (isProModel) {
    (requestBody.generationConfig as Record<string, unknown>).thinkingConfig = {
      thinkingBudget: 1024,
    };
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(requestBody),
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || "Google AI request failed");
  }

  const data = await response.json();

  // Handle missing candidates (Gemini 2.5 Pro and other models may have different response structure)
  if (!data.candidates || !data.candidates[0] || !data.candidates[0].content) {
    throw new Error("No valid response from Gemini. The model may have blocked the request or returned an empty response.");
  }

  const parts = data.candidates[0].content.parts;
  if (!parts || parts.length === 0) {
    throw new Error("No text content in Gemini response.");
  }

  // For Pro models with thinking enabled, response has thinking parts (thought: true)
  // and actual output parts. Find the first non-thinking text part.
  let responseText = "";
  for (const part of parts) {
    if (part?.text && !part.thought) {
      responseText = part.text;
      break;
    }
  }

  // Fallback: if no non-thinking part found, take the last text part
  if (!responseText) {
    for (let i = parts.length - 1; i >= 0; i--) {
      if (parts[i]?.text) {
        responseText = parts[i].text;
        break;
      }
    }
  }

  if (!responseText) {
    throw new Error("No text content in Gemini response.");
  }

  return responseText.trim();
}

async function generateWithGrok(apiKey: string, postContent: string, model: string, systemPrompt: string): Promise<string> {
  // xAI Grok API - Chat Completions endpoint (still works despite deprecation notice)
  const response = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Create a detailed image prompt for this LinkedIn post:\n\n${postContent}` },
      ],
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    try {
      const error = JSON.parse(errorText);
      throw new Error(error.error?.message || error.message || `Grok request failed with status ${response.status}`);
    } catch {
      throw new Error(`Grok request failed with status ${response.status}: ${errorText.substring(0, 200)}`);
    }
  }

  const data = await response.json();

  if (!data.choices || !data.choices[0] || !data.choices[0].message) {
    throw new Error("No choices in Grok response");
  }

  return data.choices[0].message.content.trim();
}

async function generateWithPerplexity(apiKey: string, postContent: string, model: string, systemPrompt: string): Promise<string> {
  const response = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Create a detailed image prompt for this LinkedIn post:\n\n${postContent}` },
      ],
      temperature: 0.7,
      max_tokens: 1500,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || "Perplexity request failed");
  }

  const data = await response.json();
  return stripReasoningTags(data.choices[0].message.content || "").trim();
}

async function generateWithKimi(apiKey: string, postContent: string, model: string, systemPrompt: string): Promise<string> {
  // Kimi uses OpenAI-compatible API
  const response = await fetch("https://api.moonshot.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      ...kimiReasoningEffort(model),
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Create a detailed image prompt for this LinkedIn post:\n\n${postContent}` },
      ],
      // K3 reasons on every call and its reasoning counts here too.
      max_tokens: 8000,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || "Kimi request failed");
  }

  const data = await response.json();
  return data.choices[0].message.content.trim();
}
