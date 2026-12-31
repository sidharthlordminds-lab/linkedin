import {test} from "node:test";
import assert from "node:assert/strict";
import {createClient} from "@libsql/client";
import {setDbForTests} from "./db.ts";
import {moduleWorkAllowed,accountWorkAllowed} from "./module-access.ts";
test("worker rechecks role policies and preserves queued work for disabled modules",async()=>{
 const d=createClient({url:"file::memory:"});setDbForTests(d);
 try{
  await d.executeMultiple("CREATE TABLE users(id TEXT,role TEXT,deletion_pending INTEGER);CREATE TABLE application_module_access(role TEXT,module_key TEXT,enabled INTEGER);CREATE TABLE linkedin_accounts(id TEXT,workspace_id TEXT);INSERT INTO users VALUES('owner','super_admin',0),('admin','admin',0),('user','user',0),('deleting','user',1);INSERT INTO linkedin_accounts VALUES('account','admin');");
  assert.equal(await moduleWorkAllowed('user',['linkedin','content']),true);
  await d.execute("INSERT INTO application_module_access VALUES('user','content',0),('admin','linkedin',0)");
  assert.equal(await moduleWorkAllowed('user',['linkedin','content']),false);
  assert.equal(await moduleWorkAllowed('user',['linkedin','trending']),true);
  assert.equal(await moduleWorkAllowed('owner',['linkedin','content']),true);
  assert.equal(await accountWorkAllowed('account',['linkedin']),false);
  assert.equal(await moduleWorkAllowed('missing',['linkedin']),false);
  assert.equal(await moduleWorkAllowed('deleting',['linkedin']),false);
  await d.execute("UPDATE users SET role='admin' WHERE id='user'");
  assert.equal(await moduleWorkAllowed('user',['linkedin']),false);
  await d.execute("UPDATE application_module_access SET enabled=1 WHERE role='admin'");
  assert.equal(await moduleWorkAllowed('user',['linkedin']),true);
 }finally{setDbForTests(null);d.close()}
});
