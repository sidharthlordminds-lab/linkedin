import {test} from "node:test";
import assert from "node:assert/strict";
import {createClient} from "@libsql/client";
import {setDbForTests} from "./db.ts";
import {moduleWorkAllowed,accountWorkAllowed,agentWorkAllowed} from "./module-access.ts";
test("worker rechecks role policies and preserves queued work for disabled modules",async()=>{
 const d=createClient({url:"file::memory:"});setDbForTests(d);
 try{
  await d.executeMultiple("CREATE TABLE users(id TEXT,role TEXT,deletion_pending INTEGER);CREATE TABLE application_module_access(role TEXT,module_key TEXT,enabled INTEGER);CREATE TABLE admin_module_permissions(user_id TEXT,module_key TEXT,visible INTEGER,can_edit INTEGER);CREATE TABLE agents(id TEXT,workspace_id TEXT,created_by TEXT);CREATE TABLE linkedin_accounts(id TEXT,workspace_id TEXT);INSERT INTO users VALUES('owner','super_admin',0),('admin','admin',0),('user','user',0),('deleting','user',1);ALTER TABLE users ADD COLUMN account_disabled INTEGER DEFAULT 0;ALTER TABLE users ADD COLUMN approval_status TEXT DEFAULT 'approved';INSERT INTO linkedin_accounts VALUES('account','admin');");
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
  await d.execute("INSERT INTO admin_module_permissions VALUES('user','content',1,0)");
  assert.equal(await moduleWorkAllowed('user',['linkedin','content']),false);
  assert.equal(await moduleWorkAllowed('admin',['linkedin','content']),true);
  await d.execute("UPDATE admin_module_permissions SET can_edit=1 WHERE user_id='user'");
  assert.equal(await moduleWorkAllowed('user',['linkedin','content']),true);
  await d.execute("INSERT INTO admin_module_permissions VALUES('user','leads',1,0)");
  await d.execute("INSERT INTO agents VALUES('restricted-agent','owner','user'),('other-agent','owner','admin')");
  assert.equal(await agentWorkAllowed('restricted-agent',['linkedin','leads','ai']),false);
  assert.equal(await agentWorkAllowed('other-agent',['linkedin','leads','ai']),true);
  await d.execute("INSERT INTO admin_module_permissions VALUES('user','linkedin',1,0)");
  assert.equal(await moduleWorkAllowed('user',['content']),false);
  await d.execute("UPDATE users SET account_disabled=1 WHERE id='admin'");
  assert.equal(await agentWorkAllowed('other-agent',['linkedin']),false);
 }finally{setDbForTests(null);d.close()}
});
