import type { SyncDatabase } from "./insights-sync.ts";

export function normalizeCompanyPageUrl(value: unknown): string {
  if (typeof value !== "string" || value.length > 300) throw new Error("Enter a LinkedIn company Page URL.");
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error("Enter a LinkedIn company Page URL."); }
  const match = /^\/company\/([a-zA-Z0-9_-]{1,100})\/?$/.exec(url.pathname);
  if (url.protocol !== "https:" || !["linkedin.com", "www.linkedin.com"].includes(url.hostname) || url.username || url.password || url.port || url.search || url.hash || !match) {
    throw new Error("Use a Page URL such as https://www.linkedin.com/company/your-company/.");
  }
  return `https://www.linkedin.com/company/${match[1]!.toLowerCase()}/`;
}

export async function resolvePageDestination(db: SyncDatabase, workspaceId: string, accountId: unknown, pageId: unknown) {
  if (pageId === null || pageId === undefined) return null;
  if (typeof pageId !== "string" || !pageId || pageId.length > 100) throw new Error("Choose a connected company Page.");
  const page = (await db.execute({sql: `SELECT p.id,p.name,p.organization_id,p.linkedin_account_id FROM linkedin_pages p
    JOIN linkedin_accounts a ON a.id=p.linkedin_account_id AND a.workspace_id=p.workspace_id
    WHERE p.id=? AND p.workspace_id=? AND p.status='connected' AND a.status='active'`, args:[pageId,workspaceId]})).rows[0];
  if (!page || !/^\d+$/.test(String(page.organization_id ?? ""))) throw new Error("This company Page is not connected. Reconnect it in LinkedIn accounts.");
  if (accountId !== null && accountId !== undefined && accountId !== page.linkedin_account_id) throw new Error("This Page belongs to a different connected LinkedIn account.");
  return { linkedinPageId: String(page.id), linkedinPageName: String(page.name), linkedinAccountId: String(page.linkedin_account_id), organizationId: String(page.organization_id) };
}
