import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@libsql/client';
import {db,setDbForTests} from '../db.ts';
import {feedRequest,queueFeedRequest,expireFeedRequests,feedAccounts} from '../../../shared/linkedin-feed-queue.ts';
import {feedPass} from './feed-pass.ts';
import {takeSlot} from '../safety/slots.ts';
async function fresh(){
 const client=createClient({url:':memory:'});setDbForTests(client);
 await client.batch([
  "CREATE TABLE linkedin_accounts(id TEXT PRIMARY KEY,workspace_id TEXT,status TEXT,country TEXT,full_name TEXT,email TEXT,created_at INTEGER)",
  "CREATE TABLE linkedin_feed_requests(linkedin_account_id TEXT PRIMARY KEY,id TEXT,workspace_id TEXT,status TEXT DEFAULT 'queued',subject TEXT DEFAULT '',days INTEGER DEFAULT 30,step TEXT DEFAULT 'Waiting for the LinkedIn session',scanned INTEGER DEFAULT 0,result_json TEXT,error TEXT DEFAULT '',requested_at INTEGER,updated_at INTEGER)",
  "INSERT INTO linkedin_accounts VALUES ('a','owner','active','IN','Account A','a@example.org',1),('b','other','active','IN','Account B','b@example.org',2)",
 ]);return client;
}
test('feed requests are scoped to the connected workspace and repeated clicks reuse active jobs',async()=>{
 const client=await fresh();try{
  assert.deepEqual((await feedAccounts(client,'owner')).map(a=>a.id),['a']);
  assert.equal((await queueFeedRequest(client,'other','a','',30)).job,null);
  const initial=await queueFeedRequest(client,'owner','a','AI',30);assert.equal(initial.created,true);
  const repeated=await queueFeedRequest(client,'owner','a','Marketing',7);assert.equal(repeated.created,false);assert.equal(repeated.job!.id,initial.job!.id);assert.equal(repeated.job!.subject,'AI');
  assert.equal(await feedRequest(client,'other','a'),null);
  await client.execute("UPDATE linkedin_feed_requests SET status='completed',result_json='{\"posts\":[]}'");
  const again=await queueFeedRequest(client,'owner','a','',7);assert.notEqual(again.job!.id,initial.job!.id);assert.equal(again.job!.result,null);
 }finally{client.close();setDbForTests(null);}
});
test('feed reading waits for a busy account and fails disconnected accounts without opening a browser',async()=>{
 const client=await fresh();try{
  await queueFeedRequest(client,'owner','a','',30);const lease=takeSlot('a');
  try{await feedPass();}finally{lease.release();}
  assert.equal((await feedRequest(client,'owner','a'))!.status,'queued');
  await client.execute("UPDATE linkedin_accounts SET status='disconnected' WHERE id='a'");await feedPass();
  assert.equal((await db().execute('SELECT status FROM linkedin_feed_requests')).rows[0]!.status,'failed');
 }finally{client.close();setDbForTests(null);}
});
test('interrupted feed requests become retryable',async()=>{
 const client=await fresh();try{
  await queueFeedRequest(client,'owner','a','',30);await client.execute("UPDATE linkedin_feed_requests SET status='running',updated_at=0");
  await expireFeedRequests(client);assert.equal((await feedRequest(client,'owner','a'))!.status,'failed');
  assert.equal((await queueFeedRequest(client,'owner','a','',30)).created,true);
 }finally{client.close();setDbForTests(null);}
});
