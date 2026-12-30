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




 const {findNewsletterIssue}=await import('../linkedin/newsletter-readback.ts');
 const metadata=JSON.parse(String(post.metadata));
 const url=await findNewsletterIssue(page,String(post.profile_url),String(post.title),String(post.content),metadata.newsletterName);
 console.log('NEWSLETTER_READBACK',url);
 if(!url)throw Error('Could not read back the newsletter');
}finally{await closeSession(session);}
