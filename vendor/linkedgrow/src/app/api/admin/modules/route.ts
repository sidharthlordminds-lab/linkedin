import { auth } from "@/lib/auth";
import { client } from "@/lib/db";
import { freshPrincipal, moduleAccessFor } from "@/lib/module-access";
import { MODULES } from "../../../../../shared/module-policy";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
async function owner() {
  const s = await auth();
  const u = s?.user?.id ? await freshPrincipal(s.user.id) : null;
  return u?.role === "super_admin" ? u : null;
}
export async function GET() {
  if (!(await owner()))
    return NextResponse.json(
      { error: "Super Admin access required." },
      { status: 403 },
    );
  const [admin, user, audit] = await Promise.all([
    moduleAccessFor("admin"),
    moduleAccessFor("user"),
    client.execute(
      "SELECT a.id,a.changes,a.created_at,u.name AS actor_name FROM application_module_audit a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 10",
    ),
  ]);
  return NextResponse.json(
    { modules: MODULES, policies: { admin, user }, audit: audit.rows },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function PUT(req: NextRequest) {
  const actor = await owner();
  if (!actor)
    return NextResponse.json(
      { error: "Super Admin access required." },
      { status: 403 },
    );
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid settings." }, { status: 400 });
  }
  if (
    !Array.isArray(body?.changes) ||
    body.changes.length < 1 ||
    body.changes.length > MODULES.length * 2
  )
    return NextResponse.json(
      { error: "Choose module settings to update." },
      { status: 400 },
    );
  const seen = new Set<string>();
  for (const c of body.changes) {
    if (
      !c ||
      !["admin", "user"].includes(c.role) ||
      !MODULES.some((m) => m.id === c.module) ||
      typeof c.enabled !== "boolean" ||
      (c.role === "user" && c.module === "user_management" && c.enabled) ||
      seen.has(c.role + ":" + c.module)
    )
      return NextResponse.json(
        { error: "Invalid module or role." },
        { status: 400 },
      );
    seen.add(c.role + ":" + c.module);
  }
  const now = Date.now();
  await client.batch(
    [
      ...body.changes.map(
        (c: { role: string; module: string; enabled: boolean }) => ({
          sql: "INSERT INTO application_module_access(role,module_key,enabled,updated_by,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(role,module_key) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=excluded.updated_at",
          args: [c.role, c.module, c.enabled ? 1 : 0, actor.id, now],
        }),
      ),
      {
        sql: "INSERT INTO application_module_audit(id,actor_id,changes,created_at) VALUES(?,?,?,?)",
        args: [randomUUID(), actor.id, JSON.stringify(body.changes), now],
      },
    ],
    "write",
  );
  return NextResponse.json({ success: true });
}
