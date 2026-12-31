import {moduleWorkAllowed} from "../module-access.ts";
import { refreshPostFirst } from "./manual-post.ts";
import type { InsightsSyncKind } from "../../../shared/insights-sync.ts";
import { expireInsightsSync } from "../../../shared/insights-sync.ts";
import { PostDeletedError } from "../linkedin/post-deletion.ts";
import { log, logError } from "../logger.ts";
import { requestReSignIn } from "../db.ts";
import { closeSession, isSignedIn, openSession } from "../browser/driver.ts";
import type { Session } from "../browser/driver.ts";
import { accountConnection } from "../proxy/allocation.ts";
import { NoSlotError, takeSlot } from "../safety/slots.ts";
import { withWatchdog } from "../safety/watchdog.ts";
import { currentVisit } from "../safety/rhythm.ts";
import { currentRun } from "../safety/run-context.ts";
import { withAddress, groupKey } from "../safety/ip-lock.ts";
import { dwell, randInt, sleep } from "../browser/human.ts";
import { readFollowerCount, readPostStats } from "../linkedin/insights.ts";
import { readCreatorContent, readCreatorAudience, readOverview } from "../linkedin/creator.ts";
import { ensureProfileCaptured, storeAvatar } from "../linkedin/profile.ts";
import { db } from "../db.ts";
import { timezoneForCountry } from "../browser/fingerprint.ts";
import {
  forgetLeadFace,
  loadLeadFaces,
  loadPostsNeedingStats,
  needsFollowerReading,
  saveLeadFace,
  saveFollowerCount,
  saveAccountInsights,
  accountInsightsReadToday,
  saveStats,
  markPostDeleted,
  savePostUrl,
  recordUnreadable,
  type StalePost,
} from "./store.ts";

/**
 * Keeping the analytics page true.
 *
 * The third loop, and the slowest, because nothing here is urgent. It opens
 * each account's session at most every half hour, only when a post's numbers
 * have actually gone stale, reads them, and closes. An account with no recent
 * posts never opens a browser at all.
 *
 * It is all reading, and reading your own posts is the most ordinary thing
 * anybody does on LinkedIn. It still takes the account's slot, still goes out
 * through the account's own address, and still moves at a human pace, because
 * the rule is about the session rather than about the risk of one action.
 */

/** How many posts one session looks at. Beyond this it stops looking like browsing. */
const MAX_POSTS_PER_SESSION = 8;

/** How many lead pictures one session copies. It is a background chore, not the job. */
const MAX_FACES_PER_SESSION = 30;

/** Between two posts, the pause of somebody clicking through their own history. */
const BETWEEN_POSTS_MS = { min: 6_000, max: 20_000 };

interface Account {
  id: string;
  workspaceId: string;
  country: string;
  timezone: string;
  profileUrl: string | null;
}

async function accountsFor(posts: StalePost[]): Promise<Map<string, Account>> {
  const wanted = new Set(posts.map((p) => p.linkedinAccountId).filter(Boolean) as string[]);
  const workspaces = new Set(posts.filter((p) => !p.linkedinAccountId).map((p) => p.workspaceId));
  const found = new Map<string, Account>();

  const rows = await db().execute({
    sql: `SELECT la.id, la.workspace_id, la.country, la.profile_url, a.timezone AS timezone
            FROM linkedin_accounts la
            LEFT JOIN agents a ON a.linkedin_account_id = la.id
           WHERE la.status = 'active'`,
  });

  const byWorkspace = new Map<string, Account>();
  for (const row of rows.rows) {
    const account: Account = {
      id: String(row.id),
      workspaceId: String(row.workspace_id),
      country: String(row.country),
      timezone: row.timezone ? String(row.timezone) : timezoneForCountry(String(row.country)),
      profileUrl: row.profile_url ? String(row.profile_url) : null,
    };
    if (wanted.has(account.id)) found.set(account.id, account);
    // The oldest connected account of a workspace, for posts that predate the
    // column recording which one published them.
    if (workspaces.has(String(row.workspace_id)) && !byWorkspace.has(String(row.workspace_id))) {
      byWorkspace.set(String(row.workspace_id), account);
      found.set(`workspace:${String(row.workspace_id)}`, account);
    }
  }
  return found;
}

/**
 * Every active account whose own overview has not been read today.
 *
 * The overview used to ride along with the posts, and that is exactly why one customer never got
 * one: his single post had just been read, so it was no longer stale, so his account fell out of
 * the pass entirely and the overview it was attached to never ran. An account is a thing in its own
 * right and its numbers do not depend on whether it happens to have published lately.
 */
async function accountsNeedingOverview(): Promise<Account[]> {
  const rows = await db().execute({
    sql: `SELECT la.id, la.workspace_id, la.country, la.profile_url, a.timezone AS timezone
            FROM linkedin_accounts la
            LEFT JOIN agents a ON a.linkedin_account_id = la.id
           WHERE la.status = 'active'
             AND NOT EXISTS (
               SELECT 1 FROM account_insights ai
                WHERE ai.linkedin_account_id = la.id AND ai.day = ?
             )`,
    args: [Math.floor(Date.now() / 1000 / 86400)],
  });
  return rows.rows.map((row) => ({
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    country: String(row.country),
    timezone: row.timezone ? String(row.timezone) : timezoneForCountry(String(row.country)),
    profileUrl: row.profile_url ? String(row.profile_url) : null,
  }));
}

export function manualSyncScope(kind: InsightsSyncKind) {
  return { posts: kind === "posts", account: kind === "account" };
}

async function setSyncStep(id: string | undefined, step: string): Promise<void> {
  if (!id) return;
  await db().execute({sql:"UPDATE linkedin_sync_requests SET step=?,updated_at=? WHERE id=? AND status='running'",args:[step,Math.floor(Date.now()/1000),id]});
}

async function readAccount(account: Account, posts: StalePost[], manualJob?: string, firstBatch = true, kind: InsightsSyncKind = "posts"): Promise<void> {
  const scope = manualJob ? manualSyncScope(kind) : { posts: true, account: true };
  await setSyncStep(manualJob,"Opening the LinkedIn session");
  const connection = await accountConnection(account.id);
  if (!connection) {
    if (manualJob) throw new Error("This LinkedIn account has no working connection. Check LinkedIn accounts.");
    log("insights deferred: no address allocated yet", { accountId: account.id });
    return;
  }

  const session = await openSession(
    { linkedinAccountId: account.id, country: account.country, timezone: account.timezone },
    connection.proxy
  );

  const run = currentRun();
  let closed = false;
  const closeOnce = async () => {
    if (closed) return;
    closed = true;
    await closeSession(session);
  };
  if (run) run.closeBrowser = closeOnce;

  try {
    if (!(await isSignedIn(session.context))) {
      // This used to return silently, on the belief that "publishing already
      // tells the customer". Publishing only ever wrote a line onto a post, so
      // an account with nothing queued was told nothing at all and its numbers
      // simply stopped moving. Ask for the session back here too: this loop
      // often meets the dead session first, hours before the next post is due.
      await requestReSignIn(
        account.id,
        "The session ended, so we are signing back in on this account's own address."
      );
      if (manualJob) throw new Error("LinkedIn needs you to sign in again. Open LinkedIn accounts.");
      return;
    }

    await setSyncStep(manualJob,"Checking the LinkedIn session");
    if (scope.account) await ensureProfileCaptured(session.page, account.id);

    const key = groupKey(account.id);

    // Once a day, the follower count off the profile. It is the Followers card
    // and the growth chart, both of which were reading zero, and it costs one
    // page load on a session that is already open.
    if (scope.account && account.profileUrl && ((!manualJob && await needsFollowerReading(account.id)) || (manualJob && firstBatch))) {
      try {
        await setSyncStep(manualJob,"Waiting before refreshing follower count");
        const count = await withAddress(key, async () => {
          await setSyncStep(manualJob,"Refreshing follower count");
          return readFollowerCount(session.page, account.profileUrl as string);
        });
        if (count !== null) await saveFollowerCount(account.workspaceId, account.id, count);
      } catch (error) {
        logError("reading the follower count failed", error, { accountId: account.id });
      }
    }

    /**
     * Once a day, the three pages LinkedIn gives an author about their own account.
     *
     * They carry what no post page does: profile viewers, search appearances, and who the
     * followers actually are. Three loads a day against the hundreds this pass used to spend
     * opening every post twice every three hours, and against the exact counter that had a test
     * account restricted in August.
     *
     * A failure on one page never costs the other two: each is read on its own and whatever came
     * back is written. A day half read beats yesterday's numbers presented as today's.
     */
    if (scope.account && ((manualJob && firstBatch) || (!manualJob && !(await accountInsightsReadToday(account.id))))) {
      try {
        const readStep = async <T>(label: string, work: () => Promise<T>) => {
          await setSyncStep(manualJob,`Waiting before ${label.toLowerCase()}`);
          return withAddress(key,async()=>{await setSyncStep(manualJob,label);return work();});
        };
        const content = await readStep("Refreshing account impressions", () => readCreatorContent(session.page));
        const audience = await readStep("Refreshing audience analytics", () => readCreatorAudience(session.page));
        const overview = await readStep("Refreshing profile overview", () => readOverview(session.page));

        if (content || audience || overview) {
          await saveAccountInsights(account.id, {
            impressions7d: content?.impressions ?? null,
            membersReached: content?.membersReached ?? null,
            inNetworkPercent: content?.inNetworkPercent ?? null,
            /**
             * No source any more, and that is deliberate rather than forgotten.
             *
             * The engagement breakdown and the account overview carry no component key, so reading
             * them would mean matching words again. They stay null until LinkedIn names them.
             */
            reactions: null,
            comments: null,
            reposts: null,
            saves: null,
            followers: audience?.followers ?? null,
            profileViewers: null,
            searchAppearances: null,
            demographics: audience?.demographics ?? content?.demographics ?? [],
            overviewTiles: overview ?? [],
          });
          log("account overview read", {
            accountId: account.id,
            impressions: content?.impressions ?? null,
            followers: audience?.followers ?? null,
            demographics: audience?.demographics.length ?? 0,
            tiles: overview?.length ?? 0,
          });
        }
      } catch (error) {
        logError("reading the account overview failed", error, { accountId: account.id });
      }
    }

    // The leads found since the last pass still wear a LinkedIn URL for a face.
    // Copying them costs one fetch each and no page load, so it rides along on
    // a session that is already open.
    if (!manualJob) await copyLeadFaces(session);

    for (let i = 0; i < posts.length; i++) {
      const post = posts[i];
      if (!post) continue;
      let outcome = "unreadable";
      try {
        const prefix = `Post ${i + 1} of ${posts.length}`;
        await setSyncStep(manualJob,`${prefix} Â· Waiting for the LinkedIn session`);
        const stats = await withAddress(key, () => manualJob
          ? refreshPostFirst(session.page, post.url, value=>setSyncStep(manualJob,`${prefix} Â· ${value}`))
          : readPostStats(session.page, post.url));
        if (!stats) {
          log("could not read this post's numbers", { postId: post.postId });
          if (post.neverRead) await recordUnreadable(post.postId);
          continue;
        }
        await saveStats(post.postId, stats);
        outcome = "refreshed";
        if (stats.activityUrl && stats.activityUrl !== post.url) {
          await savePostUrl(post.postId, stats.activityUrl);
        }
      } catch (error) {
        if (error instanceof PostDeletedError) {
          await markPostDeleted(post.postId);
          outcome = "deleted";
          log("post deleted on LinkedIn; analytics sync stopped", { postId: post.postId });
        } else {
          logError("reading a post's numbers failed", error, { postId: post.postId });
        }
      } finally {
        if (manualJob) {
          await db().execute({
            sql: `UPDATE linkedin_sync_requests SET cursor=?,checked=checked+1,
              refreshed=refreshed+?,deleted=deleted+?,unreadable=unreadable+?,updated_at=?
              WHERE id=? AND status='running'`,
            args:[post.postId,outcome==='refreshed'?1:0,outcome==='deleted'?1:0,outcome==='unreadable'?1:0,Math.floor(Date.now()/1000),manualJob],
          });
        }
      }
      if (i < posts.length - 1) {
        await sleep(randInt(BETWEEN_POSTS_MS.min, BETWEEN_POSTS_MS.max));
      }
    }
    await dwell(1500, 3000);
  } finally {
    await closeOnce();
  }
}

/**
 * Copies the faces the miner collected into our own bucket.
 *
 * Bounded per session, because it is a nice-to-have riding on a session that
 * exists for another reason, and a hundred image fetches in a row is not what
 * somebody reading their own analytics looks like.
 */
export async function copyLeadFaces(session: Session): Promise<void> {
  const faces = await loadLeadFaces(MAX_FACES_PER_SESSION);
  for (const face of faces) {
    try {
      const stored = await storeAvatar(session.page, face.remoteUrl, `linkedin/leads/${face.profileId}`);
      if (stored) await saveLeadFace(face.leadId, stored);
      else await forgetLeadFace(face.leadId);
    } catch (error) {
      logError("could not copy a lead's picture", error, { lead: face.leadId });
      await forgetLeadFace(face.leadId).catch(() => {});
    }
    await sleep(randInt(400, 1400));
  }
  if (faces.length) log("lead pictures copied", { count: faces.length });
}

export async function insightsPass(): Promise<void> {
  const stale = await loadPostsNeedingStats();
  // Faces are not post statistics and must not depend on them.
  //
  // This returned here whenever there was nothing to re-read, which for an
  // account that has never published is always. copyLeadFaces sits further
  // down this same function, so lead pictures were never copied into the
  // bucket on any account doing outreach and no posting: every lead kept a
  // LinkedIn URL that expires within days, and the dashboard showed grey
  // initials for ever. Found 2026-07-31 after Nicolas asked why 23 leads had
  // no avatar.
  const accounts = await accountsFor(stale);
  const byAccount = new Map<string, { account: Account; posts: StalePost[] }>();
  for (const post of stale) {
    const account =
      (post.linkedinAccountId ? accounts.get(post.linkedinAccountId) : undefined) ??
      accounts.get(`workspace:${post.workspaceId}`);
    if (!account) continue;
    const entry = byAccount.get(account.id);
    if (entry) entry.posts.push(post);
    else byAccount.set(account.id, { account, posts: [post] });
  }
  /**
   * An account with nothing to re-read still has an overview to fetch, so it joins the pass with an
   * empty list of posts rather than being left out of it.
   */
  for (const account of await accountsNeedingOverview()) {
    if (!byAccount.has(account.id)) byAccount.set(account.id, { account, posts: [] });
  }

  if (!byAccount.size) return;

  log("insights pass starting", { accounts: byAccount.size, posts: stale.length });

  await Promise.all(
    [...byAccount.values()].map(async ({ account, posts }) => {
      if(!await moduleWorkAllowed(account.workspaceId,["linkedin","analytics"]))return;
      /**
       * Only while the account is on LinkedIn anyway.
       *
       * This loop was left out of the rhythm fix and it showed: on 2026-08-08,
       * the first day the new pacing ran, this opened a session at 13:58, then
       * 14:58, then 16:59, then 17:59, none of them inside a planned visit. A
       * browser opening on the hour, every hour, is a smaller version of the
       * exact pattern that got a customer's account restricted, and no proxy
       * hides it either.
       *
       * Nothing here is urgent. How a post did three hours ago is the same
       * number it will be at the next visit, and the numbers move slowly by
       * their nature. So it waits, and it costs the customer nothing.
       */
      if (!currentVisit(account.id, account.timezone)) return;

      let lease;
      try {
        lease = takeSlot(account.id);
      } catch (error) {
        if (error instanceof NoSlotError) return;
        throw error;
      }
      try {
        await withWatchdog(() => readAccount(account, posts.slice(0, MAX_POSTS_PER_SESSION)));
      } catch (error) {
        logError("insights account failed", error, { accountId: account.id });
      } finally {
        lease.release();
      }
    })
  );
}


/** Explicit user requests bypass visit times and freshness, while retaining the account slot. */
export async function manualInsightsPass(read: typeof readAccount = readAccount): Promise<void> {
  await expireInsightsSync(db());
  const pending = (await db().execute(`SELECT s.*,la.country,la.profile_url,la.status AS account_status
    FROM linkedin_sync_requests s JOIN linkedin_accounts la ON la.id=s.linkedin_account_id
    WHERE s.status='queued' AND la.workspace_id=s.workspace_id ORDER BY s.requested_at LIMIT 8`)).rows;
  for (const job of pending) {
    if(!await moduleWorkAllowed(String(job.workspace_id),["linkedin","analytics"]))continue;
    const jobId=String(job.id);
    const accountId=String(job.linkedin_account_id);
    if (job.account_status !== 'active') {
      await db().execute({sql:"UPDATE linkedin_sync_requests SET status='failed',message='Reconnect your LinkedIn account to sync.',updated_at=? WHERE id=?",args:[Math.floor(Date.now()/1000),jobId]});
      continue;
    }
    let lease;
    try { lease=takeSlot(accountId); }
    catch(error) { if(error instanceof NoSlotError) continue; throw error; }
    try {
      const claimed=await db().execute({sql:"UPDATE linkedin_sync_requests SET status='running',updated_at=? WHERE id=? AND status='queued' RETURNING id",args:[Math.floor(Date.now()/1000),jobId]});
      if(!claimed.rows.length) continue;
      const cursor=String(job.cursor||'');
      const kind: InsightsSyncKind = job.kind === "account" ? "account" : "posts";
      const rows=kind === "account" ? [] : (await db().execute({
        sql:`SELECT p.id,p.published_at,COALESCE(p.linkedin_post_url,
          CASE WHEN p.linkedin_post_id LIKE 'urn:li:%' THEN 'https://www.linkedin.com/feed/update/' || p.linkedin_post_id || '/' END) AS url,
          NOT EXISTS (SELECT 1 FROM post_analytics a WHERE a.post_id=p.id) AS never_read
          FROM posts p WHERE p.status='published' AND p.linkedin_account_id=? AND p.id>?
          AND p.published_at<=? AND (p.linkedin_post_url IS NOT NULL OR p.linkedin_post_id LIKE 'urn:li:%')
          ORDER BY p.id LIMIT ?`,
        args:[accountId,cursor,Number(job.requested_at),MAX_POSTS_PER_SESSION+1],
      })).rows;
      const hasMore=rows.length>MAX_POSTS_PER_SESSION;
      const posts:StalePost[]=rows.slice(0,MAX_POSTS_PER_SESSION).map(row=>({
        postId:String(row.id),workspaceId:String(job.workspace_id),url:String(row.url),
        publishedAt:Number(row.published_at),linkedinAccountId:accountId,neverRead:Number(row.never_read)===1,
      }));
      if (kind === "account" || posts.length) await withWatchdog(()=>read({id:accountId,workspaceId:String(job.workspace_id),
        country:String(job.country),timezone:timezoneForCountry(String(job.country)),
        profileUrl:job.profile_url?String(job.profile_url):null},posts,jobId,!cursor,kind));
      let message='';
      if(!hasMore && kind === "posts") {
        const missing=(await db().execute({sql:`SELECT COUNT(*) AS n FROM posts WHERE status='published' AND linkedin_account_id=?
          AND linkedin_post_url IS NULL AND (linkedin_post_id IS NULL OR linkedin_post_id NOT LIKE 'urn:li:%')`,args:[accountId]})).rows[0];
        if(Number(missing?.n)) message=`${Number(missing?.n)} posts have no saved LinkedIn link and could not be checked.`;
      }
      await db().execute({sql:"UPDATE linkedin_sync_requests SET status=?,message=?,step=?,updated_at=? WHERE id=? AND status='running'",args:[hasMore?'queued':'completed',message,hasMore?'Waiting for the next batch':kind==='account'?'Account analytics sync finished':'Post analytics and deletion checks finished',Math.floor(Date.now()/1000),jobId]});
      log("manual LinkedIn sync batch finished",{accountId,checked:posts.length,hasMore});
    } catch(error) {
      logError("manual LinkedIn sync failed",error,{accountId});
      const message=error instanceof Error && /sign in again|no working connection/.test(error.message)?error.message:'Sync could not finish. Check the LinkedIn connection and try again.';
      await db().execute({sql:"UPDATE linkedin_sync_requests SET status='failed',message=?,updated_at=? WHERE id=?",args:[message,Math.floor(Date.now()/1000),jobId]});
    } finally {lease.release();}
  }
}
