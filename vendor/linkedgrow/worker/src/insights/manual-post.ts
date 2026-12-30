import type { Page } from "patchright";
import { dwell } from "../browser/human.ts";
import { assertPostNotDeleted } from "../linkedin/post-deletion.ts";
import { analyticsUrlFor, activityForShare, type PostStats } from "../linkedin/insights.ts";
import { readSocialCounts, readSummaryNumbers } from "../linkedin/summary-dom.ts";

/** Manual checks visit the permalink first and use at most one analytics page afterwards. */
export async function refreshPostFirst(page: Page, url: string, step: (value: string) => Promise<void>): Promise<PostStats | null> {
  await step("Checking whether the post was deleted on LinkedIn");
  const loaded = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20_000 }).then(() => true).catch(() => false);
  if (!loaded || !(await page.waitForSelector("main", { timeout: 12_000 }).catch(() => null))) return null;
  await dwell(1500, 2500);
  await assertPostNotDeleted(page, url);
  await step("Reading post reactions and comments");
  const counts = await readSocialCounts(page);
  let activityUrl: string | undefined;
  let analytics = analyticsUrlFor(url);
  const share = /urn:li:(?:share|ugcPost):(\d{10,})/.exec(decodeURIComponent(url));
  if (!analytics && share) {
    const candidates = await page.evaluate(() => Array.from(new Set(document.documentElement.outerHTML.match(/urn:li:activity:\d{10,}/g) ?? []))).catch(() => [] as string[]);
    const activity = activityForShare(share[1] ?? "", candidates);
    if (activity) {
      activityUrl = `https://www.linkedin.com/feed/update/${activity}/`;
      analytics = analyticsUrlFor(activityUrl);
    }
  }
  let impressions: number | null = null;
  if (analytics) {
    await step("Reading post impressions");
    const opened = await page.goto(analytics, { waitUntil: "domcontentloaded", timeout: 20_000 }).then(() => true).catch(() => false);
    if (opened && await page.waitForSelector("main", { timeout: 12_000 }).catch(() => null)) {
      await dwell(1500, 2500);
      impressions = (await readSummaryNumbers(page)).impressions;
    }
  }
  if (impressions === null && !counts) return null;
  return { impressions, reactions: counts?.reactions ?? null, comments: counts?.comments ?? null,
    reposts: counts?.reposts ?? null, ...(activityUrl ? { activityUrl } : {}) };
}
