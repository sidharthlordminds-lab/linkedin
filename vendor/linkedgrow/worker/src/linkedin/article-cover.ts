import type {Page} from "patchright";
import {PublishError} from "./publish.ts";

export async function attachArticleCover(page:Page,filePath:string):Promise<void> {
  try {
    const upload=page.getByRole("button",{name:"Upload from computer",exact:true}).first();
    const [chooser]=await Promise.all([
      page.waitForEvent("filechooser",{timeout:10000}), upload.click({timeout:10000}),
    ]);
    await chooser.setFiles(filePath);
    const modal=page.locator('[role="dialog"],dialog[open],.artdeco-modal')
      .filter({has:page.locator(".media-editor-content-preview__image")}).first();
    await modal.waitFor({state:"visible",timeout:20000});
    for(let step=0;step<3;step++){
      const confirm=modal.getByRole("button",{name:/^\s*(?:Next|Apply|Done|Save|Add)\s*$/i}).last();
      await confirm.waitFor({state:"visible",timeout:10000});
      await confirm.click({timeout:15000});
      await page.waitForTimeout(1200);
      if(!await modal.isVisible()) break;
    }
    await modal.waitFor({state:"hidden",timeout:10000});
    await page.locator("textarea.article-editor-headline__textarea").click({trial:true,timeout:5000});
  } catch (error) {
    throw new PublishError("LinkedIn could not finish the cover image preview. Nothing was published. " + (error instanceof Error ? error.message : ""));
  }
}

