import {freshPrincipal,permissionsFor} from "@/lib/module-access";
import { NextRequest, NextResponse } from "next/server";
import { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_IMAGE_MODEL } from "@/lib/cloudflare-image";
import { HOSTED_TEXT_MODELS } from "@/lib/hosted-text-ai";
import { auth } from "@/lib/auth";
import { isValidTimezone } from "@/lib/timezone";
import { db, users } from "@/lib/db";
import { linkedinAccounts } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import {
  encryptApiKey,
  decryptApiKey,
  EncryptionNotConfiguredError,
} from "@/lib/encryption";
import { getAISettingsUser } from "@/lib/team-utils";

// GET - Fetch user settings
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get AI settings user (owner's settings for team members)
    const result = await getAISettingsUser(session.user.id);
    if (!result) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Use owner's settings for AI keys, but user's own settings for other things
    const { user, aiSettingsUser, isTeamMember } = result;

    // Helper to check if a provider has an API key
    const hasProviderKey = (key: string | null | undefined) => !!key;

    // Use owner's AI settings for team members
    const aiUser = aiSettingsUser;

    /**
     * Whether a LinkedIn account is connected, read from where v2 keeps them.
     *
     * This was `!!aiUser.linkedinAccessToken`, the OAuth token v1 stored on the
     * user row. v2 has no OAuth: an account is a row in linkedin_accounts, put
     * there with an email and a password and driven by the worker. So the field
     * was false for everybody, for ever, and the dashboard kept telling people
     * who had already connected an account to go and connect one.
     */
    const workspaceId = isTeamMember ? aiSettingsUser.id : user.id;
    const connected = await db
      .select({ id: linkedinAccounts.id })
      .from(linkedinAccounts)
      .where(eq(linkedinAccounts.workspaceId, workspaceId))
      .limit(1);

    // Build per-provider settings for text AI (API key status + model)
    const textProviderSettings: Record<string, { hasKey: boolean; model: string | null; accountId?: string | null }> = {
      openai: { hasKey: hasProviderKey(aiUser.openaiApiKey), model: aiUser.openaiModel },
      anthropic: { hasKey: hasProviderKey(aiUser.anthropicApiKey), model: aiUser.anthropicModel },
      google: { hasKey: hasProviderKey(aiUser.googleApiKey), model: aiUser.googleModel },
      grok: { hasKey: hasProviderKey(aiUser.grokApiKey), model: aiUser.grokModel },
      perplexity: { hasKey: hasProviderKey(aiUser.perplexityApiKey), model: aiUser.perplexityModel },
      nvidia: { hasKey: hasProviderKey(aiUser.nvidiaApiKey), model: aiUser.nvidiaModel || HOSTED_TEXT_MODELS.nvidia },
      cloudflare: {
        hasKey: hasProviderKey(aiUser.cloudflareApiKey) && CLOUDFLARE_ACCOUNT_ID.test(aiUser.cloudflareAccountId ?? ""),
        model: aiUser.cloudflareModel || HOSTED_TEXT_MODELS.cloudflare,
        accountId: aiUser.cloudflareAccountId,
      },
      kimi: { hasKey: hasProviderKey(aiUser.kimiApiKey), model: aiUser.kimiModel },
    };

    // Build per-provider settings for image AI (API key status + all settings)
    const imageProviderSettings: Record<string, {
      hasKey: boolean;
      model: string | null;
      resolution: string | null;
      aspectRatio: string | null;
      quality: string | null;
      style: string | null;
      accountId?: string | null;
    }> = {
      google: {
        hasKey: hasProviderKey(aiUser.googleImageApiKey),
        model: aiUser.googleImageModel,
        resolution: aiUser.googleImageResolution,
        aspectRatio: aiUser.googleImageAspectRatio,
        quality: null,
        style: null,
      },
      openai: {
        hasKey: hasProviderKey(aiUser.openaiImageApiKey),
        model: aiUser.openaiImageModel,
        resolution: aiUser.openaiImageResolution,
        aspectRatio: null,
        quality: aiUser.openaiImageQuality,
        style: aiUser.openaiImageStyle,
      },
      replicate: {
        hasKey: hasProviderKey(aiUser.replicateImageApiKey),
        model: aiUser.replicateImageModel,
        resolution: aiUser.replicateImageResolution,
        aspectRatio: aiUser.replicateImageAspectRatio,
        quality: null,
        style: null,
      },
      nvidia: {
        hasKey: hasProviderKey(aiUser.nvidiaImageApiKey),
        model: "flux.2-klein-4b",
        resolution: null,
        aspectRatio: null,
        quality: null,
        style: null,
      },
      cloudflare: {
        hasKey: hasProviderKey(aiUser.cloudflareImageApiKey) &&
          CLOUDFLARE_ACCOUNT_ID.test(aiUser.cloudflareImageAccountId || ""),
        accountId: aiUser.cloudflareImageAccountId,
        model: CLOUDFLARE_IMAGE_MODEL,
        resolution: null,
        aspectRatio: null,
        quality: null,
        style: null,
      },
    };

    // Parse sample posts from JSON (use owner's for team members)
    let samplePosts: string[] = [];
    if (aiUser.samplePosts) {
      try {
        samplePosts = JSON.parse(aiUser.samplePosts);
      } catch {
        samplePosts = [];
      }
    }

    // Computed fields: check if the active provider has an API key configured (using owner's settings)
    const activeTextProvider = aiUser.aiProvider || "openai";
    const activeImageProvider = aiUser.imageProvider || "google";
    const hasApiKey = textProviderSettings[activeTextProvider]?.hasKey || false;
    const hasImageApiKey = imageProviderSettings[activeImageProvider]?.hasKey || false;

    return NextResponse.json({
      // Currently selected providers (from owner for team members)
      aiProvider: aiUser.aiProvider,
      imageProvider: aiUser.imageProvider,
      // Per-provider settings (API key status + model + settings)
      textProviderSettings,
      imageProviderSettings,
      // Computed fields: whether active provider has a key configured
      hasApiKey,
      hasImageApiKey,
      // Team member flag
      isTeamMember,
      // User plan (from session which handles team member inheritance)
      plan: session.user.plan || 'free',
      // Other settings (use owner's voice/business settings for team members)
      linkedinConnected: connected.length > 0,
      linkedinProfileName: aiUser.linkedinProfileName,
      samplePosts,
      neverMention: aiUser.neverMention,
      businessDescription: aiUser.businessDescription,
      businessName: aiUser.businessName,
      businessNiche: aiUser.businessNiche,
      businessProducts: aiUser.businessProducts,
      businessTopics: aiUser.businessTopics,
      businessContext: aiUser.businessContext,
      targetAudience: aiUser.targetAudience,
      writingTone: aiUser.writingTone,
      // Branding settings
      brandLogoUrl: user.brandLogoUrl,
      brandAvatarUrl: user.image,
      brandHandle: aiUser.linkedinProfileName,
      // Brand colors (custom palette)
      brandColors: user.brandColors ? (() => { try { return JSON.parse(user.brandColors); } catch { return []; } })() : [],
      // Timezone
      timezone: user.timezone,
      contentLanguage: aiUser.contentLanguage || "en",
      // Monthly generation usage (resets each calendar month)
      generationsUsed: (user.generationsPeriod === new Date().toISOString().slice(0, 7))
        ? (user.generationsUsed || 0)
        : 0,
      // Publishing preferences
      autoLikeAfterPublish: user.autoLikeAfterPublish !== false, // default true
    });
  } catch (error) {
return NextResponse.json(
      { error: "Failed to fetch settings" },
      { status: 500 }
    );
  }
}

// PUT - Update user settings
export async function PUT(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    if(!body||typeof body!=="object"||Array.isArray(body))return NextResponse.json({error:"Invalid settings."},{status:400});
    const actor=await freshPrincipal(session.user.id);
    if(!actor)return NextResponse.json({error:"Unauthorized"},{status:401});
    const rights=await permissionsFor(actor.role,actor.id);
    const aiFields=Object.keys(body).some(k=>/^(ai|openai|anthropic|google|grok|perplexity|nvidia|cloudflare|kimi|image|replicate|fal|stability|exa|serper)/i.test(k));
    const contentFields=!Object.keys(body).length||Object.keys(body).some(k=>!/^(ai|openai|anthropic|google|grok|perplexity|nvidia|cloudflare|kimi|image|replicate|fal|stability|exa|serper)/i.test(k));
    if(!rights.linkedin.edit||(aiFields&&!rights.ai.edit)||(contentFields&&!rights.content.edit))return NextResponse.json({error:"Your permissions allow viewing these settings only."},{status:403});
    const {
      aiProvider,
      // Per-provider text AI keys and models
      openaiApiKey,
      openaiModel,
      anthropicApiKey,
      anthropicModel,
      googleApiKey,
      googleModel,
      grokApiKey,
      grokModel,
      perplexityApiKey,
      perplexityModel,
      nvidiaApiKey,
      nvidiaModel,
      cloudflareApiKey,
      cloudflareModel,
      cloudflareAccountId,
      kimiApiKey,
      kimiModel,
      imageProvider,
      // Per-provider image AI settings
      googleImageApiKey,
      googleImageModel,
      googleImageResolution,
      googleImageAspectRatio,
      openaiImageApiKey,
      openaiImageModel,
      openaiImageResolution,
      openaiImageQuality,
      openaiImageStyle,
      replicateImageApiKey,
      replicateImageModel,
      replicateImageResolution,
      replicateImageAspectRatio,
      nvidiaImageApiKey,
      cloudflareImageApiKey,
      cloudflareImageAccountId,
      samplePosts,
      neverMention,
      businessDescription,
      businessName,
      businessNiche,
      businessProducts,
      businessTopics,
      businessContext,
      targetAudience,
      writingTone,
      contentLanguage,
      timezone,
      autoLikeAfterPublish,
    } = body;

    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (aiProvider !== undefined) {
      updateData.aiProvider = aiProvider;
    }

    // Per-provider text AI keys and models
    if (openaiApiKey !== undefined) {
      updateData.openaiApiKey = openaiApiKey ? encryptApiKey(openaiApiKey) : null;
    }
    if (openaiModel !== undefined) {
      updateData.openaiModel = openaiModel || null;
    }
    if (anthropicApiKey !== undefined) {
      updateData.anthropicApiKey = anthropicApiKey ? encryptApiKey(anthropicApiKey) : null;
    }
    if (anthropicModel !== undefined) {
      updateData.anthropicModel = anthropicModel || null;
    }
    if (googleApiKey !== undefined) {
      updateData.googleApiKey = googleApiKey ? encryptApiKey(googleApiKey) : null;
    }
    if (googleModel !== undefined) {
      updateData.googleModel = googleModel || null;
    }
    if (grokApiKey !== undefined) {
      updateData.grokApiKey = grokApiKey ? encryptApiKey(grokApiKey) : null;
    }
    if (grokModel !== undefined) {
      updateData.grokModel = grokModel || null;
    }
    if (perplexityApiKey !== undefined) {
      updateData.perplexityApiKey = perplexityApiKey ? encryptApiKey(perplexityApiKey) : null;
    }
    if (perplexityModel !== undefined) {
      updateData.perplexityModel = perplexityModel || null;
    }
    if (nvidiaApiKey !== undefined) {
      const key = typeof nvidiaApiKey === "string" ? nvidiaApiKey.trim() : "";
      if (!key) return NextResponse.json({ error: "Enter an NVIDIA API key." }, { status: 400 });
      updateData.nvidiaApiKey = encryptApiKey(key);
    }
    if (nvidiaModel !== undefined) {
      updateData.nvidiaModel = HOSTED_TEXT_MODELS.nvidia;
    }
    if (cloudflareApiKey !== undefined || cloudflareAccountId !== undefined) {
      const accountId = typeof cloudflareAccountId === "string" ? cloudflareAccountId.trim() : "";
      const key = typeof cloudflareApiKey === "string" ? cloudflareApiKey.trim() : "";
      if (!CLOUDFLARE_ACCOUNT_ID.test(accountId) || !key) {
        return NextResponse.json({ error: "Enter your Cloudflare Account ID and Workers AI API token." }, { status: 400 });
      }
      updateData.cloudflareApiKey = encryptApiKey(key);
      updateData.cloudflareAccountId = accountId;
    }
    if (cloudflareModel !== undefined) {
      updateData.cloudflareModel = HOSTED_TEXT_MODELS.cloudflare;
    }
    if (kimiApiKey !== undefined) {
      updateData.kimiApiKey = kimiApiKey ? encryptApiKey(kimiApiKey) : null;
    }
    if (kimiModel !== undefined) {
      updateData.kimiModel = kimiModel || null;
    }

    if (imageProvider !== undefined) {
      updateData.imageProvider = imageProvider;
    }

    // Per-provider Google image settings
    if (googleImageApiKey !== undefined) {
      updateData.googleImageApiKey = googleImageApiKey ? encryptApiKey(googleImageApiKey) : null;
    }
    if (googleImageModel !== undefined) {
      updateData.googleImageModel = googleImageModel || null;
    }
    if (googleImageResolution !== undefined) {
      updateData.googleImageResolution = googleImageResolution || null;
    }
    if (googleImageAspectRatio !== undefined) {
      updateData.googleImageAspectRatio = googleImageAspectRatio || null;
    }
    // Per-provider OpenAI image settings
    if (openaiImageApiKey !== undefined) {
      updateData.openaiImageApiKey = openaiImageApiKey ? encryptApiKey(openaiImageApiKey) : null;
    }
    if (openaiImageModel !== undefined) {
      updateData.openaiImageModel = openaiImageModel || null;
    }
    if (openaiImageResolution !== undefined) {
      updateData.openaiImageResolution = openaiImageResolution || null;
    }
    if (openaiImageQuality !== undefined) {
      updateData.openaiImageQuality = openaiImageQuality || null;
    }
    if (openaiImageStyle !== undefined) {
      updateData.openaiImageStyle = openaiImageStyle || null;
    }

    // Per-provider Replicate image settings
    if (replicateImageApiKey !== undefined) {
      updateData.replicateImageApiKey = replicateImageApiKey ? encryptApiKey(replicateImageApiKey) : null;
    }
    if (replicateImageModel !== undefined) {
      updateData.replicateImageModel = replicateImageModel || null;
    }
    if (replicateImageResolution !== undefined) {
      updateData.replicateImageResolution = replicateImageResolution || null;
    }
    if (replicateImageAspectRatio !== undefined) {
      updateData.replicateImageAspectRatio = replicateImageAspectRatio || null;
    }
    if (nvidiaImageApiKey !== undefined) {
      const key = typeof nvidiaImageApiKey === "string" ? nvidiaImageApiKey.trim() : "";
      updateData.nvidiaImageApiKey = key ? encryptApiKey(key) : null;
    }
    if (cloudflareImageApiKey !== undefined || cloudflareImageAccountId !== undefined) {
      const accountId = typeof cloudflareImageAccountId === "string" ? cloudflareImageAccountId.trim() : "";
      const token = typeof cloudflareImageApiKey === "string" ? cloudflareImageApiKey.trim() : "";
      if (!CLOUDFLARE_ACCOUNT_ID.test(accountId) || !token) {
        return NextResponse.json({ error: "Enter a valid Cloudflare Account ID and Workers AI API token." }, { status: 400 });
      }
      updateData.cloudflareImageAccountId = accountId;
      updateData.cloudflareImageApiKey = encryptApiKey(token);
    }

    if (samplePosts !== undefined) {
      updateData.samplePosts = Array.isArray(samplePosts) ? JSON.stringify(samplePosts) : null;
    }

    if (neverMention !== undefined) {
      updateData.neverMention = neverMention || null;
    }

    if (businessDescription !== undefined) {
      updateData.businessDescription = businessDescription || null;
    }

    if (businessName !== undefined) {
      updateData.businessName = businessName || null;
    }

    if (businessNiche !== undefined) {
      updateData.businessNiche = businessNiche || null;
    }

    if (businessProducts !== undefined) {
      updateData.businessProducts = businessProducts || null;
    }

    if (businessTopics !== undefined) {
      updateData.businessTopics = businessTopics || null;
    }

    if (businessContext !== undefined) {
      updateData.businessContext = businessContext || null;
    }

    if (targetAudience !== undefined) {
      updateData.targetAudience = targetAudience || null;
    }

    if (writingTone !== undefined) {
      updateData.writingTone = writingTone || null;
    }

    if (contentLanguage !== undefined) {
      updateData.contentLanguage = contentLanguage || "en";
    }

    if (timezone !== undefined) {
      // The form's selector defaults to the literal "auto", which is not a zone
      // name and makes Intl throw wherever it is used. Store null for it and
      // let each consumer fall back, and refuse anything Intl cannot parse.
      if (!timezone || timezone === "auto") {
        updateData.timezone = null;
      } else if (isValidTimezone(timezone)) {
        updateData.timezone = timezone;
      } else {
        return NextResponse.json({ error: "Invalid timezone" }, { status: 400 });
      }
    }

    if (autoLikeAfterPublish !== undefined) {
      updateData.autoLikeAfterPublish = !!autoLikeAfterPublish;
    }

    if (body.brandColors !== undefined) {
      updateData.brandColors = Array.isArray(body.brandColors) ? JSON.stringify(body.brandColors) : null;
    }

    await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, session.user.id));


    return NextResponse.json({
      success: true,
      message: "Settings updated successfully",
    });
  } catch (error) {
    // A missing or malformed ENCRYPTION_KEY is our problem, not the user's,
    // and "please try again" sends them round the same loop forever.
    if (error instanceof EncryptionNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
return NextResponse.json(
      { error: "Failed to update settings" },
      { status: 500 }
    );
  }
}

// DELETE - Remove API key
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if(session?.user?.id){const actor=await freshPrincipal(session.user.id);const rights=actor?await permissionsFor(actor.role,actor.id):null;if(!rights?.linkedin.edit||!rights?.ai.edit)return NextResponse.json({error:"Your permissions allow viewing these settings only."},{status:403});}

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const field = searchParams.get("field");
    const provider = searchParams.get("provider");

    // Per-provider text AI key deletion
    const textProviderKeyMap: Record<string, string> = {
      openai: "openaiApiKey",
      anthropic: "anthropicApiKey",
      google: "googleApiKey",
      grok: "grokApiKey",
      perplexity: "perplexityApiKey",
      nvidia: "nvidiaApiKey",
      cloudflare: "cloudflareApiKey",
      kimi: "kimiApiKey",
    };

    // Per-provider image AI key deletion
    const imageProviderKeyMap: Record<string, string> = {
      google: "googleImageApiKey",
      openai: "openaiImageApiKey",
      replicate: "replicateImageApiKey",
      nvidia: "nvidiaImageApiKey",
      cloudflare: "cloudflareImageApiKey",
    };

    // Delete specific text provider key
    if (field === "textApiKey" && provider && textProviderKeyMap[provider]) {
      await db
        .update(users)
        .set({
          [textProviderKeyMap[provider]]: null,
          ...(provider === "cloudflare" ? { cloudflareAccountId: null } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, session.user.id));

      return NextResponse.json({
        success: true,
        message: `${provider} API key removed successfully`,
      });
    }

    // Delete specific image provider key
    if (field === "imageApiKey" && provider && imageProviderKeyMap[provider]) {
      await db
        .update(users)
        .set({
          [imageProviderKeyMap[provider]]: null,
          ...(provider === "cloudflare" ? { cloudflareImageAccountId: null } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, session.user.id));

      return NextResponse.json({
        success: true,
        message: `${provider} image API key removed successfully`,
      });
    }

    return NextResponse.json({ error: "Invalid field or provider" }, { status: 400 });
  } catch (error) {
return NextResponse.json(
      { error: "Failed to delete setting" },
      { status: 500 }
    );
  }
}
