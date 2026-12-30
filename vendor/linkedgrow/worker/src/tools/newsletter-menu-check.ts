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

 for(const author of [{name:'',id:''},...(await db().execute("SELECT name,organization_id AS id FROM linkedin_pages WHERE status='connected'")).rows]){
  await session.page.goto('https://www.linkedin.com/article/new/'+(author.id?'?author='+encodeURIComponent('urn:li:fs_normalized_company:'+author.id):''),{waitUntil:'domcontentloaded'});
  const toggle=session.page.locator('.article-editor-actor-toggle__dropdown');
  await toggle.waitFor({state:'visible',timeout:20000});
  await toggle.locator('button').first().click();
  await session.page.waitForTimeout(1500);
  console.log('NEWSLETTER_MENU',author.name||'Profile',await toggle.innerText());
  const {writeFileSync}=await import('node:fs');
  writeFileSync('/diagnostics/newsletter-menu-'+(author.id||'profile')+'.html',await session.page.content());
 }
}finally{await closeSession(session);}
