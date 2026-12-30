import test from "node:test";
import assert from "node:assert/strict";
import { linkedInPostId, parseTrendResponse, topicsFromPosts, findLinkedInTrends } from "../src/lib/linkedin-trends.ts";
const packet=results=>({result:{content:[{type:'text',text:JSON.stringify({results})}]}});
const date='2026-12-20T00:00:00.000Z';
const url=id=>'https://www.linkedin.com/posts/person_topic-activity-'+id+'-abcd';

test('only direct LinkedIn post links are accepted and activity IDs are canonical',()=>{
 assert.equal(linkedInPostId(url('7540317574350401536')),'7540317574350401536');
 assert.equal(linkedInPostId('https://www.linkedin.com/feed/update/urn:li:activity:7540317574350401536/'),'7540317574350401536');
 for(const value of ['javascript:alert(1)','https://linkedin.com.evil.org/posts/person-activity-7540317574350401536','https://www.linkedin.com/in/person','https://www.linkedin.com/jobs/view/7540317574350401536','https://user:pass@www.linkedin.com/posts/person-activity-7540317574350401536',null])assert.equal(linkedInPostId(value),null);
});

test('dated results respect the requested window, duplicates are removed and unknown dates stay explicit',()=>{
 const posts=parseTrendResponse(packet([
  {url:url('7540317574350401536'),title:'Testing AI agents',author:'Author',publishedDate:date,text:'Testing coding agents improves code quality.'},
  {url:url('7540317574350401536'),title:'Duplicate',publishedDate:date},
  {url:url('7540317574350401537'),title:'Old post',publishedDate:'2026-01-01'},
  {url:url('7540317574350401538'),title:'Unknown date',text:'Software engineering and developer tools'},
  {url:url('7540317574350401539'),title:'Future date',publishedDate:'2027-02-01'},
  {url:'https://example.org/a',title:'Wrong domain'},
 ]),'2026-12-01',new Date('2026-12-28'));
 assert.equal(posts.length,2);
 assert.equal(posts[0].publishedAt,date);
 assert.equal(posts[1].publishedAt,null);
 assert.equal(posts[0].url,'https://www.linkedin.com/feed/update/urn:li:activity:7540317574350401536/');
 const topic=topicsFromPosts(posts).find(t=>t.label==='Software engineering');
 assert.deepEqual(topic.postIds,[posts[1].id]);
 assert.ok(topicsFromPosts(posts).every(t=>t.postIds.every(id=>posts.some(p=>p.id===id))));
 assert.equal(posts[0].likes,undefined);
});

test('empty search is distinct from malformed or rate-limited responses',()=>{
 assert.deepEqual(parseTrendResponse(packet([]),'2026-12-01'),[]);
 assert.throws(()=>parseTrendResponse({result:{isError:true,content:[]}},'2026-12-01'),/usage limit/);
 assert.throws(()=>parseTrendResponse({result:{content:[{type:'text',text:'unreadable'}]}},'2026-12-01'),/unreadable/);
});

test('search passes domain, time and optional region filters, and accepts an SSE result',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async(endpoint,options)=>{
  assert.equal(endpoint,'https://mcp.exa.ai/mcp?tools=web_search_advanced_exa');
  const request=JSON.parse(options.body).params.arguments;
  assert.deepEqual(request.includeDomains,['linkedin.com']);
  assert.equal(request.userLocation,'IN');
  assert.ok(request.startPublishedDate);
  const result=packet([{url:url('7540317574350401536'),title:'AI agents',publishedDate:new Date().toISOString(),text:'Testing AI agents.'}]);
  return new Response('event: message\ndata: '+JSON.stringify(result)+'\n');
 });
 const found=await findLinkedInTrends('AI agents',7,'IN');
 assert.equal(found.posts.length,1);
 assert.equal(found.undatedCount,0);
 assert.equal(fetch.mock.callCount(),1);
});
