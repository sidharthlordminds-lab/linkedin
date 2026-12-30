import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "patchright";
import { confirmsDeletion, assertPostNotDeleted, PostDeletedError } from "./post-deletion.ts";

const url = "https://www.linkedin.com/feed/update/urn:li:activity:1234567890123/";
function page(text: string, current = url, signedIn = true): Page {
  return {
    url: () => current,
    context: () => ({ cookies: async () => signedIn ? [{ name: "li_at", value: "session" }] : [] }),
    evaluate: async () => text,
  } as unknown as Page;
}

test("explicit deletion notices establish deletion, ordinary errors and quoted text do not", () => {
  for (const notice of ["This post has been deleted.", "This post was removed.", "This post was deleted or removed",
    "This post was deleted by the author.", "You deleted this post", "Ce post a été supprimé."]) {
    assert.equal(confirmsDeletion(notice), true, notice);
  }
  for (const notice of ["This post cannot be displayed", "This content is unavailable",
    "Sign in to LinkedIn", "Something went wrong", "404 Not found", "Access denied",
    "I saw that this post has been deleted.", "12 comments", ""]) {
    assert.equal(confirmsDeletion(notice), false, notice);
  }
});

test("deletion requires the requested permalink and an authenticated session", async () => {
  await assert.rejects(assertPostNotDeleted(page("This post has been deleted."), url), PostDeletedError);
  await assertPostNotDeleted(page("This post has been deleted.", "https://www.linkedin.com/login"), url);
  await assertPostNotDeleted(page("This post has been deleted.", url, false), url);
  await assertPostNotDeleted(page("This post cannot be displayed"), url);
  await assertPostNotDeleted(page("This post has been deleted.", url.replace("1234567890123", "9999999999999")), url);
});
