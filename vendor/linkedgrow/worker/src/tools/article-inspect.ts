import { db } from '../db.ts';
import { accountConnection } from '../proxy/allocation.ts';
import { openSession,closeSession,isSignedIn } from '../browser/driver.ts';
import { timezoneForCountry } from '../browser/fingerprint.ts';
import { writeFileSync } from 'node:fs';
import {enterArticleBody,openArticleConfirmation} from '../linkedin/article-editor.ts';
import {publishArticle} from '../linkedin/article.ts';
const post=(await db().execute("SELECT p.*,a.country,a.profile_url,lp.organization_id FROM posts p JOIN linkedin_accounts a ON a.id=p.linkedin_account_id LEFT JOIN linkedin_pages lp ON lp.id=p.linkedin_page_id WHERE p.id='E2LtSV_VnztcOe6vvuw4d'")).rows[0];
if(!post)throw Error('Article not found');
const accountId=String(post.linkedin_account_id),country=String(post.country);
const connection=await accountConnection(accountId);if(!connection)throw Error('Account connection unavailable');
const session=await openSession({linkedinAccountId:accountId,country,timezone:timezoneForCountry(country)},connection.proxy);
try{
 if(!await isSignedIn(session.context))throw Error('LinkedIn sign-in required');
 const page=session.page;const traffic:unknown[]=[];page.on('response',async response=>{if(/voyager\/api/.test(response.url()) && /article|publishing|contentCreation/i.test(response.url()))traffic.push({url:response.url(),status:response.status(),request:response.request().postData(),response:(await response.text().catch(()=>'' )).slice(0,5000)});});
 try {
  const metadata=post.metadata?JSON.parse(String(post.metadata)):{};
  const result=await publishArticle(page,{title:String(post.title),body:String(post.content),caption:metadata.caption,profileUrl:String(post.profile_url),companyPage:{organizationId:String(post.organization_id),name:String(post.linkedin_page_name),url:`https://www.linkedin.com/company/${post.organization_id}/`},rehearse:true});
  console.log('ARTICLE_REHEARSED '+JSON.stringify(result));
 }catch(error){console.log('REHEARSAL_ERROR '+String(error));}
 console.log('ARTICLE_CONFIRMATION '+JSON.stringify(await page.locator('button,[role="button"],[role="dialog"],dialog').evaluateAll(nodes=>nodes.filter(n=>{const r=n.getBoundingClientRect();return r.width&&r.height}).map(n=>({tag:n.tagName,role:n.getAttribute('role'),text:(n.textContent||'').trim().slice(0,300),aria:n.getAttribute('aria-label'),cls:n.className})))));
 await page.screenshot({path:'/diagnostics/article-confirmation.png',fullPage:true});writeFileSync('/diagnostics/article-confirmation.html',await page.content());writeFileSync('/diagnostics/article-network.json',JSON.stringify(traffic,null,2));
}finally{await closeSession(session);}
