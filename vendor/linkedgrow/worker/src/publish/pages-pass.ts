import {moduleWorkAllowed} from "../module-access.ts";
import { db, requestReSignIn } from "../db.ts";
import { accountConnection } from "../proxy/allocation.ts";
import { openSession,closeSession,isSignedIn } from "../browser/driver.ts";
import { timezoneForCountry } from "../browser/fingerprint.ts";
import { takeSlot,NoSlotError } from "../safety/slots.ts";
import { withWatchdog } from "../safety/watchdog.ts";
import { currentRun } from "../safety/run-context.ts";
import { withAddress,groupKey } from "../safety/ip-lock.ts";
import { inspectCompanyPage,readManagedCompanyPages } from "../linkedin/company-pages.ts";
import { logError } from "../logger.ts";

export async function pagesPass():Promise<void> {
  const now=Math.floor(Date.now()/1000);
  await db().execute({sql:"UPDATE linkedin_pages SET status='failed',error='The Page check was interrupted. Reconnect the Page to try again.',updated_at=? WHERE status='checking' AND updated_at<?",args:[now,now-10*60]});
  const jobs=(await db().execute(`SELECT p.*,a.country,a.status AS account_status FROM linkedin_pages p JOIN linkedin_accounts a ON a.id=p.linkedin_account_id AND a.workspace_id=p.workspace_id WHERE p.status='queued' ORDER BY p.updated_at LIMIT 3`)).rows;
  for(const job of jobs){
    if(!await moduleWorkAllowed(String(job.workspace_id),["linkedin"]))continue;
    const id=String(job.id),accountId=String(job.linkedin_account_id);let lease;
    try{lease=takeSlot(accountId);}catch(error){if(error instanceof NoSlotError)continue;throw error;}
    try {
      const claim=await db().execute({sql:"UPDATE linkedin_pages SET status='checking',updated_at=? WHERE id=? AND status='queued' RETURNING id",args:[now,id]});
      if(!claim.rows.length)continue;
      if(job.account_status!=='active')throw new Error('Reconnect this LinkedIn account before connecting its Page.');
      await withWatchdog(async()=>{
        const connection=await accountConnection(accountId);
        if(!connection)throw new Error('The LinkedIn account connection is unavailable.');
        const session=await openSession({linkedinAccountId:accountId,country:String(job.country),timezone:timezoneForCountry(String(job.country))},connection.proxy);
        let closed=false;const close=async()=>{if(closed)return;closed=true;await closeSession(session);};
        const run=currentRun();if(run)run.closeBrowser=close;
        try{
          if(!await isSignedIn(session.context)){await requestReSignIn(accountId,'Sign in again to connect your company Page.');throw new Error('LinkedIn needs sign-in. Reconnect your account first.');}
          if(job.page_url==='discover:managed') {
            const found=await withAddress(groupKey(accountId),()=>readManagedCompanyPages(session.page));
            for(const candidate of found) {
              await db().execute({sql:`INSERT INTO linkedin_pages(id,workspace_id,linkedin_account_id,page_url,name,created_at,updated_at) VALUES(?,?,?,?,?,?,?)
                ON CONFLICT(workspace_id,linkedin_account_id,page_url) DO UPDATE SET status='queued',error='',updated_at=excluded.updated_at
                WHERE linkedin_pages.status='failed'`,args:[crypto.randomUUID(),String(job.workspace_id),accountId,candidate.url,candidate.name,now,now]});
            }
            await db().execute({sql:"UPDATE linkedin_pages SET status='completed',error=?,updated_at=? WHERE id=? AND status='checking'",args:[found.length ? `${found.length} managed Page${found.length===1?'':'s'} found. Checking publishing access.` : 'No managed Pages were visible in My pages or the Me menu for this account.',Math.floor(Date.now()/1000),id]});
            return;
          }
          const page=await withAddress(groupKey(accountId),()=>inspectCompanyPage(session.page,String(job.page_url),undefined,job.name?String(job.name):undefined));
          await db().execute({sql:"UPDATE linkedin_pages SET status='connected',organization_id=?,name=?,error='',updated_at=? WHERE id=? AND status='checking'",args:[page.organizationId,page.name,Math.floor(Date.now()/1000),id]});
        }finally{await close();}
      });
    }catch(error){
      logError('Company Page connection failed',error,{accountId});
      const message=error instanceof Error?error.message:'Could not verify this company Page.';
      await db().execute({sql:"UPDATE linkedin_pages SET status='failed',error=?,updated_at=? WHERE id=? AND status='checking'",args:[message.slice(0,500),Math.floor(Date.now()/1000),id]});
    }finally{lease.release();}
  }
}
