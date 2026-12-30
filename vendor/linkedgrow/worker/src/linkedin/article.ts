import {findNewsletterIssue} from "./newsletter-readback.ts";
import {attachArticleCover} from "./article-cover.ts";
import { enterArticleBody,openArticleConfirmation,articlePublishButton,normalizeArticleText } from "./article-editor.ts";
import { selectNewsletter, verifyNewsletter, type Newsletter } from "./newsletter.ts";
import { capturePage } from "./diagnose.ts";
import type { Page } from "patchright";
import { dwell, sleep } from "../browser/human.ts";
import { log } from "../logger.ts";
import { PublishError, findPublishedUrl, type PublishResult } from "./publish.ts";
import type { CompanyPageIdentity } from "./company-pages.ts";

export interface PublishArticleInput {
  title: string;
  body: string;
  caption?: string | null;
  filePath?: string | null;
  profileUrl: string | null;
  companyPage?: CompanyPageIdentity;
  newsletter?: Newsletter;
  checkExisting?: boolean;
  rehearse?: boolean;
}

export async function publishArticle(
  page: Page,
  input: PublishArticleInput
): Promise<PublishResult> {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title) {
    throw new PublishError("An article needs a title, so nothing was published.", {
      permanent: true,
    });
  }
  if (!body) {
    throw new PublishError("An article needs body text, so nothing was published.", {
      permanent: true,
    });
  }

  const lookupBase = input.companyPage ? input.companyPage.url : input.profileUrl;
  if(input.checkExisting && input.newsletter && lookupBase) {
    const found=await findNewsletterIssue(page,lookupBase,title,body,input.newsletter.name);
    if(found)return {url:found,verified:true,scheduled:false};
  }
  if(!input.newsletter && input.checkExisting && lookupBase) {
    const existing=await findPublishedUrl(page,lookupBase,title);
    if(existing)return {url:existing,verified:true,scheduled:false};
  }

  const editorUrl = input.companyPage
    ? `https://www.linkedin.com/article/new/?author=${encodeURIComponent(
        `urn:li:fs_normalized_company:${input.companyPage.organizationId}`
      )}`
    : "https://www.linkedin.com/article/new/";

  await page.goto(editorUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
  const headline = page.locator("textarea.article-editor-headline__textarea").first();
  await headline.waitFor({ state: "visible", timeout: 25_000 }).catch(() => {});
  if (!(await headline.isVisible().catch(() => false))) {
    throw new PublishError("LinkedIn's article editor did not load. Nothing was published.");
  }
  await dwell(300, 600);

  if (input.companyPage) {
    const authorText = await page
      .locator("button.artdeco-dropdown__trigger")
      .allTextContents()
      .then((items) => items.join(" ").toLowerCase())
      .catch(() => "");
    if (!authorText.includes(input.companyPage.name.toLowerCase())) {
      throw new PublishError(
        `Could not verify ${input.companyPage.name} as the article author. Nothing was published.`
      );
    }
  }

  if (input.newsletter) await selectNewsletter(page, input.newsletter);
  if (input.filePath) await attachArticleCover(page,input.filePath);

  await headline.click();
  await page.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:"https://www.linkedin.com"});
  await page.evaluate(text=>navigator.clipboard.writeText(text),title);
  await headline.press("ControlOrMeta+A");
  await headline.press("ControlOrMeta+V");
  await dwell(250, 500);

  const editor = page
    .locator('[aria-label="Article editor content"], div.ProseMirror[contenteditable="true"]')
    .first();
  let publishBtn;
  try {
    await enterArticleBody(page,editor,body);
    if(normalizeArticleText(await headline.inputValue())!==normalizeArticleText(title))throw new Error("LinkedIn did not preserve the article title.");
    if (input.newsletter) await verifyNewsletter(page, input.newsletter);
    publishBtn=await openArticleConfirmation(page);
  }catch(error){
    await capturePage(page,"article","Article draft or confirmation failed");
    throw new PublishError(error instanceof Error ? error.message : "LinkedIn could not prepare the article confirmation.");
  }

  if (input.caption && input.caption.trim()) {
    const captionBox = page
      .locator('[role="dialog"] [contenteditable="true"], [role="dialog"] textarea, .artdeco-modal [contenteditable="true"], .artdeco-modal textarea, [placeholder*="Tell your network"]')
      .first();
    if (await captionBox.isVisible().catch(() => false)) {
      await captionBox.click();
      await page.evaluate(text=>navigator.clipboard.writeText(text),input.caption.trim());
      await captionBox.press("ControlOrMeta+V");
      if(normalizeArticleText(await captionBox.innerText())!==normalizeArticleText(input.caption)) {
        throw new PublishError("LinkedIn did not preserve the article caption. Nothing was published.");
      }
      await dwell(300, 600);
    }
  }

  try { publishBtn=await articlePublishButton(page); }
  catch(error){
    await capturePage(page,"article","Article final control after caption");
    throw new PublishError(error instanceof Error?error.message:"LinkedIn's article confirmation changed before publishing.");
  }
  if(input.rehearse) {
    await page.keyboard.press("Escape");
    return {url:null,verified:false,scheduled:false,rehearsed:true};
  }
  if (input.newsletter) await verifyNewsletter(page, input.newsletter);
  try {
    await publishBtn.click();
  } catch (error) {
    if (input.newsletter) throw new PublishError("Newsletter submission uncertain. Check LinkedIn before retrying.", { permanent:true });
    throw error;
  }
  await Promise.race([
    page.waitForURL(/linkedin\.com\/pulse\//i, { timeout: 12_000 }).catch(() => {}),
    publishBtn.waitFor({ state: "hidden", timeout: 12_000 }).catch(() => {}),
  ]);
  await sleep(1000);

  const currentUrl = page.url();
  if (/linkedin\.com\/pulse\//i.test(currentUrl)) {
    log("article published directly", { url: currentUrl });
    return { url: currentUrl, verified: true, scheduled: false };
  }

  if (lookupBase) {
    const probe = input.newsletter ? title : (input.caption || title).trim();
    const url = await findPublishedUrl(page, lookupBase, probe).catch(() => null);
    if (url) return { url, verified: true, scheduled: false };
  }

  if(input.newsletter && lookupBase){
    const found=await findNewsletterIssue(page,lookupBase,title,body,input.newsletter.name).catch(()=>null);
    if(found)return {url:found,verified:true,scheduled:false};
  }
  if (input.newsletter) throw new PublishError("Newsletter submitted but not verified. Check LinkedIn before retrying.", { permanent:true });
  return { url: null, verified: false, scheduled: false };
}
