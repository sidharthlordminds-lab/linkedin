import type { Page } from "patchright";
import { dwell, scrollHuman } from "../browser/human.ts";
import { cleanPostText } from "../engage/read.ts";
import { toNumber } from "./summary-dom.ts";
import { topicsFromPosts, linkedInPostId, type TrendPost, type TrendResults } from "../../../shared/linkedin-trends.ts";

export type FeedCard={id:string;cardKey?:string;url?:string;text:string;author:string|null;reactionText:string|null;commentText:string|null;repostText:string|null};

/** Executed inside the page. Every field is scoped to one post, never the sidebar or whole feed. */
export function captureFeedCards():FeedCard[] {
  const comments='svg[id="comment-small" i],svg[id="comment-feed-compact" i],svg[id="comment-outline-feed-compact" i],svg[data-test-icon="comment-small" i]';
  const candidates=new Set<Element>(Array.from(document.querySelectorAll('main [data-urn^="urn:li:activity:"],main [data-id^="urn:li:activity:"],main [data-view-name="feed-full-update"],main .feed-shared-update-v2,main [role="listitem"][componentkey^="update-card-focus"],main article,main [role="article"]')));
  const anchors=document.querySelectorAll('main a[href*="/feed/update/"],main a[href*="/posts/"],main '+comments.split(',').join(',main '));
  for(const anchor of Array.from(anchors)) {
    let node:Element|null=anchor;let best:Element|null=null;
    for(let i=0;i<14&&node&&node.tagName!=='MAIN'&&node.tagName!=='BODY';i++,node=node.parentElement) {
      const bars=Array.from(node.querySelectorAll(comments)).filter(icon=>icon.getClientRects().length>0).length;
      if(bars>1)break;
      if(bars===1&&(node as HTMLElement).innerText.length>80&&(node as HTMLElement).innerText.length<10000)best=node;
    }
    if(best)candidates.add(best);
  }
  const text=(node:Element|null)=>node?(node as HTMLElement).innerText?.trim()||node.getAttribute('aria-label')||null:null;
  const host=(node:Element|null)=>node?.closest('button')??node?.parentElement??null;
  const out:FeedCard[]=[];const seen=new Set<string>();
  for(const card of candidates) {
    if(Array.from(card.querySelectorAll(comments)).filter(icon=>icon.getClientRects().length>0).length>1)continue;
    const identifiers=[...Array.from(card.attributes).map(a=>a.value),...Array.from(card.querySelectorAll('[componentkey],[data-component-key]')).flatMap(node=>Array.from(node.attributes).map(a=>a.value)),...Array.from(card.querySelectorAll('a[href]')).map(a=>a.getAttribute('href')||'')];
    let id='';
    for(const value of identifiers){let decoded=value;try{decoded=decodeURIComponent(value);}catch{}const match=/(?:urn:li:activity:|activity-)(\d{10,25})/.exec(decoded);if(match){id=match[1]||'';break;}}
    const root=card.matches('[role="listitem"][componentkey^="update-card-focus"]')?card:card.querySelector('[role="listitem"][componentkey^="update-card-focus"]')||card.closest('[role="listitem"][componentkey^="update-card-focus"]');
    const cardKey=root?.getAttribute('componentkey')||undefined;
    if(!id&&cardKey)id='feed:'+cardKey;
    if(!id||seen.has(id))continue;
    const body=card.querySelector('[data-view-name="feed-commentary"],[data-testid="expandable-text-box"],[data-test-id*="commentary"],[componentkey*="commentary"],.update-components-text,.feed-shared-update-v2__description-wrapper');
    const paragraphs=Array.from(card.querySelectorAll('p')).filter(p=>p.innerText.length>70&&!p.closest('button')).sort((a,b)=>b.innerText.length-a.innerText.length)[0]?.innerText||'';
    const content=text(body)||paragraphs||(card as HTMLElement).innerText||'';
    if(content.trim().length<30)continue;
    const authorLinks=Array.from(card.querySelectorAll('a[href*="/in/"],a[href*="/company/"]'));
    const author=authorLinks.map(a=>text(a)).find(value=>value&&value.length<250)?.split('\n')[0]?.slice(0,100)||null;
    const leaf=(pattern:RegExp)=>Array.from(card.querySelectorAll('span,button,a')).filter(n=>n.children.length===0).map(n=>text(n)).find(value=>value&&pattern.test(value))||null;
    const reaction=card.querySelector('button[aria-label^="Reaction button state:"],button:has(svg[id="thumbs-up-outline-feed-compact"]),.social-details-social-counts__reactions-count,[data-test-id="social-actions__reactions-count"]');
    const comment=card.querySelector('.social-details-social-counts__comments');
    const repost=card.querySelector('.social-details-social-counts__reposts');
    const ring=host(card.querySelector('svg[id$="consumption-ring-small" i],svg[id="like-consumption-small" i]'));
    const commentButton=host(card.querySelector(comments));
    const repostButton=host(card.querySelector('svg[id="repost-small" i],svg[id="repost-feed-compact" i],svg[id="arrows-swap-outline-feed-compact" i]'));
    out.push({id,...(cardKey?{cardKey}:{}),text:content.slice(0,4000),author,
      reactionText:text(reaction)||text(ring)||leaf(/^\d[\d.,\s]*[kKmM]?\s+(?:reactions?|likes?)$/i),
      commentText:text(comment)||leaf(/^\d[\d.,\s]*[kKmM]?\s+(?:comments?|commentaires?)$/i)||text(commentButton),
      repostText:text(repost)||leaf(/^\d[\d.,\s]*[kKmM]?\s+(?:reposts?|shares?)$/i)||text(repostButton)});
    seen.add(id);
  }
  return out;
}

/** Read LinkedIn's own permalink without inferring it from internal component identifiers. */
export async function resolveFeedLinks(page:Page,cards:FeedCard[],progress:(step:string,count:number)=>Promise<void>):Promise<FeedCard[]> {
  const unique=new Map<string,FeedCard>();
  for(const card of cards)unique.set(card.id,card);
  const captured=[...unique.values()].slice(0,20);
  let clipboard=false;
  try{await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:'https://www.linkedin.com'});clipboard=true;}catch{}
  for(let i=0;i<captured.length;i++) {
    const card=captured[i]!;
    if(/^\d{10,25}$/.test(card.id)){card.url=`https://www.linkedin.com/feed/update/urn:li:activity:${card.id}/`;continue;}
    if(!clipboard||!card.cardKey)continue;
    const root=page.locator('[role="listitem"][componentkey='+JSON.stringify(card.cardKey)+']');
    if(!await root.count())continue;
    await progress(`Getting source links · ${i+1} of ${captured.length}`,unique.size);
    try {
      await page.evaluate(()=>Promise.race([navigator.clipboard.writeText(''),new Promise<never>((_,reject)=>setTimeout(()=>reject(new Error('Clipboard unavailable')),1500))]));
      const menu=root.getByRole('button',{name:/^Open control menu for post by /i}).first();
      await menu.click({timeout:3000});
      await page.getByText('Copy link to post',{exact:true}).click({timeout:2500});
      await dwell(250,500);
      const link=await page.evaluate(()=>Promise.race([navigator.clipboard.readText(),new Promise<never>((_,reject)=>setTimeout(()=>reject(new Error('Clipboard unavailable')),1500))]));
      const id=linkedInPostId(link);
      if(id){card.id=id;card.url=`https://www.linkedin.com/feed/update/urn:li:activity:${id}/`;}
    } catch { clipboard=false; /* Stop trying if this layout does not expose copyable links. */ }
    finally{await page.keyboard.press('Escape').catch(()=>{});}
  }
  return captured;
}

export function observedCount(value:string|null):number|null {
  if(!value)return null;
  const bare=toNumber(value);if(bare!==null)return bare;
  const match=/^\s*([\d][\d.,\s]*[kKmM]?)\s+(?:reactions?|likes?|comments?|commentaires?|reposts?|shares?)\b/i.exec(value);
  return match?toNumber(match[1]||''):null;
}
export function feedResults(cards:FeedCard[],subject:string,days:number,now=new Date()):TrendResults {
  const unique=new Map<string,TrendPost>();
  const terms=subject.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter(t=>t.length>1).filter(t=>!['and','the','for','with','from'].includes(t));
  for(const card of cards) {
    const activityId=/^\d{10,25}$/.test(card.id)?card.id:card.url?linkedInPostId(card.url):null;
    if(!activityId&&!card.id.startsWith('feed:'))continue;
    const postId=activityId||card.id;
    const text=cleanPostText(card.text).split('\n').filter(line=>line.trim()!==card.author).join('\n').trim();
    const lower=text.toLocaleLowerCase();const words=new Set(lower.split(/[^\p{L}\p{N}]+/u));
    if(text.length<30||terms.length&&!terms.some(term=>term.length<=3?words.has(term):lower.includes(term)))continue;
    let publishedAt:string|null=null;
    try {const ms=Number(BigInt(activityId||'')>>BigInt(22));if(ms>=1262304000000&&ms<=now.getTime()+86400000)publishedAt=new Date(ms).toISOString();}catch{}
    if(publishedAt&&Date.parse(publishedAt)<now.getTime()-days*86400000)continue;
    const previous=unique.get(postId);
    unique.set(postId,{id:postId,url:activityId?`https://www.linkedin.com/feed/update/urn:li:activity:${activityId}/`:'https://www.linkedin.com/feed/',sourceLink:activityId?'post':'feed',title:text.replace(/\s+/g,' ').slice(0,120),excerpt:text.slice(0,500),author:card.author,publishedAt,
      reactions:observedCount(card.reactionText)??previous?.reactions??null,comments:observedCount(card.commentText)??previous?.comments??null,reposts:observedCount(card.repostText)??previous?.reposts??null});
  }
  const score=(p:TrendPost)=>(p.reactions??0)+(p.comments??0)+(p.reposts??0);
  const posts=[...unique.values()].sort((a,b)=>score(b)-score(a)||(Date.parse(b.publishedAt||'')||0)-(Date.parse(a.publishedAt||'')||0)).slice(0,30);
  return {posts,topics:topicsFromPosts(posts),fetchedAt:now.toISOString(),provider:'My LinkedIn Feed',undatedCount:posts.filter(p=>!p.publishedAt).length,scannedCount:new Set(cards.map(c=>c.id)).size};
}

export async function readMyFeed(page:Page,subject:string,days:number,progress:(step:string,count:number)=>Promise<void>):Promise<TrendResults> {
  await progress('Opening your LinkedIn feed',0);
  await page.goto('https://www.linkedin.com/feed/',{waitUntil:'domcontentloaded',timeout:25000});
  if(/\/(?:login|checkpoint|authwall|challenge)\b/.test(page.url()))throw new Error('LinkedIn needs sign-in or verification. Open LinkedIn accounts to continue.');
  await page.waitForSelector('main',{timeout:15000});
  await page.waitForSelector('main article,main [data-urn^="urn:li:activity:"],main svg[id="comment-small" i],main svg[id="comment-feed-compact" i],main svg[id="comment-outline-feed-compact" i],main a[href*="/feed/update/"]',{timeout:15000}).catch(()=>null);
  await dwell(1500,2500);
  const cards:FeedCard[]=[];
  for(let i=0;i<5;i++) {
    cards.push(...await page.evaluate(captureFeedCards));
    const count=new Set(cards.map(c=>c.id)).size;
    await progress(`Reading your feed · ${count} posts captured`,count);
    if(count>=30||i===4)break;
    const viewport=page.viewportSize();
    const feed=await page.locator('[data-testid="mainFeed"]').boundingBox().catch(()=>null);
    if(viewport&&feed)await page.mouse.move(Math.min(viewport.width-20,Math.max(20,feed.x+feed.width/2)),Math.round(viewport.height*0.65));
    await scrollHuman(page,2);await dwell(800,1500);
  }
  if(!cards.length)throw new Error('LinkedIn did not show readable feed posts. Try opening your feed in LinkedIn, then refresh here.');
  const resolved=await resolveFeedLinks(page,cards,progress);
  await progress('Grouping topics and ranking observed engagement',new Set(cards.map(c=>c.id)).size);
  const result=feedResults(resolved,subject,days);
  result.scannedCount=new Set(cards.map(c=>c.id)).size;
  return result;
}
