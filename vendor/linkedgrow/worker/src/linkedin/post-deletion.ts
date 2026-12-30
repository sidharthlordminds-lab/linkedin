import type { Page } from "patchright";

export class PostDeletedError extends Error {
  constructor() {
    super("Deleted on LinkedIn. Analytics syncing has stopped. Previous numbers are retained.");
    this.name = "PostDeletedError";
  }
}

/** Generic unavailable, restricted and signed-out pages do not establish deletion. */
export function confirmsDeletion(text: string): boolean {
  return text.split(/\n/).some(line => /^(?:this (?:post|content) (?:has been|was|is) (?:deleted or removed|deleted|removed)(?: by (?:the author|its author|you))?|(?:the )?(?:author|you) (?:has |have )?(?:deleted|removed) this post|ce post a été supprimé|cette publication a été supprimée|esta publicación (?:se ha eliminado|ha sido eliminada))[.!]?$/i.test(line.trim()));
}

export async function assertPostNotDeleted(page: Page, postUrl: string): Promise<void> {
  const current = new URL(page.url());
  const requested = new URL(postUrl);
  if (current.hostname !== "www.linkedin.com" || current.pathname !== requested.pathname) return;
  const cookies = await page.context().cookies("https://www.linkedin.com");
  if (!cookies.some(cookie => cookie.name === "li_at" && cookie.value)) return;
  const notice = await page.evaluate(() => {
    const main = document.querySelector("main");
    if (!main || main.querySelector('article, [data-urn], [data-id^="urn:li:"]')) return "";
    // LinkedIn's current error page has no legacy global navigation markup.
    // Reject a rendered login form even if a stale session cookie still exists.
    if (document.querySelector('input[name="session_key"], form[action*="login"]')) return "";
    return (main as HTMLElement).innerText;
  }).catch(() => "");
  if (confirmsDeletion(notice)) throw new PostDeletedError();
}
