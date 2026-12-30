import { db } from '../db.ts';
import { accountConnection } from '../proxy/allocation.ts';
import { openSession,closeSession,isSignedIn } from '../browser/driver.ts';
import { timezoneForCountry } from '../browser/fingerprint.ts';
import { readManagedCompanyPages,inspectCompanyPage,companyPostTrigger,assertCompanyComposer } from '../linkedin/company-pages.ts';
const account=(await db().execute("SELECT id,country FROM linkedin_accounts WHERE status='active' ORDER BY created_at LIMIT 1")).rows[0];
if(!account)throw new Error('No connected LinkedIn account.');
const accountId=String(account.id),country=String(account.country);
const connection=await accountConnection(accountId);
if(!connection)throw new Error('No account connection.');
const session=await openSession({linkedinAccountId:accountId,country,timezone:timezoneForCountry(country)},connection.proxy);
try{
 if(!await isSignedIn(session.context))throw new Error('LinkedIn session needs sign-in.');
 const pages=await readManagedCompanyPages(session.page);
 const verified=[];
 for(const candidate of pages){
  try{
   const identity=await inspectCompanyPage(session.page,candidate.url,undefined,candidate.name);
   const trigger=await companyPostTrigger(session.page);await trigger?.click();
   await session.page.waitForSelector('[contenteditable=true]',{state:'visible',timeout:20_000});
   const editor=session.page.locator('[contenteditable=true]:visible').first();
   const enclosing=editor.locator('xpath=ancestor::*[self::dialog or @role="dialog"][1]');
   const dialog=await enclosing.count()?enclosing:session.page.locator('body');
   await session.page.screenshot({path:'/diagnostics/'+identity.organizationId+'.png'});
   try{await assertCompanyComposer(dialog,identity);verified.push({...identity,status:'connected',composerVerified:true});}
   catch(error){verified.push({...identity,status:'failed',error:error instanceof Error?error.message:String(error),header:await session.page.locator('dialog img[alt], [role=dialog] img[alt]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('alt')))});}
   await session.page.keyboard.press('Escape');
  }
  catch(error){verified.push({...candidate,status:'failed',error:error instanceof Error?error.message:String(error),controls:await session.page.locator('main button, main a[role=button]').allTextContents()});}
 }
 console.log('CIT_MANAGED_PAGES_RESULT '+JSON.stringify(verified));
}finally{await closeSession(session);}
