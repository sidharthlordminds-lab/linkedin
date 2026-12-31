export const APPLICATION_ROLES = ["super_admin", "admin", "user"] as const;
export type ApplicationRole = typeof APPLICATION_ROLES[number];
export const ROLE_LABELS: Record<ApplicationRole, string> = {
  super_admin: "Super Admin", admin: "Admin", user: "User",
};
export function isApplicationRole(value: unknown): value is ApplicationRole {
  return typeof value === "string" && APPLICATION_ROLES.includes(value as ApplicationRole);
}
export function roleOf(account: { role?: unknown } | null | undefined): ApplicationRole {
  return isApplicationRole(account?.role) ? account.role : "user";
}
export function canManageUsers(account: { role?: unknown } | null | undefined): boolean {
  return roleOf(account) !== "user";
}
export function canManageAccount(actor: { id: string; role?: unknown }, target: { id: string; role?: unknown }): boolean {
  if (actor.id === target.id) return false;
  return roleOf(actor) === "super_admin" || (roleOf(actor) === "admin" && roleOf(target) === "user");
}
export function canAssignRole(actor: { role?: unknown }, role: unknown): role is ApplicationRole {
  return isApplicationRole(role) && (roleOf(actor) === "super_admin" || (roleOf(actor) === "admin" && role === "user"));
}
