import {db} from '../db.ts';
import {accountConnection} from '../proxy/allocation.ts';
import {openSession,closeSession,isSignedIn} from '../browser/driver.ts';
import {timezoneForCountry} from '../browser/fingerprint.ts';
const post=(await db().execute("SELECT p.*,a.country,a.profile_url,lp.organization_id FROM posts p JOIN linkedin_accounts a ON a.id=p.linkedin_account_id LEFT JOIN linkedin_pages lp ON lp.id=p.linkedin_page_id WHERE p.id='_jLX7koV_SQVIV0PTjWJc'")).rows[0];
if(!post)throw Error('Latest article is not published yet.');
const id=String(post.linkedin_account_id),country=String(post.country),connection=await accountConnection(id);if(!connection)throw Error('Account connection unavailable');
const session=await openSession({linkedinAccountId:id,country,timezone:timezoneForCountry(country)},connection.proxy);
try{
 if(!await isSignedIn(session.context))throw Error('LinkedIn sign-in required');
 let page=session.page;



 const start="https://www.linkedin.com/pulse/breaking-open-source-through-google-summer-code-sidharth-babu-jxqvc/";
 await page.goto(start,{waitUntil:'domcontentloaded',timeout:45000});
 await page.getByRole('heading',{name:String(post.title),exact:true}).first().waitFor({state:'visible',timeout:20000});
 await page.waitForTimeout(2000);
 console.log('NEWSLETTER_NAMES',await page.locator('a[href*="/newsletters/"]').allTextContents());
 const flat=(value:string)=>value.replace(/\s+/g,' ').trim();
 const text=flat(await page.locator('body').innerText());
 const titleFound=text.includes(flat(String(post.title))),bodyFound=text.includes(flat(String(post.content)).slice(0,150));
 const authorFound=text.includes(String(post.linkedin_page_name||''));
 await page.screenshot({path:'/diagnostics/article-published.png',fullPage:true});
 console.log('ARTICLE_VERIFIED '+JSON.stringify({url:page.url(),title:String(post.title),titleFound,bodyFound,authorFound,status:String(post.status)}));

 if(titleFound && bodyFound) await db().execute({sql:"UPDATE posts SET status='published',linkedin_post_url=?,error_message=NULL,published_at=COALESCE(published_at,?),publish_claimed_at=NULL WHERE id=? AND status='failed'",args:[start,Math.floor(Date.now()/1000),String(post.id)]});
 if(!titleFound || !bodyFound)throw Error('Could not verify full article title and body on LinkedIn.');
}finally{await closeSession(session);}
