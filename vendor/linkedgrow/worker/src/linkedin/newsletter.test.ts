import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "patchright";
import { selectNewsletter, verifyNewsletter } from "./newsletter.ts";
import { publishArticle } from "./article.ts";

test("issue flows through the long-form editor to a simulated publication for either destination", async t => {
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || "/usr/bin/google-chrome",args:["--no-sandbox"]});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  // Intercept every request. No connection to LinkedIn or a real account.
  await page.route("**/*", route => {
    const request = route.request();
    if (request.method() === "POST") {
      return route.fulfill({json:{data:{content:[{textBlock:{content:{text:request.postData()}}}]}}});
    }
    const author = new URL(request.url()).searchParams.has("author") ? "Example Company" : "Example Member";
    return route.fulfill({contentType:"text/html",body:`
      <div class="article-editor-actor-toggle__dropdown">
        <button class="artdeco-dropdown__trigger" onclick="document.querySelector('section').hidden=false">
          <span class="article-editor-actor-toggle__author-title">${author}</span>
          <span class="article-editor-actor-toggle__author-subtitle"><span id="series">Individual article</span></span>
        </button>
        <section hidden class="artdeco-dropdown__content">
          <button onclick="document.querySelector('#series').textContent=this.textContent;this.parentElement.hidden=true">Engineering</button>
        </section>
      </div>
      <textarea class="article-editor-headline__textarea"></textarea>
      <div contenteditable="true" aria-label="Article editor content"></div>
      <span class="article-editor-article-status__message">Saving</span>
      <button class="article-editor-nav__publish" onclick="document.querySelector('dialog').showModal()">Next</button>
      <dialog role="dialog"><div contenteditable="true"></div>
        <button onclick="history.pushState({},'', '/pulse/test');this.parentElement.close()">Publish</button>
      </dialog>
      <script>
        document.querySelector('[contenteditable]').onpaste = async event => {
          await fetch('/voyagerPublishingDashFirstPartyArticles/test',{method:'POST',body:event.clipboardData.getData('text/plain')});
          document.querySelector('.article-editor-article-status__message').textContent='Saved';
        }
      </script>`});
  });
  for (const companyPage of [undefined,{name:"Example Company",organizationId:"12345",url:"https://www.linkedin.com/company/12345/"}]) {
    const result = await publishArticle(page,{
      title:"A new issue", body:"Opening paragraph.\n\nClosing paragraph.",caption:"Read this issue.",
      profileUrl:null, companyPage, newsletter:{name:"Engineering",author:companyPage?.name || "Example Member"}
    });
    assert.equal(result.verified,true);
    assert.equal(result.url,"https://www.linkedin.com/pulse/test");
    assert.equal(await page.locator("#series").textContent(),"Engineering");
  }
});

test("newsletter selection is scoped to the author and must survive confirmation", async t => {
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || "/usr/bin/google-chrome",args:["--no-sandbox"]});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  for (const author of ["Profile Name","Company Page"]) {
    const target = {name:"Dev Weekly",author};
    await page.setContent(`<div class="article-editor-actor-toggle__dropdown">
      <button class="artdeco-dropdown__trigger" onclick="document.querySelector('section').hidden=false">
        <span class="article-editor-actor-toggle__author-title">${author}</span>
        <span class="article-editor-actor-toggle__author-subtitle"><span id="selection">Individual article</span></span>
      </button>
      <section class="artdeco-dropdown__content" hidden>
        <button>Dev Weekly Plus</button>
        <button onclick="document.getElementById('selection').textContent=this.textContent;this.parentElement.hidden=true">Dev Weekly</button>
      </section></div><button>Dev Weekly</button>`);
    await assert.rejects(selectNewsletter(page,{...target,author:"Wrong"}), /author/);
    await assert.rejects(selectNewsletter(page,{...target,name:"Individual article"}), /exact name/);
    await selectNewsletter(page,target);
    await verifyNewsletter(page,target);
    await page.locator("#selection").evaluate(el=>el.textContent="Individual article");
    await assert.rejects(verifyNewsletter(page,target), /did not confirm/);
    await page.locator("section").evaluate(el=>el.append(el.lastElementChild!.cloneNode(true)));
    await assert.rejects(selectNewsletter(page,target),/unique newsletter/);
  }
});

test("discovery reads only the chosen author's Publish to list, including an empty list",async t=>{
 const {readNewsletters}=await import("./newsletter.ts");
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",args:["--no-sandbox"]});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 let company=false;
 await page.route("**/*",r=>{
   company=r.request().url().includes("author=");
   return r.fulfill({contentType:"text/html",body:`<div class="article-editor-actor-toggle__dropdown">
   <button class="artdeco-dropdown__trigger">Choose</button>
   <span class="article-editor-actor-toggle__author-title">${company?"Company":"Member"}</span>
   <fieldset><legend>Publish as</legend><div role="radiogroup"><button role="radio">Unrelated Page</button></div></fieldset>
   <fieldset><legend>Publish to</legend><button role="radio">Individual article</button>
   <div role="radiogroup">${company?'<button role="radio"><span class="article-editor-entity-selector-item__description-double-line">Company Weekly</span><small>20 subscribers</small></button>':""}</div>
   </fieldset></div>`});
 });
 assert.deepEqual(await readNewsletters(page,{author:"Member"}),[]);
 assert.deepEqual(await readNewsletters(page,{author:"Company",organizationId:"123"}),[{name:"Company Weekly"}]);
 await assert.rejects(readNewsletters(page,{author:"Wrong"}),/author/);
});
