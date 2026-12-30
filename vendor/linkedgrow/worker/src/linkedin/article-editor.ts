import type { Page, Locator } from "patchright";

export const normalizeArticleText = (value:string) => value.replace(/\s+/gu," ").trim();

export function savedArticleText(payload:unknown):string {
  const data=(payload as {data?:{content?:{textBlock?:{content?:{text?:string}}}[]}})?.data;
  return (data?.content??[]).map(block=>block.textBlock?.content?.text??"").join("\n\n");
}

/** Native paste updates ProseMirror's document; insertText/fill can leave only DOM text. */
export async function enterArticleBody(page:Page, editor:Locator, body:string):Promise<void> {
  const saved=page.waitForResponse(async response=>{
    if(!response.url().includes('/voyagerPublishingDashFirstPartyArticles/') || !response.ok() || response.request().method()!=='POST')return false;
    return normalizeArticleText(savedArticleText(await response.json().catch(()=>null)))===normalizeArticleText(body);
  },{timeout:45_000});
  void saved.catch(()=>{});
  await editor.waitFor({state:"visible",timeout:15_000});
  // LinkedIn binds its rich editor after the first interaction. Pasting before
  // that binding drops the input on company-author articles in particular.
  await editor.click();
  await page.waitForTimeout(1200);
  await editor.focus();
  await editor.press("ControlOrMeta+A");
  await editor.press("Backspace");
  await page.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:"https://www.linkedin.com"});
  await page.evaluate(text=>navigator.clipboard.writeText(text),body);
  await editor.focus();
  await editor.press("ControlOrMeta+V");
  // A real input transaction and blur commit the pasted ProseMirror document.
  // The temporary space is removed before the read-back and save acknowledgement.
  await editor.press("End");
  await editor.press("Space");
  await editor.press("Backspace");
  await editor.press("Tab");
  await page.waitForFunction(({selector,wanted})=>{
    const element=document.querySelector<HTMLElement>(selector);
    return !!element && (element.innerText||"").replace(/\s+/gu," ").trim()===wanted;
  },{selector:'[aria-label="Article editor content"], div.ProseMirror[contenteditable="true"]',wanted:normalizeArticleText(body)},{timeout:10_000});
  try { await saved; }
  catch { throw new Error("LinkedIn did not confirm saving the full article body. Nothing was published."); }
}

export async function waitForArticleSaved(page:Page):Promise<void> {
  // Autosave is debounced: an old "saved" badge can remain just after a paste.
  // Let the pending edit enter the save cycle before accepting that badge.
  await page.waitForTimeout(1200);
  const saved=page.locator('.article-editor-article-status__message').filter({hasText:/\bsaved\b/i});
  await saved.waitFor({state:"visible",timeout:45_000});
}

/** Scope to the actual confirmation, never the editor's Next button or a feed button. */
export async function articlePublishButton(page:Page):Promise<Locator> {
  const panels=page.locator('dialog[open], [role="dialog"], .artdeco-modal');
  const button=panels.getByRole("button",{name:/^\s*(?:Publish|Post)\s*$/i}).filter({visible:true}).last();
  await button.waitFor({state:"visible",timeout:15_000});
  if(!await button.isEnabled())throw new Error("LinkedIn kept the article Publish button disabled. Check the article confirmation.");
  return button;
}

export async function openArticleConfirmation(page:Page):Promise<Locator> {
  const next=page.locator('button.article-editor-nav__publish').first();
  await waitForArticleSaved(page);
  await next.click();
  try{return await articlePublishButton(page);}
  catch(error){
    const alerts=(await page.locator('[role="alert"],.artdeco-toast-item__message').allTextContents()).join(" ");
    if(/still saving/i.test(alerts)){
      await waitForArticleSaved(page);
      // This retries Next only. The final publishing action is never repeated.
      await next.click();
      return articlePublishButton(page);
    }
    if(/(?:title|body text).*required/i.test(alerts))throw new Error("LinkedIn did not save the article title or body. Nothing was published.");
    throw error;
  }
}
