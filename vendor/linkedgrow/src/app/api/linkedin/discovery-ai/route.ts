import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isSelfHosted } from "@/lib/edition";
import {
  encryptSecret,
  getInstanceSettings,
  updateInstanceSettings,
  type InstanceSettings,
} from "@/lib/instance-settings";
import { AUTH_RATE_LIMITS, rateLimit } from "@/lib/rate-limit";
import { oneOf, secret, text, ValidationError } from "@/lib/setup/fields";
import { LINKEDIN_DISCOVERY_PROVIDERS } from "@shared/ai-models.ts";

function view(row: InstanceSettings) {
  return {
    provider: row.linkedinDiscoveryAiProvider ?? "default",
    model: row.linkedinDiscoveryAiModel,
    hasKey: Boolean(row.linkedinDiscoveryAiKeyEncrypted),
  };
}

async function authorize() {
  if (!isSelfHosted()) return { response: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  const session = await auth();
  if (!session?.user?.id) return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (!session.user.isAdmin) return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { userId: session.user.id };
}

export async function GET() {
  const access = await authorize();
  if (access.response) return access.response;
  return NextResponse.json(view(await getInstanceSettings()), { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const access = await authorize();
  if (access.response) return access.response;
  if (!rateLimit(`linkedin-discovery-ai:${access.userId}`, AUTH_RATE_LIMITS.setup).success) {
    return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429 });
  }
  try {
    const body = await request.json().catch(() => null);
    const provider = oneOf(body?.provider, ["default", ...LINKEDIN_DISCOVERY_PROVIDERS] as const, "Provider");
    if (!provider) throw new ValidationError("Choose a provider.");
    if (provider === "default") {
      return NextResponse.json(view(await updateInstanceSettings({
        linkedinDiscoveryAiProvider: null,
        linkedinDiscoveryAiKeyEncrypted: null,
        linkedinDiscoveryAiModel: null,
      })));
    }
    const model = text(body?.model, "Model ID", 80, 0) || null;
    if (model && !/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(model)) {
      throw new ValidationError("Enter a valid model ID.");
    }
    const enteredKey = secret(body?.apiKey, "API key")?.trim();
    const current = await getInstanceSettings(true);
    const key = enteredKey
      ? encryptSecret(enteredKey)
      : provider === current.linkedinDiscoveryAiProvider ? current.linkedinDiscoveryAiKeyEncrypted : null;
    if (!key) throw new ValidationError("Enter an API key for the selected provider.");
    return NextResponse.json(view(await updateInstanceSettings({
      linkedinDiscoveryAiProvider: provider,
      linkedinDiscoveryAiKeyEncrypted: key,
      linkedinDiscoveryAiModel: model,
    })));
  } catch (error) {
    if (error instanceof ValidationError) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: "Could not save LinkedIn discovery AI settings." }, { status: 500 });
  }
}
