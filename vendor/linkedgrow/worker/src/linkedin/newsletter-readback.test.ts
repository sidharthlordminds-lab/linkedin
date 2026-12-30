
import test from "node:test";
import assert from "node:assert/strict";
import {chromium} from "patchright";
import {findNewsletterIssue} from "./newsletter-readback.ts";
test("newsletter verification requires the issue body and newsletter, not just a share title",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage();
 await page.route("**/*",r=>r.fulfill({contentType:"text/html",body:r.request().url().includes("/pulse/")?
 '<h1>My issue</h1><article>The verified full body.</article><a href="/newsletters/123/">Weekly</a>':
 '<a href="/pulse/my-issue?tracking=123">My issue</a>'}));
 assert.equal(await findNewsletterIssue(page,"https://www.linkedin.com/in/example/","My issue","The verified full body.","Weekly"),"https://www.linkedin.com/pulse/my-issue");
 assert.equal(await findNewsletterIssue(page,"https://www.linkedin.com/in/example/","My issue","Different body","Weekly"),null);
 assert.equal(await findNewsletterIssue(page,"https://www.linkedin.com/in/example/","My issue","The verified full body.","Wrong newsletter"),null);
});
