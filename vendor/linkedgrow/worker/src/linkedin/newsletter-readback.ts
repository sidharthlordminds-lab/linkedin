import type {Page} from "patchright";
import {normalizeArticleText as clean} from "./article-editor.ts";

/** Read the article itself because newsletter shares may be absent from the activity feed. */
export async function findNewsletterIssue(page:Page,authorUrl:string,title:string,body:string,newsletter:string):Promise<string|null>{
  const base=authorUrl.replace(/\/?$/,"/");
  const activity=base+(base.includes("/company/")?"posts/":"recent-activity/all/");
  const urls:string[]=[];
  for(const route of ["https://www.linkedin.com/article/manage/",activity]){
    await page.goto(route,{waitUntil:"domcontentloaded",timeout:45000});
    const links=page.locator('a[href*="/pulse/"]').filter({hasText:title});
    await links.first().waitFor({state:"visible",timeout:15000}).catch(()=>{});
    urls.push(...await links.evaluateAll(nodes=>nodes.map(node=>(node as HTMLAnchorElement).href)));
    if(urls.length)break;
  }
  for(const href of [...new Set(urls)].slice(0,3)){
    const url=new URL(href,"https://www.linkedin.com");
    if(url.hostname!=="www.linkedin.com"||!url.pathname.startsWith("/pulse/"))continue;
    url.search="";url.hash="";
    await page.goto(url.href,{waitUntil:"domcontentloaded",timeout:45000});
    await page.getByRole("heading",{name:title,exact:true}).first().waitFor({state:"visible",timeout:15000}).catch(()=>{});
    const text=clean(await page.locator("body").innerText());
    const names=await page.locator('a[href*="/newsletters/"]').allTextContents();
    if(text.includes(clean(title))&&text.includes(clean(body).slice(0,150))&&names.some(name=>clean(name)===clean(newsletter)))return url.href;
  }
  return null;
}
