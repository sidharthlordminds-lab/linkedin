import type { Page, Locator } from "patchright";
import { normalizeCompanyPageUrl } from "../../../shared/linkedin-pages.ts";

export type CompanyPageIdentity = { organizationId: string; name: string; url: string };

const JUNK_PAGE_LABEL_SOURCE = String.raw`^(?:dashboard|page posts|analytics|feed|activity|inbox|edit page|jobs|events|notifications|settings|content|followers|grow your page|view as member|create|create a post|see all(?: pages)?|show all|manage|admin|company page|verify with premium|upgrade your page|invite connections|my pages|home|\d[\d,.\s]*(?:k|m)?\s+followers?)$`;

export function cleanCompanyPageName(raw: string | null | undefined): string {
  const cleaned = (raw || "")
    .replace(/^Company:\s*/i, "")
    .replace(/\s+(?:logo|company logo)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || new RegExp(JUNK_PAGE_LABEL_SOURCE, "i").test(cleaned)) return "";
  return cleaned;
}

/** Read only the account's managed-Page links, never companies suggested in its feed. */
export async function readManagedCompanyPages(page: Page): Promise<{url:string;name:string}[]> {
  await page.goto('https://www.linkedin.com/feed/',{waitUntil:'domcontentloaded',timeout:45_000});
  await page.waitForSelector('main',{timeout:20_000});
  const found=new Map<string,{url:string;name:string}>();
  const collect=async()=>{
    const links=await page.evaluate((junkSource)=>{
      const junk=new RegExp(junkSource,'i');
      const clean=(value:string|null|undefined)=>{
        const text=(value||'').replace(/^Company:\s*/i,'').replace(/\s+(?:logo|company logo)$/i,'').replace(/\s+/g,' ').trim();
        return text && !junk.test(text) ? text : '';
      };
      return Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/company/"]')).flatMap(link=>{
        const url=new URL(link.href,location.href);
        const match=/^\/company\/([a-zA-Z0-9_-]+)\/admin(?:\/|$)/.exec(url.pathname);
        if(!match || match[1]==='setup')return [];
        const name=clean(link.innerText) || clean(link.querySelector('img[alt]')?.getAttribute('alt'));
        return [{url:`https://www.linkedin.com/company/${match[1]}/`,name}];
      });
    },JUNK_PAGE_LABEL_SOURCE);
    for(const link of links){
      const existing=found.get(link.url);
      if(!existing || (!existing.name && link.name)) found.set(link.url,link);
    }
  };
  await page.waitForTimeout(2000);
  await collect();
  const heading=page.getByText(/^My pages$/i).first();
  if(await heading.isVisible().catch(()=>false)){
    for(let up=1;up<=5;up++){
      const section=heading.locator(`xpath=ancestor::*[${up}]`);
      if(!await section.count())break;
      const tag=await section.evaluate(node=>node.tagName);
      if(['BODY','MAIN','HTML'].includes(tag))break;
      const all=section.getByRole('link',{name:/^See all(?: Pages)?$/i}).or(section.getByRole('button',{name:/^See all(?: Pages)?$/i})).first();
      if(await all.isVisible().catch(()=>false)){await all.click();await page.waitForTimeout(1200);await collect();break;}
    }
  }
  const me=page.locator('button.global-nav__primary-link-me-menu-trigger, button[data-view-name="nav-me"]').or(page.getByRole('button',{name:/^Me$/})).first();
  if(await me.isVisible().catch(()=>false)){await me.click();await page.waitForTimeout(700);await collect();}
  // Managed-Page lists can be scrollable; bound the work and collect every revealed admin link.
  for(let i=0;i<4;i++){
    const previous=found.size;
    await page.mouse.wheel(0,600);await page.waitForTimeout(400);await collect();
    if(i>0 && found.size===previous)break;
  }
  return [...found.values()];
}

export async function companyPostTrigger(page: Page): Promise<Locator | null> {
  const controls = page.locator('main').locator('button, a[role="button"], [role="button"]')
    .filter({hasText:/^\s*(?:Create a post|Create post|Start a post|New post|Post|Create)\s*$/i});
  for (let i=0;i<await controls.count();i++) {
    const control=controls.nth(i);
    if (await control.isVisible().catch(()=>false) && await control.isEnabled().catch(()=>false)) return control;
  }
  return null;
}

/** Only a genuine admin route with a publishing control is accepted. */
export async function inspectCompanyPage(page: Page, url: string, expectedOrganizationId?: string, expectedName?: string): Promise<CompanyPageIdentity> {
  const canonical=normalizeCompanyPageUrl(url);
  await page.goto(canonical+'admin/page-posts/published/',{waitUntil:'domcontentloaded',timeout:45_000});
  await page.waitForSelector('main',{timeout:20_000});
  const organizationId=/^https:\/\/www\.linkedin\.com\/company\/(\d+)\/admin(?:\/|$)/.exec(page.url())?.[1];
  if(!organizationId || (expectedOrganizationId && organizationId!==expectedOrganizationId)) throw new Error('LinkedIn did not grant publishing access to this company Page. Check that this account is a super or content admin.');
  const controls=page.locator('main').locator('button, a[role="button"], [role="button"]').filter({hasText:/^\s*(?:Create a post|Create post|Start a post|New post|Post|Create)\s*$/i});
  await controls.first().waitFor({state:'visible',timeout:15_000}).catch(()=>{});
  if(!await companyPostTrigger(page)) throw new Error('This Page has no available posting control. Check your Page publishing role on LinkedIn.');
  const name=await page.evaluate(({id,junkSource})=>{
    const junk=new RegExp(junkSource,'i');
    const clean=(value:string|null|undefined)=>{
      const text=(value||'').replace(/^Company:\s*/i,'').replace(/\s+(?:logo|company logo)$/i,'').replace(/\s+/g,' ').trim();
      return text && !junk.test(text) ? text : '';
    };
    const headings=Array.from(document.querySelectorAll('h1, .org-top-card-summary__title, .org-organization-admin-pages-entrypoint-card__header')).map(el=>clean(el.textContent)).filter(Boolean);
    if(headings.length)return headings[0]!;
    const matcher=new RegExp('/company/'+id+'(?:/|$)');
    const links=Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/company/"]')).filter(a=>matcher.test(new URL(a.href,location.href).pathname));
    const altNames=links.map(a=>clean(a.querySelector('img[alt]')?.getAttribute('alt'))).filter(Boolean);
    if(altNames.length)return altNames[0]!;
    const textNames=links.map(a=>clean(a.innerText)).filter(Boolean);
    if(textNames.length)return textNames[0]!;
    const titleName=clean(document.title.replace(/(?:\(\d+\)\s*)|\s*[|–-]\s*LinkedIn.*$/g,'').replace(/^(?:Page posts|Dashboard|Analytics|Feed|Activity|Inbox|Edit page)\s*[|–-]\s*/i,''));
    return titleName;
  },{id:organizationId,junkSource:JUNK_PAGE_LABEL_SOURCE});
  const preferred=cleanCompanyPageName(name) || cleanCompanyPageName(expectedName);
  return {organizationId,name:preferred || `Company Page ${organizationId}`,url:`https://www.linkedin.com/company/${organizationId}/`};
}

/** Check the composer header itself, before typing or pressing Post. */
export async function assertCompanyComposer(dialog: Locator, target: CompanyPageIdentity): Promise<void> {
  const correct=await dialog.evaluate((element,expected)=>{
    // Body is the legacy publishing fallback, never acceptable as identity evidence.
    // Find an isolated composer around the editor before reading its header.
    if(element.tagName==='BODY') {
      const editor=element.querySelector('[contenteditable="true"]');
      let node=editor?.parentElement;
      let isolated:Element|null=null;
      for(let depth=0;node && depth<12;depth++,node=node.parentElement){
        if(['MAIN','BODY','HTML'].includes(node.tagName))break;
        if(node.querySelector('nav, main, [role="feed"]'))break;
        if(node.querySelector('button') && node.querySelector('img[alt],a[href*="/company/"]')){isolated=node;break;}
      }
      if(!isolated)return false;
      element=isolated as HTMLElement;
    }
    const visible=(el:Element)=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0;};
    const editor=element.querySelector('[contenteditable="true"]');
    const inHeader=(el:Element)=>visible(el) && (!editor || !!(el.compareDocumentPosition(editor)&Node.DOCUMENT_POSITION_FOLLOWING));
    const normalize=(s:string)=>s.toLowerCase().replace(/\s+/g,' ').trim();
    const ownLink=Array.from(element.querySelectorAll<HTMLAnchorElement>('a[href*="/company/"]')).some(a=>inHeader(a) && new RegExp('^/company/'+expected.organizationId+'(?:/|$)').test(new URL(a.href,location.href).pathname));
    if(ownLink)return true;
    return Array.from(element.querySelectorAll('img[alt],button[aria-label],.share-creation-state__member-name')).some(el=>{
      if(!inHeader(el))return false;
      const label=el.getAttribute('alt')||el.getAttribute('aria-label')||el.textContent||'';
      return normalize(label.replace(/\s+(?:logo|company logo)$/i,''))===normalize(expected.name);
    });
  },target);
  if(!correct)throw new Error('CIT could not verify the company Page as the post author. Nothing was posted.');
}

/** A remembered Page identity must not spill into a later profile post. */
export async function assertProfileComposer(dialog: Locator): Promise<void> {
  const isPage=await dialog.evaluate(element=>{
    const editor=element.querySelector('[contenteditable="true"]');
    if(!editor)return false;
    if(element.tagName==='BODY') {
      const scope=editor.closest('dialog,[role="dialog"],.share-creation-state,.share-box');
      if(!scope)return false;
      element=scope as HTMLElement;
    }
    return Array.from(element.querySelectorAll('a[href*="/company/"],img[alt]')).some(node=>{
      const bounds=node.getBoundingClientRect();
      if(!bounds.width || !bounds.height || !(node.compareDocumentPosition(editor)&Node.DOCUMENT_POSITION_FOLLOWING))return false;
      return node.tagName==='A' || /\blogo$/i.test(node.getAttribute('alt')||'');
    });
  });
  if(isPage)throw new Error('LinkedIn selected a company Page for a profile post. Nothing was posted. Open LinkedIn and switch the composer back to your profile.');
}
