/** Shared SQL for authenticated API requests and the worker queue. */
export interface SyncDatabase {
  execute(statement: string | { sql: string; args: (string | number | null)[] }): Promise<{ rows: Record<string, unknown>[] }>;
}

export type InsightsSyncKind = "posts" | "account";

export async function queueInsightsSync(client: SyncDatabase, workspaceId: string, kind: InsightsSyncKind = "posts") {
  const now = Math.floor(Date.now() / 1000);
  await expireInsightsSync(client);
  const accounts = (await client.execute({sql: "SELECT id FROM linkedin_accounts WHERE workspace_id = ? AND status = 'active'", args:[workspaceId]})).rows;
  for (const account of accounts) {
    await client.execute({
      sql: `INSERT INTO linkedin_sync_requests (linkedin_account_id,id,workspace_id,status,requested_at,updated_at,kind,step)
            SELECT id,?,workspace_id,'queued',?,?,?,'Waiting for the LinkedIn session' FROM linkedin_accounts WHERE id=? AND workspace_id=? AND status='active'
            ON CONFLICT(linkedin_account_id) DO UPDATE SET id=excluded.id,status='queued',requested_at=excluded.requested_at,
              updated_at=excluded.updated_at,kind=excluded.kind,step=excluded.step,cursor='',checked=0,refreshed=0,deleted=0,unreadable=0,message=''
            WHERE linkedin_sync_requests.workspace_id=excluded.workspace_id AND linkedin_sync_requests.status NOT IN ('queued','running')`,
      args:[crypto.randomUUID(),now,now,kind,String(account.id),workspaceId],
    });
  }
  return accounts.length;
}

export async function expireInsightsSync(client: SyncDatabase) {
  const now = Math.floor(Date.now()/1000);
  await client.execute({sql: `UPDATE linkedin_sync_requests SET status='failed',message='Sync interrupted or worker unavailable. Try Sync Now again.',updated_at=?
    WHERE status IN ('queued','running') AND updated_at < ?`,args:[now,now-30*60]});
}

export async function insightsSyncStatus(client: SyncDatabase, workspaceId: string) {
  await expireInsightsSync(client);
  return (await client.execute({sql: `SELECT s.id,s.kind,s.step,s.status,s.checked,s.refreshed,s.deleted,s.unreadable,s.message,s.requested_at,s.updated_at
    FROM linkedin_sync_requests s JOIN linkedin_accounts a ON a.id=s.linkedin_account_id
    WHERE s.workspace_id=? AND a.workspace_id=? ORDER BY s.requested_at DESC`,args:[workspaceId,workspaceId]})).rows;
}
