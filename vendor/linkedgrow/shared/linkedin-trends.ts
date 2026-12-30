export type TrendPost = {id:string;url:string;title:string;author:string|null;excerpt:string;publishedAt:string|null;reactions?:number|null;comments?:number|null;reposts?:number|null;sourceLink?:"post"|"feed"};
export type TrendTopic = {id:string;label:string;postIds:string[]};
export type TrendResults = {posts:TrendPost[];topics:TrendTopic[];fetchedAt:string;provider:string;undatedCount:number;scannedCount?:number};


export function linkedInPostId(value:unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url=new URL(value);
    if(url.protocol!=='https:' || !['linkedin.com','www.linkedin.com'].includes(url.hostname) || url.username || url.password) return null;
    const path=decodeURIComponent(url.pathname);
    if(!path.startsWith('/posts/') && !path.startsWith('/feed/update/')) return null;
    return /(?:activity-|urn:li:activity:)(\d{10,25})(?:[-/]|$)/.exec(path)?.[1] ?? null;
  } catch { return null; }
}


const subjects:[string,RegExp][]=[
  ['AI agents',/\b(?:ai|coding|autonomous) agents?\b|\bagentic\b/i],
  ['AI in software development',/\b(?:ai|artificial intelligence)\b.{0,100}\b(?:coding|programming|software|developer)\b|\bcoding agents?\b/i],
  ['Software engineering',/\bsoftware[ -]?engineering\b|\bsoftwareengineering\b|\bdevelopers?\b/i],
  ['Testing and code quality',/\btests?|testing|code review|quality assurance\b/i],
  ['Digital marketing',/\bdigital marketing|marketing strategy|social media marketing|content marketing|seo\b/i],
  ['Content creation',/\bcontent creat(?:ion|or)|personal brand(?:ing)?|linkedin content|storytelling\b/i],
  ['Sales and lead generation',/\blead generation|prospecting|sales|outreach\b/i],
  ['Leadership',/\bleadership|manag(?:er|ement)|team culture|mentoring\b/i],
  ['Startups and growth',/\bstartups?|founders?|entrepreneur|product.market fit|business growth\b/i],
  ['Careers and hiring',/\bcareers?|hiring|job search|interview|recruitment\b/i],
  ['Productivity',/\bproductivity|time management|workflows?|automation\b/i],
  ['Data and observability',/\bdata engineering|observability|opentelemetry|distributed tracing|analytics\b/i],
];
export function topicsFromPosts(posts:TrendPost[]):TrendTopic[] {
  return subjects.map(([label,pattern],index)=>({id:'topic-'+index,label,postIds:posts.filter(post=>pattern.test(post.title+' '+post.excerpt)).map(post=>post.id)}))
    .filter(topic=>topic.postIds.length).sort((a,b)=>b.postIds.length-a.postIds.length).slice(0,8);
}

