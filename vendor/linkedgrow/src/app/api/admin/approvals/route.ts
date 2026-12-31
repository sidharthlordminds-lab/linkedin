import { auth } from "@/lib/auth";
import { client } from "@/lib/db";
import { freshPrincipal } from "@/lib/module-access";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

async function superAdmin() {
  const session = await auth();
  const principal = session?.user?.id ? await freshPrincipal(session.user.id) : null;
  return principal?.role === "super_admin" ? principal : null;
}

export async function GET(request: NextRequest) {
  if (!(await superAdmin())) return NextResponse.json({error:"Forbidden"},{status:403});
  if (request.nextUrl.searchParams.has("count")) {
    const result = await client.execute("SELECT count(*) AS count FROM users WHERE role='user' AND approval_status='pending' AND deletion_pending=0");
    return NextResponse.json({count:Number(result.rows[0]?.count ?? 0)},{headers:{"Cache-Control":"no-store"}});
  }
  const users = await client.execute("SELECT id,name,email,created_at,approval_status FROM users WHERE role='user' AND approval_status IN ('pending','rejected') AND deletion_pending=0 ORDER BY created_at DESC");
  return NextResponse.json({users:users.rows},{headers:{"Cache-Control":"no-store"}});
}

export async function PATCH(request:NextRequest) {
  const actor=await superAdmin();
  if (!actor) return NextResponse.json({error:"Forbidden"},{status:403});
  const body=await request.json().catch(()=>null);
  if(typeof body?.id!=="string" || !["approved","rejected"].includes(body.status))
    return NextResponse.json({error:"Invalid approval request"},{status:400});
  const tx=await client.transaction("write");
  try {
    const changed=await tx.execute({
      sql:"UPDATE users SET approval_status=?, session_version=session_version+1 WHERE id=? AND role='user' AND approval_status='pending' AND deletion_pending=0 AND EXISTS(SELECT 1 FROM users WHERE id=? AND role='super_admin' AND account_disabled=0 AND approval_status='approved' AND deletion_pending=0)",
      args:[body.status,body.id,actor.id]
    });
    if (!changed.rowsAffected) {
      await tx.rollback();
      return NextResponse.json({error:"This request is no longer pending. Refresh the list."},{status:409});
    }
    await tx.execute({sql:"INSERT INTO signup_approval_audit(id,actor_id,target_id,status,created_at) VALUES(?,?,?,?,?)",args:[randomUUID(),actor.id,body.id,body.status,Date.now()]});
    await tx.commit();
    return NextResponse.json({success:true});
  } finally { tx.close(); }
}
