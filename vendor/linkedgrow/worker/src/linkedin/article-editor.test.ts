import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "patchright";
import { enterArticleBody,openArticleConfirmation,articlePublishButton } from "./article-editor.ts";

test("native paste updates the article document and Next waits for its saved state",async(t)=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('https://www.linkedin.com/**',route=>route.request().method()==='POST'?route.fulfill({json:{data:{content:[{textBlock:{content:{text:route.request().postData()}}}]}}}):route.fulfill({contentType:'text/html',body:`<main>
    <div aria-label="Article editor content" contenteditable="true">Old draft</div>
    <span class="article-editor-article-status__message">Saving…</span>
    <button class="article-editor-nav__publish">Next</button>
    <button>Publish</button><div id="layer"></div>
    <script>
      window.saved=false;window.nextClicks=0;window.published=0;document.body.dataset.published="0";
      document.querySelector('[contenteditable]').addEventListener('paste',event=>{
        const text=event.clipboardData.getData('text/plain');document.body.dataset.pasted=text;
        setTimeout(async()=>{await fetch('/voyager/api/voyagerPublishingDashFirstPartyArticles/test',{method:'POST',body:text});window.saved=true;document.querySelector('.article-editor-article-status__message').textContent='Draft - saved'},700);
      });
      document.querySelector('.article-editor-nav__publish').onclick=()=>{
        if(!window.saved)throw Error('Next clicked before save');window.nextClicks++;document.body.dataset.nextClicks=String(window.nextClicks);
        document.querySelector('#layer').innerHTML='<div role="dialog"><button onclick="window.published++">Publish</button></div>';
      };
    </script></main>`}));
  await page.goto('https://www.linkedin.com/article/new/');
  const body='A full article body.\n\nSecond paragraph with Unicode café and numbers 123.';
  await enterArticleBody(page,page.getByRole('textbox').or(page.locator('[contenteditable]')),body);
  assert.equal(await page.evaluate(()=> document.body.dataset.pasted),body);
  const button=await openArticleConfirmation(page);
  assert.equal(await page.evaluate(()=> Number(document.body.dataset.nextClicks)),1);
  assert.equal(await page.evaluate(()=> Number(document.body.dataset.published)),0);
  assert.equal(await button.evaluate(node=>node.closest('[role=dialog]')!==null),true);
  await browser.close();
});

test("the final article control is scoped to its visible confirmation",async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',args:['--no-sandbox']});
  const page=await browser.newPage();
  await page.setContent('<button>Publish</button><div role="dialog" hidden><button>Publish</button></div><div role="dialog"><button>Post</button></div>');
  const button=await articlePublishButton(page);assert.equal(await button.innerText(),'Post');
  await page.setContent('<div role="dialog"><button disabled>Publish</button></div>');
  await assert.rejects(articlePublishButton(page),/disabled/);
  await browser.close();
});

test("cover preview must close before the article editor is usable",async(t)=>{
  const {attachArticleCover}=await import("./article-cover.ts");
  const {writeFileSync,unlinkSync}=await import("node:fs");
  const file="/tmp/cit-cover.png";
  writeFileSync(file,Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=","base64"));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",args:["--no-sandbox"]});
  t.after(async()=>{await browser.close();unlinkSync(file)});
  const page=await browser.newPage();
  await page.setContent(`<input type=file hidden onchange="setTimeout(()=>document.querySelector('dialog').showModal(),1800)">
    <button aria-label="Upload from computer" onclick="document.querySelector('input').click()">Upload</button>
    <textarea class="article-editor-headline__textarea"></textarea>
    <dialog><img class="media-editor-content-preview__image" alt="preview"><button onclick="if(this.textContent==='Next')this.textContent='Apply';else this.closest('dialog').close()">Next</button></dialog>`);
  await attachArticleCover(page,file);
  assert.equal(await page.locator('dialog').isVisible(),false);
});
