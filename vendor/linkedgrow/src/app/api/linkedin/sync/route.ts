import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { loadSessionUser } from "@/lib/auth-user";
import { client } from "@/lib/db";
import { queueInsightsSync, insightsSyncStatus } from "../../../../../shared/insights-sync";

export const dynamic = "force-dynamic";
async function workspace() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const data = await loadSessionUser(session.user.id);
  return data ? data.teamOwnerId ?? data.user.id : null;
}
export async function GET() {
  const ownerId = await workspace();
  if (!ownerId) return NextResponse.json({error:"Unauthorized"},{status:401});
  return NextResponse.json({jobs:await insightsSyncStatus(client,ownerId)}, {headers:{"Cache-Control":"no-store"}});
}
export async function POST(request: Request) {
  const ownerId = await workspace();
  if (!ownerId) return NextResponse.json({error:"Unauthorized"},{status:401});
  let kind: "posts" | "account" = "posts";
  try {
    const text = await request.text();
    if (text) {
      const body = JSON.parse(text);
      if (!body || !["posts", "account"].includes(body.kind)) throw new Error();
      kind = body.kind;
    }
  } catch { return NextResponse.json({error:"Choose posts or account analytics to sync."},{status:400}); }
  const current = await insightsSyncStatus(client,ownerId);
  if (current.some(j => ['queued','running'].includes(String(j.status)) && j.kind !== kind)) {
    return NextResponse.json({error:"Let the current sync finish before starting a different sync."},{status:409});
  }
  const count = await queueInsightsSync(client,ownerId,kind);
  if (!count) return NextResponse.json({error:"Connect an active LinkedIn account before syncing."},{status:400});
  return NextResponse.json({jobs:await insightsSyncStatus(client,ownerId)}, {status:202,headers:{"Cache-Control":"no-store"}});
}
