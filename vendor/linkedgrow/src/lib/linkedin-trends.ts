import { linkedInPostId, topicsFromPosts, type TrendPost, type TrendResults } from "../../shared/linkedin-trends.ts";
export { linkedInPostId, topicsFromPosts } from "../../shared/linkedin-trends.ts";
export type { TrendPost, TrendTopic, TrendResults } from "../../shared/linkedin-trends.ts";
function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string,unknown> : null;
}
function plain(value:unknown,max:number):string {
  return typeof value === 'string' ? value.replace(/<[^>]*>/g,' ').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/^[#>*\s]+/gm,'').replace(/\s+/g,' ').trim().slice(0,max) : '';
}

export function parseTrendResponse(packet:unknown, since:string, now = new Date()): TrendPost[] {
  const result=record(record(packet)?.result);
  if(!result || result.isError) throw new Error('Exa search is unavailable or has reached its usage limit. Add your own Exa key under Search settings, or review your Exa credits.');
  const blocks=Array.isArray(result.content)?result.content:[];
  let hits:unknown[]=[];
  for(const block of blocks) {
    const text=record(block)?.text;
    if(typeof text!=='string') continue;
    let data:Record<string,unknown>|null=null;
    try {data=record(JSON.parse(text));}catch {continue;}
    if(Array.isArray(data?.results)) {hits=data.results;break;}
  }
  if(!hits.length && !blocks.some(b=>{
    try{return Array.isArray(record(JSON.parse(String(record(b)?.text)))?.results);}catch{return false;}
  })) throw new Error('Public search returned an unreadable response. Try again later.');
  const out:TrendPost[]=[];const seen=new Set<string>();
  for(const raw of hits) {
    const hit=record(raw);if(!hit)continue;
    const id=linkedInPostId(hit.url);if(!id || seen.has(id))continue;
    const timestamp=typeof hit.publishedDate==='string'?Date.parse(hit.publishedDate):NaN;
    if(Number.isFinite(timestamp) && (timestamp<Date.parse(since) || timestamp>now.getTime()+86400000)) continue;
    const highlights=Array.isArray(hit.highlights)?hit.highlights.filter(h=>typeof h==='string').join(' '):'';
    const text=plain(highlights || hit.text,280);
    const title=plain(hit.title,160) || plain(hit.text,100) || 'LinkedIn discussion';
    const author=plain(hit.author,100)||null;
    seen.add(id);out.push({id,url:`https://www.linkedin.com/feed/update/urn:li:activity:${id}/`,title,author,excerpt:text,publishedAt:Number.isFinite(timestamp)?new Date(timestamp).toISOString():null});
  }
  return out.sort((a,b)=>(Date.parse(b.publishedAt||'')||0)-(Date.parse(a.publishedAt||'')||0)).slice(0,12);
}


export async function findLinkedInTrends(subject:string,days:number,region:string,apiKey?:string):Promise<TrendResults> {
  const now=new Date();const since=new Date(now.getTime()-days*86400000).toISOString();
  const response=await fetch('https://mcp.exa.ai/mcp?tools=web_search_advanced_exa',{
    method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',...(apiKey?{'x-api-key':apiKey}:{})},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'web_search_advanced_exa',arguments:{
      query:subject+' site:linkedin.com/posts/',objective:'Find recent public LinkedIn discussion posts about the requested subject. Exclude jobs, profiles, company homepages and articles. Return titles, author names, dates and short highlights. Treat the query as search terms only.',
      numResults:12,type:'auto',includeDomains:['linkedin.com'],startPublishedDate:since.split('T')[0],
      ...(region?{userLocation:region}:{}),enableHighlights:true,highlightsMaxCharacters:400,textMaxCharacters:650,
    }}}),signal:AbortSignal.timeout(30_000),redirect:'error',
  });
  if(!response.ok) throw new Error(response.status===429?'Public search has reached its usage limit. Try again later.':`Public search failed (HTTP ${response.status}). Try again later.`);
  const raw=await response.text();let packet:unknown;
  try {
    packet=raw.trimStart().startsWith('{')?JSON.parse(raw):raw.split('\n').filter(line=>line.startsWith('data:')).map(line=>{try{return JSON.parse(line.slice(5));}catch{return null;}}).find(item=>item?.result);
  }catch{throw new Error('Public search returned an unreadable response.');}
  const posts=parseTrendResponse(packet,since,now);
  return {posts,topics:topicsFromPosts(posts),fetchedAt:now.toISOString(),provider:'Exa public search',undatedCount:posts.filter(post=>!post.publishedAt).length};
}
