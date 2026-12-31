import { auth } from "@/lib/auth";
import { client } from "@/lib/db";
import { freshPrincipal, moduleAccessFor } from "@/lib/module-access";
import { NextResponse } from "next/server";
export async function GET() {
  const s = await auth();
  const u = s?.user?.id ? await freshPrincipal(s.user.id) : null;
  if (u?.role !== "super_admin")
    return NextResponse.json(
      { error: "Super Admin access required." },
      { status: 403 },
    );
  const [roles, posts, accounts, agents, recent, audit, admin, user] =
    await Promise.all([
      client.execute(
        "SELECT role,count(*) AS count FROM users WHERE deletion_pending=0 GROUP BY role",
      ),
      client.execute(
        "SELECT status,count(*) AS count FROM posts GROUP BY status",
      ),
      client.execute(
        "SELECT status,count(*) AS count FROM linkedin_accounts GROUP BY status",
      ),
      client.execute(
        "SELECT status,count(*) AS count FROM agents GROUP BY status",
      ),
      client.execute(
        "SELECT id,name,email,role,created_at FROM users WHERE deletion_pending=0 ORDER BY created_at DESC LIMIT 5",
      ),
      client.execute(
        "SELECT a.id,a.changes,a.created_at,u.name AS actor_name FROM application_module_audit a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 5",
      ),
      moduleAccessFor("admin"),
      moduleAccessFor("user"),
    ]);
  return NextResponse.json(
    {
      roles: roles.rows,
      posts: posts.rows,
      accounts: accounts.rows,
      agents: agents.rows,
      recent: recent.rows,
      audit: audit.rows,
      policies: { admin, user },
      updatedAt: Date.now(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
