import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db, instanceSettings, linkedinAccounts, proxyAllocations } from "@/lib/db";
import { isSelfHosted } from "@/lib/edition";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSelfHosted()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const owns = and(eq(linkedinAccounts.id, id), eq(linkedinAccounts.workspaceId, session.user.id));
  try {
    const result = await db.transaction(async (tx) => {
      const [account] = await tx.select({
        mode: linkedinAccounts.connectionMode,
        status: linkedinAccounts.status,
        method: linkedinAccounts.loginMethod,
        attempts: linkedinAccounts.signInAttempts,
        session: linkedinAccounts.sessionRef,
      }).from(linkedinAccounts).where(owns).limit(1);
      if (!account) return { error: "Account not found", status: 404 };
      if (account.mode === "direct") return { ok: true, status: 200 };
      if (account.status !== "pending" || account.method !== "password" || account.attempts || account.session) {
        return { error: "Only an account waiting for its first sign-in can switch to a direct connection.", status: 409 };
      }
      const [settings] = await tx.select({ key: instanceSettings.proxySellerKeyEncrypted })
        .from(instanceSettings).where(eq(instanceSettings.id, 1));
      const queued = await tx.select({ status: proxyAllocations.status, order: proxyAllocations.providerRef })
        .from(proxyAllocations).where(eq(proxyAllocations.linkedinAccountId, id));
      // Only discard an unpaid placeholder while there is no supplier able
      // to place the order. An active address or existing order stays bound.
      if (queued.some((row) => row.status !== "ordering" || row.order) || (queued.length && settings?.key)) {
        return { error: "This account already has an address or an order in progress.", status: 409 };
      }
      await tx.update(linkedinAccounts).set({
        connectionMode: "direct",
        proxyAllocationId: null,
        statusReason: "Waiting to sign in over this computer's connection.",
        updatedAt: new Date(),
      }).where(owns);
      if (queued.length) await tx.delete(proxyAllocations).where(eq(proxyAllocations.linkedinAccountId, id));
      return { ok: true, status: 200 };
    });
    return NextResponse.json(result, { status: result.status });
  } catch {
    return NextResponse.json({ error: "Could not update the account connection." }, { status: 500 });
  }
}
