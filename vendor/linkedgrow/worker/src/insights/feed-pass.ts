import {moduleWorkAllowed} from "../module-access.ts";
import { db, requestReSignIn } from "../db.ts";
import { expireFeedRequests } from "../../../shared/linkedin-feed-queue.ts";
import { accountConnection } from "../proxy/allocation.ts";
import { openSession, closeSession, isSignedIn } from "../browser/driver.ts";
import { timezoneForCountry } from "../browser/fingerprint.ts";
import { takeSlot, NoSlotError } from "../safety/slots.ts";
import { currentRun } from "../safety/run-context.ts";
import { withWatchdog } from "../safety/watchdog.ts";
import { withAddress,groupKey } from "../safety/ip-lock.ts";
import { readMyFeed } from "../linkedin/feed-reader.ts";
import { log,logError } from "../logger.ts";

export async function feedPass(read:typeof readMyFeed=readMyFeed):Promise<void> {
  await expireFeedRequests(db());
  const jobs=(await db().execute(`SELECT f.*,a.country,a.status AS account_status FROM linkedin_feed_requests f
    JOIN linkedin_accounts a ON a.id=f.linkedin_account_id AND a.workspace_id=f.workspace_id
    WHERE f.status='queued' ORDER BY f.requested_at LIMIT 4`)).rows;
  for(const job of jobs) {
    if(!await moduleWorkAllowed(String(job.workspace_id),["linkedin","trending"]))continue;
    const id=String(job.id),accountId=String(job.linkedin_account_id);
    const step=async(value:string,count=0)=>{await db().execute({sql:"UPDATE linkedin_feed_requests SET step=?,scanned=?,updated_at=? WHERE id=? AND status='running'",args:[value,count,Math.floor(Date.now()/1000),id]});};
    let lease;
    try{lease=takeSlot(accountId);}catch(error){if(error instanceof NoSlotError)continue;throw error;}
    try {
      const claim=await db().execute({sql:"UPDATE linkedin_feed_requests SET status='running',step='Opening your LinkedIn session',updated_at=? WHERE id=? AND status='queued' RETURNING id",args:[Math.floor(Date.now()/1000),id]});
      if(!claim.rows.length)continue;
      if(job.account_status!=='active')throw new Error('Reconnect your LinkedIn account before reading its feed.');
      await withWatchdog(async()=>{
        const connection=await accountConnection(accountId);
        if(!connection)throw new Error('Check the connection in LinkedIn accounts.');
        const session=await openSession({linkedinAccountId:accountId,country:String(job.country),timezone:timezoneForCountry(String(job.country))},connection.proxy);
        let closed=false;const close=async()=>{if(closed)return;closed=true;await closeSession(session);};
        const run=currentRun();if(run)run.closeBrowser=close;
        try {
          if(!await isSignedIn(session.context)){
            await requestReSignIn(accountId,'Your feed session ended. Sign in again to continue.');
            throw new Error('LinkedIn needs sign-in. Open LinkedIn accounts to continue.');
          }
          await step('Waiting to read your LinkedIn feed');
          const result=await withAddress(groupKey(accountId),()=>read(session.page,String(job.subject),Number(job.days),step));
          await db().execute({sql:"UPDATE linkedin_feed_requests SET status='completed',step='Feed refreshed',scanned=?,result_json=?,error='',updated_at=? WHERE id=? AND status='running'",args:[result.scannedCount??result.posts.length,JSON.stringify(result),Math.floor(Date.now()/1000),id]});
          log('LinkedIn feed discovery finished',{accountId,posts:result.posts.length,scanned:result.scannedCount});
        } finally {await close();}
      });
    }catch(error){
      logError('LinkedIn feed discovery failed',error,{accountId});
      const message=error instanceof Error && /LinkedIn|feed|connection|Reconnect/.test(error.message)?error.message:'Could not finish reading your LinkedIn feed. Try again.';
      await db().execute({sql:"UPDATE linkedin_feed_requests SET status='failed',step='Feed reading stopped',error=?,updated_at=? WHERE id=?",args:[message,Math.floor(Date.now()/1000),id]});
    }finally{lease.release();}
  }
}
