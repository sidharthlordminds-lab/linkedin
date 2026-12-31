import { auth } from "@/lib/auth";
import { freshPrincipal, moduleAccessFor } from "@/lib/module-access";
import { NextResponse } from "next/server";
export async function GET() {
  const session = await auth();
  const user = session?.user?.id ? await freshPrincipal(session.user.id) : null;
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(
    { id:user.id, role: user.role, access: await moduleAccessFor(user.role) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
