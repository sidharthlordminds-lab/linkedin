import test from "node:test";
import assert from "node:assert/strict";
import {draftFromBlog} from "./article-blog-client";
const extracted={title:"Blog title",content:"A detailed article about distributed traces. ".repeat(30)};
test("blog generation extracts before requesting an article and never publishes",async()=>{
  const calls:{url:string;body:any}[]=[],stages:string[]=[];
  const fetcher:typeof fetch=async(input,init)=>{
    calls.push({url:String(input),body:JSON.parse(String(init?.body))});
    return Response.json(calls.length===1?extracted:{title:"LinkedIn draft",body:"Editable body",caption:"An introduction"});
  };
  const result=await draftFromBlog("https://example.com/blog","A practical guide",stage=>stages.push(stage),fetcher);
  assert.deepEqual(stages,["fetching","generating"]);
  assert.deepEqual(calls.map(call=>call.url),["/api/content/webpage","/api/ai/generate-post"]);
  assert.equal(calls[1].body.articleSource.content,extracted.content.trim());
  assert.equal(calls[1].body.postType,"article");
  assert.equal(result.draft.body,"Editable body");
  assert.equal(result.source.url,"https://example.com/blog");
});
test("extraction failures stop before using AI",async()=>{
  let calls=0;
  const fetcher:typeof fetch=async()=>{calls++;return Response.json({error:"This page requires login"},{status:403});};
  await assert.rejects(draftFromBlog("https://example.com/private","",()=>{},fetcher),/requires login/);
  assert.equal(calls,1);
});
test("provider failures and incomplete output do not return a replacement draft",async()=>{
  for(const response of [Response.json({error:"Provider unavailable"},{status:502}),Response.json({title:"Missing body"})]){
    let calls=0;
    const fetcher:typeof fetch=async()=>++calls===1?Response.json(extracted):response;
    await assert.rejects(draftFromBlog("https://example.com/blog","",()=>{},fetcher));
  }
});
