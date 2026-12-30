import {articleSource,blogUrl,type ArticleDraft,type ArticleSource} from "./article-source";

export async function draftFromBlog(
  url:string,angle:string,onStage:(stage:"fetching"|"generating")=>void,
  fetcher:typeof fetch=fetch,
):Promise<{draft:ArticleDraft;source:ArticleSource;warning:string}>{
  const normalized=blogUrl(url);
  async function post(path:string,payload:unknown){
    const response=await fetcher(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw new Error(data?.error||"Could not prepare the article. Please try again.");
    if(!data||typeof data!=="object")throw new Error("The server returned an incomplete response. Your draft has not changed.");
    return data;
  }
  onStage("fetching");
  const extracted=await post("/api/content/webpage",{url:normalized});
  const source=articleSource({url:normalized,title:extracted.title,content:extracted.content});
  if(!source)throw new Error("Could not read this blog.");
  onStage("generating");
  const draft=await post("/api/ai/generate-post",{postType:"article",topic:angle.trim(),articleSource:source});
  if(typeof draft.title!=="string"||!draft.title.trim()||typeof draft.body!=="string"||!draft.body.trim())throw new Error("The AI returned an incomplete article. Your draft has not changed.");
  return {draft:{title:draft.title,body:draft.body,caption:typeof draft.caption==="string"?draft.caption:""},source,warning:typeof extracted.warning==="string"?extracted.warning:""};
}
