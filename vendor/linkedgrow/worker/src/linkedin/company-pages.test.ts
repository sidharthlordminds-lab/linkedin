import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "patchright";
import { inspectCompanyPage,assertCompanyComposer,assertProfileComposer,cleanCompanyPageName } from "./company-pages.ts";

test("company author checks use the composer header and reject unrelated feed evidence",async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
  const page=await browser.newPage();
  const target={organizationId:'123',name:'Example',url:'https://www.linkedin.com/company/123/'};
  await page.setContent('<div role="dialog"><a href="https://www.linkedin.com/company/123/">Example</a><div contenteditable="true">Post</div><button>Post</button></div>');
  await assertCompanyComposer(page.getByRole('dialog'),target);
  await assert.rejects(assertProfileComposer(page.getByRole('dialog')));
  await page.setContent('<div role="dialog"><img alt="Example logo" style="width:30px;height:30px"><div contenteditable="true">Post</div><button>Post</button></div>');
  await assertCompanyComposer(page.getByRole('dialog'),target);
  await page.setContent('<div role="dialog"><a href="https://www.linkedin.com/in/person/">Person</a><div contenteditable="true"><a href="https://www.linkedin.com/company/123/">Example</a></div><button>Post</button></div>');
  await assert.rejects(assertCompanyComposer(page.getByRole('dialog'),target));
  await assertProfileComposer(page.getByRole('dialog'));
  await page.setContent('<main><a href="https://www.linkedin.com/company/123/">Unrelated Page in feed</a><section><a href="https://www.linkedin.com/in/person/">Person</a><div contenteditable="true">Post</div><button>Post</button></section></main>');
  await assert.rejects(assertCompanyComposer(page.locator('body'),target));
  await browser.close();
});

test("Page access requires the expected admin route and a posting control",async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
  const page=await browser.newPage();
  await page.route('https://www.linkedin.com/**',route=>route.fulfill({body:'<html><title>Example | LinkedIn</title><main><a href="/company/123/">Example</a><button>Create a post</button></main></html>',contentType:'text/html'}));
  const found=await inspectCompanyPage(page,'https://www.linkedin.com/company/123/','123');
  assert.equal(found.organizationId,'123');assert.equal(found.name,'Example');
  await assert.rejects(inspectCompanyPage(page,'https://www.linkedin.com/company/123/','999'));
  await browser.close();
});

test("Page name extraction ignores admin tabs and follower counts",async()=>{
  assert.equal(cleanCompanyPageName("643 followers"),"");
  assert.equal(cleanCompanyPageName("Dashboard"),"");
  assert.equal(cleanCompanyPageName("Page posts"),"");
  assert.equal(cleanCompanyPageName("The Pixelated Café logo"),"The Pixelated Café");
  assert.equal(cleanCompanyPageName("Company: TheFooBar"),"TheFooBar");
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
  try {
    const page=await browser.newPage();
    await page.route('https://www.linkedin.com/**',route=>route.fulfill({body:'<html><meta charset="utf-8"><title>Dashboard | LinkedIn</title><main><a href="/company/104389653/admin/analytics/followers/">643 followers</a><a href="/company/104389653/admin/dashboard/">Dashboard</a><h1>The Pixelated Café</h1><button>Create</button></main></html>',contentType:'text/html; charset=utf-8'}));
    const found=await inspectCompanyPage(page,'https://www.linkedin.com/company/104389653/','104389653','643 followers');
    assert.equal(found.name,'The Pixelated Café');
  } finally {
    await browser.close();
  }
});
