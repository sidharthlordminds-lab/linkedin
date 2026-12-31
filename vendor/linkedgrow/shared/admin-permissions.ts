import {
  MODULES,
  requiredModules,
  type ModuleAccess,
  type ModuleId,
} from "./module-policy.ts";
export type ModulePermission = { visible: boolean; edit: boolean };
export type ModulePermissions = Record<ModuleId, ModulePermission>;
export type PermissionAction = "visible" | "edit";
export const permissionAction = (method: string): PermissionAction =>
  ["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase())
    ? "visible"
    : "edit";
export function normalizePermissions(
  raw: Partial<Record<ModuleId, Partial<ModulePermission>>>,
): ModulePermissions {
  return Object.fromEntries(
    MODULES.map((m) => {
      const edit = raw[m.id]?.edit === true;
      return [m.id, { visible: raw[m.id]?.visible === true || edit, edit }];
    }),
  ) as ModulePermissions;
}
/** No override means inherit role access, keeping existing Admins compatible. */
export function resolvePermissions(
  access: ModuleAccess,
  overrides: Partial<Record<ModuleId, ModulePermission>> = {},
): ModulePermissions {
  const result = Object.fromEntries(
    MODULES.map((m) => {
      const p = overrides[m.id];
      const edit = access[m.id] && (p ? p.edit === true : true);
      return [
        m.id,
        {
          visible: access[m.id] && (p ? p.visible === true || edit : true),
          edit,
        },
      ];
    }),
  ) as ModulePermissions;
  for (const m of MODULES) {
    const parent =
      (m.group === "LinkedIn" && m.id !== "linkedin") || m.id === "team"
        ? "linkedin"
        : m.group === "Business" && m.id !== "crm"
          ? "crm"
          : null;
    if (parent) {
      result[m.id].visible &&= result[parent].visible;
      result[m.id].edit &&= result[parent].edit && result[m.id].visible;
    }
  }
  return result;
}
export const accessFromPermissions = (
  permissions: ModulePermissions,
): ModuleAccess =>
  Object.fromEntries(
    MODULES.map((m) => [m.id, permissions[m.id].visible]),
  ) as ModuleAccess;
export const deniedPermission = (
  permissions: ModulePermissions,
  path: string,
  method = "GET",
) =>
  requiredModules(path).find(
    (m) => !permissions[m].visible || !permissions[m][permissionAction(method)],
  );
export const mcpPermissionAction = (name: string): PermissionAction =>
  /^(list_|get_)/.test(name) || name === "agent_analytics" ? "visible" : "edit";
