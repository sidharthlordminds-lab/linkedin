import { auth } from "@/lib/auth";
import { client, db, users } from "@/lib/db";
import { freshPrincipal } from "@/lib/module-access";
import { createSessionToken, sessionCookieName, sessionCookieOptions } from "@/lib/session-cookie";
import { requireAuthSecret } from "@/lib/two-factor-challenge";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

async function actor() {
  const session = await auth();
  const id = session?.user?.viewAsActorId || session?.user?.id;
  const principal = id ? await freshPrincipal(id) : null;
  return principal?.role === "super_admin" ? principal : null;
}

export async function GET() {
  if (!(await actor())) return NextResponse.json({error:"Forbidden"},{status:403});
  const result = await client.execute("SELECT id,name,email,role FROM users WHERE role IN ('admin','user') AND account_disabled=0 AND approval_status='approved' AND deletion_pending=0 ORDER BY name,email LIMIT 500");
  return NextResponse.json({accounts:result.rows},{headers:{"Cache-Control":"no-store"}});
}

export async function POST(request: NextRequest) {
  const principal = await actor();
  if (!principal) return NextResponse.json({error:"Forbidden"},{status:403});
  const body = await request.json().catch(() => null);
  if (body?.id !== null && typeof body?.id !== "string") return NextResponse.json({error:"Choose an account."},{status:400});
  const targetId = body.id || principal.id;
  const target = await db.query.users.findFirst({where:eq(users.id,targetId)});
  if (!target || target.accountDisabled || target.approvalStatus !== "approved" || target.deletionPending ||
      (targetId !== principal.id && !["admin","user"].includes(target.role)))
    return NextResponse.json({error:"Account unavailable."},{status:404});
  const token = await createSessionToken(target,requireAuthSecret(),targetId === principal.id ? undefined : principal.id);
  const response = NextResponse.json({success:true,viewing:targetId !== principal.id});
  response.cookies.set(sessionCookieName(),token,sessionCookieOptions());
  return response;
}
