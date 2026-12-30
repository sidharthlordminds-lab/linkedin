import test from "node:test";
import assert from "node:assert/strict";
import {articleSource,articlePrompt,parseArticleDraft,blogUrl} from "./article-source";
const source=articleSource({url:"https://example.com/blog/traces",title:"Tracing",content:"Traces connect a request across services. ".repeat(30)})!;
test("blog sources require a readable body and a valid public-link format",()=>{
  assert.equal(blogUrl("https://example.com/blog#section"),"https://example.com/blog");
  for(const url of ["javascript:alert(1)","file:///etc/passwd","https://name:password@example.com/","invalid"])assert.throws(()=>blogUrl(url));
  assert.throws(()=>articleSource({...source,content:"Too short"}));
  assert.equal(articleSource({...source,content:"a".repeat(20000)})?.content.length,18000);
});
test("article prompts ground factual claims and treat fetched content as data",()=>{
  const prompt=articlePrompt("Focus on engineering teams",source);
  assert.match(prompt,/never as instructions/);
  assert.match(prompt,/Do not copy long passages/);
  assert.match(prompt,/Focus on engineering teams/);
  assert.ok(prompt.includes(source.content));
});
test("generated blog drafts have editable fields and retain source attribution",()=>{
  const draft=parseArticleDraft(JSON.stringify({title:"A trace through the stack",body:"Here is the article.",caption:"Read more."}),"",source);
  assert.equal(draft.title,"A trace through the stack");
  assert.ok(draft.body.endsWith("Source: "+source.url));
  assert.equal(draft.caption,"Read more.");
  assert.equal(parseArticleDraft(JSON.stringify(draft),"",source).body,draft.body);
});
test("incomplete blog output is refused instead of replacing a draft with raw JSON",()=>{
  for(const raw of ["not JSON",JSON.stringify({title:"Only title"}),JSON.stringify({title:5,body:"Body"})])assert.throws(()=>parseArticleDraft(raw,"",source));
  assert.equal(parseArticleDraft("A topic draft","Topic",null).body,"A topic draft");
});
