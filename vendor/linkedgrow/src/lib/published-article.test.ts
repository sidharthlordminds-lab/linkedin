import test from "node:test";
import assert from "node:assert/strict";
import {extractBundledArticle,extractPublishedArticle} from "./published-article";
const paragraph="A practical explanation of product compliance and digital records. ".repeat(30);
const url="https://example.com/blog/the-right-post";
const bundle="const posts="+JSON.stringify([
  {slug:"another-post",title:"Wrong article",content:"Unrelated information ".repeat(150)},
  {slug:"the-right-post",title:"Correct article",content:[{t:"h2",x:"A heading"},{t:"p",x:paragraph}]},
])+";";
test("bundled article data must match the URL slug",()=>{
  const result=extractBundledArticle(bundle,url);
  assert.equal(result?.title,"Correct article");
  assert.ok(result?.textContent.includes(paragraph.trim()));
  assert.ok(!result?.textContent.includes("Unrelated"));
  assert.equal(extractBundledArticle(bundle,"https://example.com/blog/missing"),null);
});
test("static templates are read without running any page code",()=>{
  const code="globalThis.__citPageExecuted=true; const post={slug:`the-right-post`,title:`A template title`,content:[{t:`p`,x:`"+paragraph+"`}]};";
  assert.equal(extractBundledArticle(code,url)?.title,"A template title");
  assert.equal((globalThis as Record<string,unknown>).__citPageExecuted,undefined);
  const dynamic=code.replace("x:`"+paragraph+"`","x:readPrivateData()");
  assert.equal(extractBundledArticle(dynamic,url),null);
});
test("fallback requests only same-origin scripts with bounded work",async()=>{
  const calls:string[]=[];
  const html='<script src="https://third-party.example/code.js"></script><script src="/assets/app.js"></script>';
  const result=await extractPublishedArticle(html,url,async script=>{calls.push(script);return bundle;});
  assert.equal(result?.title,"Correct article");
  assert.deepEqual(calls,["https://example.com/assets/app.js"]);
});
test("malformed code or unavailable script does not become article content",async()=>{
  assert.equal(extractBundledArticle("invalid the-right-post {{{",url),null);
  assert.equal(await extractPublishedArticle('<script src="/assets/app.js"></script>',url,async()=>{throw Error("Unavailable");}),null);
});
