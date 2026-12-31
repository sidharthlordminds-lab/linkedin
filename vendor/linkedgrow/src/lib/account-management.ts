import type {PermissionAction} from "../../shared/admin-permissions";
import {permissionsFor} from "./module-access";
import { auth } from "./auth";
import { db, users } from "./db";
import { eq } from "drizzle-orm";
import { canManageUsers, isApplicationRole, type ApplicationRole } from "./roles";

/** Refresh the acting role for every management request, not just the JWT cache. */
export async function accountManager(action:PermissionAction="visible") {
  const session = await auth();
  if (!session?.user?.id) return null;
  const [actor] = await db.select({ id: users.id, role: users.role, deletionPending: users.deletionPending, accountDisabled: users.accountDisabled }).from(users).where(eq(users.id, session.user.id)).limit(1);
  return actor && !actor.deletionPending && !actor.accountDisabled && canManageUsers(actor) && (await permissionsFor(actor.role,actor.id)).user_management[action] ? actor : null;
}

export class AccountValidationError extends Error {}
export function accountFields(body: Record<string, unknown>, creating: boolean) {
  const fail = (message: string): never => { throw new AccountValidationError(message); };
  if (Object.hasOwn(body, "isAdmin")) fail("Choose an application role instead of the legacy admin flag.");
  const fields: { name?: string | null; email?: string; password?: string; role?: ApplicationRole } = {};
  if (creating || body.name !== undefined) {
    if (body.name !== undefined && body.name !== null && typeof body.name !== "string") fail("Name must be text.");
    fields.name = typeof body.name === "string" ? body.name.trim().slice(0, 100) || null : null;
  }
  if (creating || body.email !== undefined) {
    if (typeof body.email !== "string") fail("A valid email is required.");
    const email = (body.email as string).trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("A valid email is required.");
    fields.email = email;
  }
  if (creating || body.password !== undefined) {
    if (typeof body.password !== "string") fail("Password is required.");
    const password = body.password as string;
    if (creating || password !== "") {
      if (password.length < 8 || password.length > 128 || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
        fail("Use an 8–128 character password with an uppercase letter and a number.");
      }
      fields.password = password;
    }
  }
  if (creating || body.role !== undefined) {
    const role = body.role ?? "user";
    if (!isApplicationRole(role)) fail("Choose Super Admin, Admin or User.");
    fields.role = role as ApplicationRole;
  }
  return fields;
}
