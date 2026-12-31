import {
  resolvePermissions,
  accessFromPermissions,
  type ModulePermissions,
  type ModulePermission,
} from "../../shared/admin-permissions";
import { client } from "./db";
import {
  allModules,
  MODULES,
  type ModuleAccess,
} from "../../shared/module-policy";
import { roleOf } from "./roles";
export async function moduleAccessFor(role: string): Promise<ModuleAccess> {
  const access = allModules();
  if (role === "super_admin") return access;
  const rows = await client.execute({
    sql: "SELECT module_key,enabled FROM application_module_access WHERE role=?",
    args: [roleOf({ role })],
  });
  for (const r of rows.rows)
    if (MODULES.some((m) => m.id === r.module_key))
      access[r.module_key as keyof ModuleAccess] = r.enabled === 1;
  if (role === "user") access.user_management = false;
  return access;
}
export async function freshPrincipal(id: string) {
  const r = await client.execute({
    sql: "SELECT id,role,deletion_pending,session_version FROM users WHERE id=? AND account_disabled=0 AND approval_status='approved'",
    args: [id],
  });
  const row = r.rows[0];
  return row && !row.deletion_pending
    ? { sessionVersion: Number(row.session_version), id: String(row.id), role: roleOf({ role: row.role }) }
    : null;
}

export async function permissionsFor(
  role: string,
  userId?: string,
): Promise<ModulePermissions> {
  const access = await moduleAccessFor(role);
  const overrides: Partial<Record<keyof ModuleAccess, ModulePermission>> = {};
  if (role === "admin" && userId) {
    const r = await client.execute({
      sql: "SELECT module_key,visible,can_edit FROM admin_module_permissions WHERE user_id=?",
      args: [userId],
    });
    for (const row of r.rows)
      if (MODULES.some((m) => m.id === row.module_key))
        overrides[row.module_key as keyof ModuleAccess] = {
          visible: row.visible === 1,
          edit: row.can_edit === 1,
        };
  }
  return resolvePermissions(access, overrides);
}
export async function accessFor(
  role: string,
  userId: string,
): Promise<ModuleAccess> {
  return accessFromPermissions(await permissionsFor(role, userId));
}
