import {test} from 'node:test';
import assert from 'node:assert/strict';
import {feedResults,observedCount,type FeedCard} from './feed-reader.ts';
const now=new Date('2026-12-28T12:00:00Z');
const id=(days:number)=>String(BigInt(now.getTime()-days*86400000)<<BigInt(22));
const card=(days:number,text:string,reactionText:string|null=null):FeedCard=>({id:id(days),text,author:'Author',reactionText,commentText:null,repostText:null});

test('only explicit observed counts become numbers',()=>{
 assert.equal(observedCount('1.2K'),1200);assert.equal(observedCount('0'),0);assert.equal(observedCount('34 comments'),34);
 for(const value of [null,'Like','Jane and 14 others','2 days ago'])assert.equal(observedCount(value),null);
});
test('feed ranking uses observed engagement, deduplicates and excludes old posts',()=>{
 const first=card(1,'AI agents and software engineering need better testing.','10');first.commentText='2 comments';
 const second=card(2,'Leadership requires listening carefully to every member of your team.','50');
 const duplicate={...first,reactionText:null};
 const result=feedResults([first,second,duplicate,card(100,'An older post about software engineering and AI agents.','900')],'',30,now);
 assert.equal(result.posts.length,2);assert.equal(result.posts[0]!.id,second.id);
 assert.equal(result.posts[1]!.reactions,10);assert.equal(result.posts[1]!.comments,2);assert.equal(result.posts[1]!.reposts,null);
 assert.equal(result.provider,'My LinkedIn Feed');assert.equal(result.scannedCount,3);
 assert.ok(result.topics.every(t=>t.postIds.every(id=>result.posts.some(p=>p.id===id))));
});
test('optional subject filter does not match AI inside unrelated words',()=>{
 const data=[card(1,'AI agents can help teams develop a better software testing process.'),card(2,'Paid advertising requires clear creative and a budget to reach people.')];
 const result=feedResults(data,'AI',30,now);assert.equal(result.posts.length,1);assert.equal(result.posts[0]!.id,data[0]!.id);
 assert.equal(feedResults(data,'',30,now).posts.length,2);
});


test('cards without exposed permalinks never receive inferred source links or dates',()=>{
 const result=feedResults([{id:'feed:observed-card',cardKey:'observed-card',text:'A useful discussion about software engineering and testing.',author:'Author',reactionText:'487',commentText:'25',repostText:'1'}],'',30,now);
 assert.equal(result.posts[0]!.url,'https://www.linkedin.com/feed/');
 assert.equal(result.posts[0]!.sourceLink,'feed');
 assert.equal(result.posts[0]!.publishedAt,null);
 assert.equal(result.posts[0]!.comments,25);
});
