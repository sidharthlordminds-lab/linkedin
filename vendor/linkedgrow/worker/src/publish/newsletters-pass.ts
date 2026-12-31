import {moduleWorkAllowed} from "../module-access.ts";
import { db, requestReSignIn } from "../db.ts";
import { accountConnection } from "../proxy/allocation.ts";
import { openSession,closeSession,isSignedIn } from "../browser/driver.ts";
import { timezoneForCountry } from "../browser/fingerprint.ts";
import { takeSlot,NoSlotError } from "../safety/slots.ts";
import { withWatchdog } from "../safety/watchdog.ts";
import { currentRun } from "../safety/run-context.ts";
import { withAddress,groupKey } from "../safety/ip-lock.ts";
import {readNewsletters} from "../linkedin/newsletter.ts";
import {resolvePageDestination} from "../../../shared/linkedin-pages.ts";
import { logError } from "../logger.ts";

export async function newslettersPass():Promise<void> {
  const now=Math.floor(Date.now()/1000);
  await db().execute({sql:"UPDATE linkedin_newsletter_lists SET status='failed',error='Newsletter check was interrupted. Click Refresh to try again.',updated_at=? WHERE status='checking' AND updated_at<?",args:[now,now-10*60]});
  const jobs=(await db().execute(`SELECT p.*,a.full_name,a.country,a.status AS account_status FROM linkedin_newsletter_lists p JOIN linkedin_accounts a ON a.id=p.linkedin_account_id AND a.workspace_id=p.workspace_id WHERE p.status='queued' ORDER BY p.updated_at LIMIT 3`)).rows;
  for(const job of jobs){
    if(!await moduleWorkAllowed(String(job.workspace_id),["linkedin","content"]))continue;
    const id=String(job.id),accountId=String(job.linkedin_account_id);let lease;
    try{lease=takeSlot(accountId);}catch(error){if(error instanceof NoSlotError)continue;throw error;}
    try {
      const claim=await db().execute({sql:"UPDATE linkedin_newsletter_lists SET status='checking',updated_at=? WHERE id=? AND status='queued' RETURNING id",args:[now,id]});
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

          const target=await resolvePageDestination(db(),String(job.workspace_id),accountId,job.linkedin_page_id||null);
          const found=await withAddress(groupKey(accountId),()=>readNewsletters(session.page,{
            author:target?.linkedinPageName || String(job.full_name||''),
            organizationId:target?.organizationId
          }));
          await db().execute({sql:"UPDATE linkedin_newsletter_lists SET status='completed',newsletters=?,error='',updated_at=? WHERE id=? AND status='checking'",args:[JSON.stringify(found),Math.floor(Date.now()/1000),id]});

        }finally{await close();}
      });
    }catch(error){
      logError('Newsletter discovery failed',error,{accountId});
      const message=error instanceof Error?error.message:'Could not load newsletters.';
      await db().execute({sql:"UPDATE linkedin_newsletter_lists SET status='failed',error=?,updated_at=? WHERE id=? AND status='checking'",args:[message.slice(0,500),Math.floor(Date.now()/1000),id]});
    }finally{lease.release();}
  }
}
