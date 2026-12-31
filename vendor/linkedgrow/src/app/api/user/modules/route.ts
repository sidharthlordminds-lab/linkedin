import {accessFromPermissions} from "../../../../../shared/admin-permissions";
import { auth } from "@/lib/auth";
import { freshPrincipal, permissionsFor } from "@/lib/module-access";
import { NextResponse } from "next/server";
export async function GET() {
  const session = await auth();
  const user = session?.user?.id ? await freshPrincipal(session.user.id) : null;
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const permissions=await permissionsFor(user.role,user.id);
  if (session?.user?.viewAsActorId) {
    for (const permission of Object.values(permissions)) permission.edit = false;
  }
  return NextResponse.json(
    { id:user.id, role: user.role, access: accessFromPermissions(permissions), permissions },
    { headers: { "Cache-Control": "no-store" } },
  );
}
