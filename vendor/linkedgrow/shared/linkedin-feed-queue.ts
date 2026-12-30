import type { SyncDatabase } from "./insights-sync.ts";
import type { TrendResults } from "./linkedin-trends.ts";
export async function expireFeedRequests(client:SyncDatabase):Promise<void> {
  const now=Math.floor(Date.now()/1000);
  await client.execute({sql:"UPDATE linkedin_feed_requests SET status='failed',error='Feed reading was interrupted. Try Refresh my feed again.',step='Feed reading interrupted',updated_at=? WHERE status IN ('queued','running') AND updated_at<?",args:[now,now-15*60]});
}
export async function feedAccounts(client:SyncDatabase,workspaceId:string) {
  return (await client.execute({sql:"SELECT id,COALESCE(NULLIF(full_name,''),email,'LinkedIn account') AS label FROM linkedin_accounts WHERE workspace_id=? AND status='active' ORDER BY created_at",args:[workspaceId]})).rows;
}
export async function feedRequest(client:SyncDatabase,workspaceId:string,accountId:string) {
  await expireFeedRequests(client);
  const row=(await client.execute({sql:`SELECT f.id,f.linkedin_account_id,f.status,f.subject,f.days,f.step,f.scanned,f.result_json,f.error,f.requested_at,f.updated_at
    FROM linkedin_feed_requests f JOIN linkedin_accounts a ON a.id=f.linkedin_account_id
    WHERE f.workspace_id=? AND a.workspace_id=? AND a.id=? AND a.status='active'`,args:[workspaceId,workspaceId,accountId]})).rows[0];
  if(!row)return null;
  let result:TrendResults|null=null;
  try {result=typeof row.result_json==='string'?JSON.parse(row.result_json):null;}catch{}
  return {id:String(row.id),linkedin_account_id:String(row.linkedin_account_id),status:String(row.status),
    subject:String(row.subject),days:Number(row.days),step:String(row.step),scanned:Number(row.scanned),
    error:String(row.error||''),requested_at:Number(row.requested_at),updated_at:Number(row.updated_at),result};
}
export async function queueFeedRequest(client:SyncDatabase,workspaceId:string,accountId:string,subject:string,days:number) {
  await expireFeedRequests(client);
  const now=Math.floor(Date.now()/1000);
  const result=await client.execute({sql:`INSERT INTO linkedin_feed_requests(linkedin_account_id,id,workspace_id,status,subject,days,requested_at,updated_at)
    SELECT id,?,workspace_id,'queued',?,?,?,? FROM linkedin_accounts WHERE id=? AND workspace_id=? AND status='active'
    ON CONFLICT(linkedin_account_id) DO UPDATE SET id=excluded.id,status='queued',subject=excluded.subject,days=excluded.days,
      step='Waiting for the LinkedIn session',scanned=0,result_json=NULL,error='',requested_at=excluded.requested_at,updated_at=excluded.updated_at
    WHERE linkedin_feed_requests.workspace_id=excluded.workspace_id AND linkedin_feed_requests.status NOT IN ('queued','running')
    RETURNING id`,args:[crypto.randomUUID(),subject,days,now,now,accountId,workspaceId]});
  const job=await feedRequest(client,workspaceId,accountId);
  return {job,created:result.rows.length>0};
}
