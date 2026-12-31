import { auth } from "@/lib/auth";
import { client } from "@/lib/db";
import {
  freshPrincipal,
  moduleAccessFor,
  permissionsFor,
} from "@/lib/module-access";
import { MODULES, type ModuleId } from "../../../../../shared/module-policy";
import { normalizePermissions } from "../../../../../shared/admin-permissions";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
async function owner() {
  const s = await auth();
  const u = s?.user?.id ? await freshPrincipal(s.user.id) : null;
  return u?.role === "super_admin" ? u : null;
}
export async function GET(request: NextRequest) {
  if (!(await owner()))
    return NextResponse.json(
      { error: "Only Super Admins can manage Admin permissions." },
      { status: 403 },
    );
  const id = request.nextUrl.searchParams.get("id");
  const admins = await client.execute(
    "SELECT u.id,u.name,u.email,u.account_disabled,u.session_version,COALESCE(r.revision,0) AS revision FROM users u LEFT JOIN admin_permission_revisions r ON r.user_id=u.id WHERE u.role='admin' AND u.deletion_pending=0 ORDER BY u.name,u.email",
  );
  const roleAccess = await moduleAccessFor("admin");
  if (!id)
    return NextResponse.json(
      { admins: admins.rows, modules: MODULES, roleAccess },
      { headers: { "Cache-Control": "no-store" } },
    );
  const admin = admins.rows.find((a) => a.id === id);
  if (!admin)
    return NextResponse.json(
      { error: "Choose an active Admin account." },
      { status: 404 },
    );
  const [rows, effective, audit] = await Promise.all([
    client.execute({
      sql: "SELECT module_key,visible,can_edit FROM admin_module_permissions WHERE user_id=?",
      args: [id],
    }),
    permissionsFor("admin", id),
    client.execute({
      sql: "SELECT a.id,a.changes,a.created_at,u.name AS actor_name FROM admin_permission_audit a LEFT JOIN users u ON u.id=a.actor_id WHERE a.target_id=? ORDER BY a.created_at DESC LIMIT 10",
      args: [id],
    }),
  ]);
  const raw = Object.fromEntries(
    MODULES.map((m) => {
      const r = rows.rows.find((r) => r.module_key === m.id);
      return [
        m.id,
        r
          ? { visible: r.visible === 1, edit: r.can_edit === 1 }
          : { visible: true, edit: true },
      ];
    }),
  );
  return NextResponse.json(
    {
      admin,
      permissions: raw,
      effective,
      roleAccess,
      inherited: !rows.rows.length,
      audit: audit.rows,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function PUT(request: NextRequest) {
  const actor = await owner();
  if (!actor)
    return NextResponse.json(
      { error: "Only Super Admins can manage Admin permissions." },
      { status: 403 },
    );
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid permission settings." },
      { status: 400 },
    );
  }
  const valid =
    (body?.reset === undefined || typeof body.reset === "boolean") &&
    typeof body?.id === "string" &&
    Number.isSafeInteger(body.revision) &&
    body.revision >= 0;
  const p = body?.permissions;
  if (
    !valid ||
    (!body.reset &&
      (!p ||
        typeof p !== "object" ||
        Array.isArray(p) ||
        Object.keys(p).length !== MODULES.length ||
        !Object.keys(p).every((k) => MODULES.some((m) => m.id === k)) ||
        !MODULES.every(
          (m) =>
            typeof p[m.id]?.visible === "boolean" &&
            typeof p[m.id]?.edit === "boolean",
        )))
  )
    return NextResponse.json(
      {
        error:
          "Supply View/Edit settings for every CIT module and the current revision.",
      },
      { status: 400 },
    );
  const permissions = body.reset ? null : normalizePermissions(p);
  const tx = await client.transaction("write");
  try {
    const a = await tx.execute({
      sql: "SELECT role,deletion_pending FROM users WHERE id=?",
      args: [actor.id],
    });
    const u = await tx.execute({
      sql: "SELECT role,deletion_pending FROM users WHERE id=?",
      args: [body.id],
    });
    if (a.rows[0]?.role !== "super_admin" || a.rows[0]?.deletion_pending) {
      await tx.rollback();
      return NextResponse.json(
        { error: "Super Admin access required." },
        { status: 403 },
      );
    }
    if (
      u.rows[0]?.role !== "admin" ||
      u.rows[0]?.deletion_pending ||
      body.id === actor.id
    ) {
      await tx.rollback();
      return NextResponse.json(
        { error: "Permissions can only be assigned to another Admin account." },
        { status: 400 },
      );
    }
    const revision = Number(
      (
        await tx.execute({
          sql: "SELECT revision FROM admin_permission_revisions WHERE user_id=?",
          args: [body.id],
        })
      ).rows[0]?.revision ?? 0,
    );
    if (revision !== body.revision) {
      await tx.rollback();
      return NextResponse.json(
        {
          error:
            "Permissions changed elsewhere. Refresh this Admin before saving.",
        },
        { status: 409 },
      );
    }
    await tx.execute({
      sql: "DELETE FROM admin_module_permissions WHERE user_id=?",
      args: [body.id],
    });
    const now = Date.now();
    if (permissions)
      for (const m of MODULES)
        await tx.execute({
          sql: "INSERT INTO admin_module_permissions(user_id,module_key,visible,can_edit,updated_by,updated_at) VALUES(?,?,?,?,?,?)",
          args: [
            body.id,
            m.id,
            permissions[m.id].visible ? 1 : 0,
            permissions[m.id].edit ? 1 : 0,
            actor.id,
            now,
          ],
        });
    await tx.execute({
      sql: "INSERT INTO admin_permission_revisions(user_id,revision) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision",
      args: [body.id, revision + 1],
    });
    await tx.execute({
      sql: "INSERT INTO admin_permission_audit(id,actor_id,target_id,changes,created_at) VALUES(?,?,?,?,?)",
      args: [
        randomUUID(),
        actor.id,
        body.id,
        JSON.stringify({ reset: !!body.reset, permissions }),
        now,
      ],
    });
    await tx.commit();
    return NextResponse.json({ success: true, revision: revision + 1 });
  } catch {
    await tx.rollback();
    return NextResponse.json(
      { error: "Could not save Admin permissions." },
      { status: 500 },
    );
  } finally {
    tx.close();
  }
}

export async function PATCH(request: NextRequest) {
  const actor = await owner();
  if (!actor) return NextResponse.json({error:"Super Admin access required."},{status:403});
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string" || typeof body.disabled !== "boolean" || !Number.isSafeInteger(body.version))
    return NextResponse.json({error:"Invalid account status."},{status:400});
  const tx = await client.transaction("write");
  try {
    const result = await tx.execute({
      sql: `UPDATE users SET account_disabled=?, session_version=session_version+1
        WHERE id=? AND role='admin' AND deletion_pending=0 AND session_version=? AND account_disabled<>?
        AND EXISTS(SELECT 1 FROM users WHERE id=? AND role='super_admin' AND account_disabled=0 AND deletion_pending=0)`,
      args:[Number(body.disabled),body.id,body.version,Number(body.disabled),actor.id]
    });
    if (!result.rowsAffected) {
      await tx.rollback();
      return NextResponse.json({error:"Account changed. Refresh before trying again."},{status:409});
    }
    await tx.execute({sql:"INSERT INTO admin_permission_audit(id,actor_id,target_id,changes,created_at) VALUES(?,?,?,?,?)",
      args:[randomUUID(),actor.id,body.id,JSON.stringify({status:body.disabled?"Disabled":"Enabled"}),Date.now()]});
    await tx.commit();
    return NextResponse.json({success:true});
  } finally { tx.close(); }
}
