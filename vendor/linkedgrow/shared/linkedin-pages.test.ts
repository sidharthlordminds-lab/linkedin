import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { normalizeCompanyPageUrl,resolvePageDestination } from "./linkedin-pages.ts";

test("company URLs are canonical, bounded and restricted to LinkedIn",()=>{
  assert.equal(normalizeCompanyPageUrl("https://linkedin.com/company/Example/"),"https://www.linkedin.com/company/example/");
  for(const url of ["http://linkedin.com/company/test/","https://linkedin.com.evil.test/company/test/","https://user@linkedin.com/company/test/","https://www.linkedin.com/company/test/admin/","https://www.linkedin.com/company/test/?redirect=x","https://www.linkedin.com/in/person/",null,{},"javascript:alert(1)"]) {
    assert.throws(()=>normalizeCompanyPageUrl(url));
  }
});

test("Page resolution enforces workspace, connected account and verified Page status",async()=>{
  const sqlite=new DatabaseSync(":memory:");
  sqlite.exec("CREATE TABLE linkedin_accounts(id TEXT,workspace_id TEXT,status TEXT);CREATE TABLE linkedin_pages(id TEXT,workspace_id TEXT,linkedin_account_id TEXT,organization_id TEXT,name TEXT,status TEXT)");
  sqlite.exec("INSERT INTO linkedin_accounts VALUES('account-a','workspace-a','active'),('account-b','workspace-b','active');INSERT INTO linkedin_pages VALUES('page-a','workspace-a','account-a','123','Example','connected'),('unverified','workspace-a','account-a','456','Queued','queued'),('foreign','workspace-b','account-b','789','Other workspace','connected')");
  const client={execute:async(statement:string|{sql:string;args:(string|number|null)[]})=>{const sql=typeof statement==='string'?statement:statement.sql;return{rows:sqlite.prepare(sql).all(...(typeof statement==='string'?[]:statement.args)) as Record<string,unknown>[]};}};
  assert.equal(await resolvePageDestination(client,'workspace-a',undefined,null),null);
  const page=await resolvePageDestination(client,'workspace-a',null,'page-a');
  assert.equal(page?.linkedinAccountId,'account-a');assert.equal(page?.organizationId,'123');
  for(const [workspace,account,id] of [['workspace-a','account-b','page-a'],['workspace-a','account-a','foreign'],['workspace-a',null,'unverified'],['workspace-a',null,'missing']])await assert.rejects(resolvePageDestination(client,workspace as string,account,id));
  sqlite.exec("UPDATE linkedin_accounts SET status='challenged' WHERE id='account-a'");
  await assert.rejects(resolvePageDestination(client,'workspace-a',null,'page-a'));
  sqlite.exec("UPDATE linkedin_accounts SET status='active';UPDATE linkedin_pages SET status='disconnected' WHERE id='page-a'");
  await assert.rejects(resolvePageDestination(client,'workspace-a',null,'page-a'));
  sqlite.close();
});
