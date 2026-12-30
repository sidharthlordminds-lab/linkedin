import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@libsql/client";
import { db, setDbForTests } from "../db.ts";
import { queueInsightsSync, insightsSyncStatus } from "../../../shared/insights-sync.ts";
import { manualInsightsPass, manualSyncScope } from "./pass.ts";
import { takeSlot } from "../safety/slots.ts";

async function fresh() {
  const client=createClient({url:':memory:'});
  setDbForTests(client);
  await client.batch([
    "CREATE TABLE linkedin_accounts(id TEXT PRIMARY KEY,workspace_id TEXT,status TEXT,country TEXT,profile_url TEXT,connection_mode TEXT)",
    "CREATE TABLE linkedin_sync_requests(linkedin_account_id TEXT PRIMARY KEY,id TEXT,workspace_id TEXT,status TEXT,requested_at INTEGER,updated_at INTEGER,cursor TEXT DEFAULT '',checked INTEGER DEFAULT 0,refreshed INTEGER DEFAULT 0,deleted INTEGER DEFAULT 0,unreadable INTEGER DEFAULT 0,message TEXT DEFAULT '',kind TEXT DEFAULT 'posts',step TEXT DEFAULT '')",
    "INSERT INTO linkedin_accounts VALUES ('a','owner','active','IN',NULL,'direct'),('b','other','active','IN',NULL,'direct'),('c','owner','disconnected','IN',NULL,'direct')",
  ]);
  return client;
}

test('manual requests are workspace scoped, idempotent while active, and retryable after completion',async()=>{
  const client=await fresh();
  try {
    assert.equal(await queueInsightsSync(client,'owner'),1);
    const initial=await insightsSyncStatus(client,'owner');
    assert.equal(initial.length,1);
    assert.equal(initial[0]!.status,'queued');
    assert.deepEqual(await insightsSyncStatus(client,'other'),[]);
    await queueInsightsSync(client,'owner');
    assert.equal((await insightsSyncStatus(client,'owner'))[0]!.id,initial[0]!.id);
    await client.execute("UPDATE linkedin_sync_requests SET status='running',checked=3");
    await queueInsightsSync(client,'owner');
    assert.equal((await insightsSyncStatus(client,'owner'))[0]!.checked,3);
    await client.execute("UPDATE linkedin_sync_requests SET status='completed'");
    await queueInsightsSync(client,'owner');
    assert.notEqual((await insightsSyncStatus(client,'owner'))[0]!.id,initial[0]!.id);
    assert.equal((await insightsSyncStatus(client,'owner'))[0]!.checked,0);
    assert.equal(await queueInsightsSync(client,'missing'),0);
  } finally {client.close();setDbForTests(null);}
});

test('busy sessions stay queued, disconnected accounts fail without opening a browser',async()=>{
  const client=await fresh();
  try {
    await queueInsightsSync(client,'owner');
    const lease=takeSlot('a');
    try {await manualInsightsPass();}finally{lease.release();}
    assert.equal((await insightsSyncStatus(client,'owner'))[0]!.status,'queued');
    await client.execute("UPDATE linkedin_accounts SET status='disconnected' WHERE id='a'");
    await manualInsightsPass();
    assert.equal((await client.execute("SELECT status FROM linkedin_sync_requests")).rows[0]!.status,'failed');
  } finally {client.close();setDbForTests(null);}
});

test('interrupted requests expire and can be requested again',async()=>{
  const client=await fresh();
  try {
    await queueInsightsSync(client,'owner');
    await client.execute("UPDATE linkedin_sync_requests SET status='running',updated_at=0");
    assert.equal((await insightsSyncStatus(client,'owner'))[0]!.status,'failed');
    await queueInsightsSync(client,'owner');
    assert.equal((await insightsSyncStatus(client,'owner'))[0]!.status,'queued');
  } finally {client.close();setDbForTests(null);}
});


test('manual sync covers every batch without skipping rows removed by deletion detection',async()=>{
  const client=await fresh();
  try {
    await client.batch([
      "CREATE TABLE posts(id TEXT PRIMARY KEY,status TEXT,linkedin_account_id TEXT,published_at INTEGER,linkedin_post_url TEXT,linkedin_post_id TEXT)",
      "CREATE TABLE post_analytics(post_id TEXT)",
    ]);
    for(let i=0;i<10;i++) await client.execute({sql:"INSERT INTO posts VALUES (?,'published','a',1,'https://www.linkedin.com/feed/update/urn:li:activity:1234567890123/',NULL)",args:['p'+i]});
    await queueInsightsSync(client,'owner');
    const seen:string[]=[];
    const read:Parameters<typeof manualInsightsPass>[0]=async(account,posts,job)=>{
      assert.equal(account.workspaceId,'owner');
      for(const post of posts) {
        seen.push(post.postId);
        await client.execute({sql:"UPDATE posts SET status='deleted' WHERE id=?",args:[post.postId]});
        await client.execute({sql:"UPDATE linkedin_sync_requests SET cursor=?,checked=checked+1,deleted=deleted+1 WHERE id=?",args:[post.postId,String(job)]});
      }
    };
    await manualInsightsPass(read);
    assert.equal((await insightsSyncStatus(client,'owner'))[0]!.status,'queued');
    assert.equal(seen.length,8);
    await manualInsightsPass(read);
    const job=(await insightsSyncStatus(client,'owner'))[0]!;
    assert.equal(job.status,'completed');
    assert.equal(job.checked,10);
    assert.equal(job.deleted,10);
    assert.equal(new Set(seen).size,10);
  } finally {client.close();setDbForTests(null);}
});


test('post sync excludes account work and account sync excludes post work',async()=>{
  assert.deepEqual(manualSyncScope('posts'),{posts:true,account:false});
  assert.deepEqual(manualSyncScope('account'),{posts:false,account:true});
  const client=await fresh();
  try {
    await queueInsightsSync(client,'owner','account');
    assert.equal((await insightsSyncStatus(client,'owner'))[0]!.kind,'account');
    let seen=false;
    await manualInsightsPass(async(account,posts,job,first,kind)=>{
      assert.equal(kind,'account');
      assert.equal(posts.length,0);
      seen=true;
    });
    assert.equal(seen,true);
    const result=(await insightsSyncStatus(client,'owner'))[0]!;
    assert.equal(result.status,'completed');
    assert.match(String(result.step),/Account analytics sync finished/);
    await queueInsightsSync(client,'owner','posts');
    assert.equal((await insightsSyncStatus(client,'owner'))[0]!.kind,'posts');
  } finally {client.close();setDbForTests(null);}
});
