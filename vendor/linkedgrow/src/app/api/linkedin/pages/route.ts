import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { loadSessionUser } from "@/lib/auth-user";
import { client } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeCompanyPageUrl } from "../../../../../shared/linkedin-pages";
import { feedAccounts } from "../../../../../shared/linkedin-feed-queue";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
async function workspace() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await loadSessionUser(session.user.id);
  return user ? user.teamOwnerId ?? user.user.id : null;
}
export async function GET() {
  const owner = await workspace();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [accounts, pages] = await Promise.all([feedAccounts(client, owner), client.execute({sql: `SELECT id,linkedin_account_id AS accountId,page_url AS url,organization_id AS organizationId,name,status,error FROM linkedin_pages WHERE workspace_id=? AND status!='disconnected' ORDER BY created_at`, args:[owner]})]);
  return NextResponse.json({ accounts, pages: pages.rows.filter(page=>!String(page.url).startsWith("discover:")), discovery: pages.rows.filter(page=>String(page.url).startsWith("discover:")) }, { headers });
}
export async function POST(request: NextRequest) {
  const owner = await workspace();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!rateLimit("linkedin-pages:" + owner, { maxRequests: 10, windowMs: 60_000 }).success) return NextResponse.json({error:"Wait a minute before checking another Page."},{status:429});
  try {
    const body = await request.json();
    const url = body.discover === true ? "discover:managed" : normalizeCompanyPageUrl(body.url);
    const accounts = await feedAccounts(client, owner);
    if (!accounts.some(account => account.id === body.accountId)) throw new Error("Choose an active LinkedIn account that manages this Page.");
    const now = Math.floor(Date.now()/1000);
    await client.execute({sql:`INSERT INTO linkedin_pages(id,workspace_id,linkedin_account_id,page_url,created_at,updated_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(workspace_id,linkedin_account_id,page_url) DO UPDATE SET status='queued',error='',updated_at=excluded.updated_at
      WHERE linkedin_pages.status NOT IN ('queued','checking')`,args:[crypto.randomUUID(),owner,body.accountId,url,now,now]});
    return NextResponse.json({queued:true},{status:202,headers});
  } catch(error) { return NextResponse.json({error:error instanceof Error ? error.message : "Could not connect this Page."},{status:400}); }
}
export async function DELETE(request: NextRequest) {
  const owner = await workspace();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(()=>null);
  if (typeof body?.id !== "string") return NextResponse.json({error:"Page is required."},{status:400});
  await client.execute({sql:"UPDATE linkedin_pages SET status='disconnected',updated_at=? WHERE id=? AND workspace_id=?",args:[Math.floor(Date.now()/1000),body.id,owner]});
  return NextResponse.json({disconnected:true});
}
