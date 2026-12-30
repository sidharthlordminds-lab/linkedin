import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@libsql/client";
import { db, setDbForTests } from "../db.ts";
import { markPostDeleted, loadPostsNeedingStats } from "./store.ts";

test("confirmed deletions leave the sync queue and retain their publication and analytics history", async () => {
  setDbForTests(createClient({ url: ":memory:" }));
  try {
    await db().batch([
      "CREATE TABLE posts (id TEXT PRIMARY KEY, user_id TEXT, status TEXT, linkedin_post_url TEXT, linkedin_post_id TEXT, linkedin_account_id TEXT, published_at INTEGER, updated_at INTEGER, error_message TEXT)",
      "CREATE TABLE post_analytics (id TEXT PRIMARY KEY, post_id TEXT, date INTEGER, impressions INTEGER)",
      "CREATE TABLE linkedin_accounts (id TEXT PRIMARY KEY, workspace_id TEXT, status TEXT)",
      "CREATE TABLE team_members (user_id TEXT, team_id TEXT)",
      "CREATE TABLE teams (id TEXT, owner_id TEXT)",
      "INSERT INTO linkedin_accounts VALUES ('account','owner','active')",
    ]);
    const now = Math.floor(Date.now()/1000);
    for (const id of ["deleted-post", "live-post"]) {
      await db().execute({ sql: "INSERT INTO posts VALUES (?, 'owner', 'published', 'https://www.linkedin.com/feed/update/urn:li:activity:1234567890123/', NULL, 'account', ?, ?, NULL)", args:[id,now-3600,now-3600] });
    }
    await db().execute({sql:"INSERT INTO post_analytics VALUES ('history', 'deleted-post', ?, 42)", args:[now-86400]});
    assert.equal((await loadPostsNeedingStats()).length, 2);
    await markPostDeleted("deleted-post");
    assert.deepEqual((await loadPostsNeedingStats()).map(p => p.postId), ["live-post"]);
    const post = (await db().execute("SELECT * FROM posts WHERE id='deleted-post'")).rows[0]!;
    assert.equal(post.status,"deleted");
    assert.equal(post.published_at,now-3600);
    assert.match(String(post.error_message), /Analytics syncing has stopped/);
    assert.equal((await db().execute("SELECT impressions FROM post_analytics WHERE post_id='deleted-post'")).rows[0]!.impressions,42);
    await db().execute("UPDATE posts SET status='draft' WHERE id='live-post'");
    await markPostDeleted("live-post");
    assert.equal((await db().execute("SELECT status FROM posts WHERE id='live-post'")).rows[0]!.status,"draft");
  } finally { db().close(); setDbForTests(null); }
});
