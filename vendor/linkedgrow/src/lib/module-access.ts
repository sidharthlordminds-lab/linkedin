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
  if(role === "user") access.user_management=false;
  return access;
}
export async function freshPrincipal(id: string) {
  const r = await client.execute({
    sql: "SELECT id,role,deletion_pending FROM users WHERE id=?",
    args: [id],
  });
  const row = r.rows[0];
  return row && !row.deletion_pending
    ? { id: String(row.id), role: roleOf({ role: row.role }) }
    : null;
}
