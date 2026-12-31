import { NextRequest, NextResponse } from "next/server";
import { db, users } from "@/lib/db";
import { and, eq, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { deleteUserData } from "@/lib/user-deletion";
import { invalidateSessionUser } from "@/lib/auth-user";
import { accountManager, accountFields, AccountValidationError } from "@/lib/account-management";
import { canManageAccount, canAssignRole } from "@/lib/roles";

type Context = { params: Promise<{ id: string }> };
const forbidden = () => NextResponse.json({ error: "You cannot manage this account." }, { status: 403 });

export async function GET(_request: NextRequest, { params }: Context) {
  const actor = await accountManager();
  if (!actor) return forbidden();
  const { id } = await params;
  const user = await db.query.users.findFirst({ where: eq(users.id, id) });
  if (!user || !canManageAccount(actor, user)) return forbidden();
  return NextResponse.json({ id: user.id, name: user.name, email: user.email,
    plan: user.plan, role: user.role, isAdmin: user.isAdmin, twoFactorEnabled: user.twoFactorEnabled,
    linkedinProfileName: user.linkedinProfileName, createdAt: user.createdAt, updatedAt: user.updatedAt });
}

export async function PUT(request: NextRequest, { params }: Context) {
  try {
    const actor = await accountManager("edit");
    if (!actor) return forbidden();
    const { id } = await params;
    const existing = await db.query.users.findFirst({ where: eq(users.id, id) });
    if (!existing || !canManageAccount(actor, existing)) return forbidden();
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new AccountValidationError("Invalid account details.");
    const fields = accountFields(body, false);
    if (fields.role !== undefined && !canAssignRole(actor, fields.role)) return forbidden();
    if (body.plan !== undefined && (actor.role !== "super_admin" || !["free", "pro", "business"].includes(body.plan))) {
      return NextResponse.json({ error: "Only Super Admins can change account plans." }, { status: 403 });
    }
    if (fields.email && fields.email !== existing.email && await db.query.users.findFirst({ where: eq(users.email, fields.email) })) {
      return NextResponse.json({ error: "Email already in use." }, { status: 409 });
    }
    const patch: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (fields.name !== undefined) patch.name = fields.name;
    if (fields.email !== undefined) patch.email = fields.email;
    if (fields.role !== undefined) { patch.role = fields.role; patch.isAdmin = fields.role === "super_admin"; }
    if (body.plan !== undefined) {
      patch.plan = body.plan;
      if (body.plan === "free") { patch.isLifetimeDeal = false; patch.ltdSource = null; }
    }
    if (fields.password) {
      patch.password = await bcrypt.hash(fields.password, 12);
      patch.passwordChangedAt = new Date().toISOString();
    }
    const demotesSuper = existing.role === "super_admin" && fields.role !== undefined && fields.role !== "super_admin";
    // Compare-and-update the role and acting permission in one statement. A
    // last Super Admin cannot be removed, even by concurrent demotions.
    const updated = await db.update(users).set(patch).where(and(eq(users.id, id), eq(users.role, existing.role),
      eq(users.deletionPending, false),
      sql`EXISTS (SELECT 1 FROM users actor WHERE actor.id = ${actor.id} AND actor.role = ${actor.role} AND actor.deletion_pending = 0)`,
      demotesSuper ? sql`(SELECT count(*) FROM users WHERE role = 'super_admin' AND deletion_pending = 0) > 1` : undefined,
    )).returning({ id: users.id, name: users.name, email: users.email, plan: users.plan, role: users.role, isAdmin: users.isAdmin });
    if (!updated.length) return NextResponse.json({ error: "Account changed or the last Super Admin must be preserved. Refresh and try again." }, { status: 409 });
    invalidateSessionUser(id);
    return NextResponse.json({ success: true, user: updated[0] });
  } catch (error) {
    if (error instanceof AccountValidationError || error instanceof SyntaxError) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: "Could not update account." }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Context) {
  const actor = await accountManager("edit");
  if (!actor) return forbidden();
  const { id } = await params;
  const existing = await db.query.users.findFirst({ where: eq(users.id, id) });
  if (!existing || !canManageAccount(actor, existing)) return forbidden();
  if (existing.role === "super_admin") return NextResponse.json({ error: "Change this Super Admin to Admin or User before deleting it. You cannot delete yourself." }, { status: 400 });
  // Claim the account before asynchronous cleanup. Promotion and login are
  // refused while deletion is in progress; an Admin cannot race a promotion.
  const claimed = await db.update(users).set({ deletionPending: true }).where(and(eq(users.id, id),
    eq(users.role, existing.role), eq(users.deletionPending, false),
    sql`EXISTS (SELECT 1 FROM users actor WHERE actor.id = ${actor.id} AND actor.role = ${actor.role} AND actor.deletion_pending = 0)`,
  )).returning({ id: users.id });
  if (!claimed.length) return NextResponse.json({ error: "Account is changing. Refresh and try again." }, { status: 409 });
  invalidateSessionUser(id);
  try {
    await deleteUserData(id);
    invalidateSessionUser(id);
    return NextResponse.json({ success: true });
  } catch {
    await db.update(users).set({ deletionPending: false }).where(eq(users.id, id));
    return NextResponse.json({ error: "Could not delete the account. Please try again." }, { status: 500 });
  }
}
