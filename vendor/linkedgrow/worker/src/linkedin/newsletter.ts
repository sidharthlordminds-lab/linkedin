import type { Page } from "patchright";
import { PublishError } from "./publish.ts";
import { normalizeArticleText as clean } from "./article-editor.ts";

export type Newsletter = { name: string; author: string };
export async function readNewsletters(page:Page,target:{author:string;organizationId?:string}):Promise<{name:string}[]> {
  await page.goto("https://www.linkedin.com/article/new/"+(target.organizationId?
    "?author="+encodeURIComponent("urn:li:fs_normalized_company:"+target.organizationId):""),
    {waitUntil:"domcontentloaded",timeout:45000});
  const picker=page.locator(toggle);
  await picker.waitFor({state:"visible",timeout:20000});
  await verifyAuthor(page,{name:"",author:target.author});
  await picker.locator("button.artdeco-dropdown__trigger").click();
  const section=picker.locator("fieldset").filter({has:page.locator("legend").filter({hasText:/^\s*Publish to\s*$/i})});
  await section.waitFor({state:"visible",timeout:10000});
  const names=await section.locator('[role="radiogroup"] [role="radio"]').evaluateAll(nodes=>nodes.map(node=>{
    const text=node.querySelector(".article-editor-entity-selector-item__description-double-line, .artdeco-entity-lockup__title")?.textContent;
    return (text||node.textContent||"").replace(/\s+/g," ").trim();
  }));
  if(names.some(name=>!name||name.length>150))throw Error("LinkedIn returned an unreadable newsletter name. Refresh to try again.");
  if(new Set(names).size!==names.length)throw Error("LinkedIn returned duplicate newsletter names. Rename them on LinkedIn to choose one safely.");
  return names.map(name=>({name}));
}
const toggle = ".article-editor-actor-toggle__dropdown";
const title = ".article-editor-actor-toggle__author-title";
const subtitle = ".article-editor-actor-toggle__author-subtitle";

function refuse(reason: string): never {
  throw new PublishError(reason + " Nothing was published.", { permanent: true });
}

async function verifyAuthor(page: Page, target: Newsletter) {
  const actual = await page.locator(toggle).locator(title).textContent({timeout:3000}).catch(()=>null);
  if (!target.author || clean(actual || "") !== clean(target.author)) {
    refuse("LinkedIn did not confirm the chosen newsletter author.");
  }
}

export async function verifyNewsletter(page: Page, target: Newsletter) {
  await verifyAuthor(page, target);
  const selected = await page.locator(toggle).locator(subtitle).textContent({timeout:3000}).catch(()=>null);
  if (!target.name || clean(selected || "") !== clean(target.name) || /^individual article$/i.test(clean(target.name))) {
    refuse("LinkedIn did not confirm the selected newsletter.");
  }
}

export async function selectNewsletter(page: Page, target: Newsletter) {
  await verifyAuthor(page, target);
  const name = clean(target.name);
  if (!name || /^(individual article|create (a )?newsletter|manage newsletters?)$/i.test(name)) {
    refuse("Enter the exact name of an existing newsletter.");
  }
  const picker = page.locator(toggle);
  await picker.locator("button.artdeco-dropdown__trigger").click({timeout:5000});
  const menu = page.locator(`${toggle} .artdeco-dropdown__content:visible, ${toggle} [role=menu]:visible, [role=dialog]:visible, dialog[open]:visible`);
  const option = menu.getByText(name, { exact:true }).filter({visible:true});
  await option.first().waitFor({state:"visible",timeout:5000}).catch(()=>{});
  if (await option.count() !== 1) {
    refuse("Could not identify a unique newsletter for this author. Check its exact name in LinkedIn.");
  }
  await option.click({timeout:5000});
  const apply = menu.getByRole("button",{name:/^(Save|Done|Apply|Select|Continue)$/i}).filter({visible:true});
  if (await apply.count() === 1) await apply.click({timeout:5000});
  await picker.locator(subtitle).getByText(name,{exact:true}).first()
    .waitFor({state:"visible",timeout:3000}).catch(()=>{});
  await verifyNewsletter(page, target);
}
