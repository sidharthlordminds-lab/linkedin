import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@libsql/client";
import { setDbForTests } from "../db.ts";
import { EDITION } from "../edition.ts";
import { accountConnection } from "./allocation.ts";

test("production only permits a direct connection when the self-hosted account chose it", async () => {
  const previous = process.env.WORKER_ENV;
  process.env.WORKER_ENV = "production";
  const database = createClient({ url: ":memory:" });
  setDbForTests(database);
  try {
    await database.batch([
      "CREATE TABLE linkedin_accounts (id TEXT PRIMARY KEY, connection_mode TEXT NOT NULL)",
      "CREATE TABLE proxy_allocations (linkedin_account_id TEXT, status TEXT, host TEXT, port INTEGER, username_encrypted TEXT, password_encrypted TEXT, last_exit_ip TEXT)",
      "INSERT INTO linkedin_accounts VALUES ('local', 'direct'), ('waiting', 'dedicated')",
    ], "write");
    assert.deepEqual(await accountConnection("local"), EDITION === "self-hosted" ? { proxy: null } : null);
    assert.equal(await accountConnection("waiting"), null);
    assert.equal(await accountConnection("unknown"), null);
  } finally {
    setDbForTests(null);
    database.close();
    if (previous === undefined) delete process.env.WORKER_ENV;
    else process.env.WORKER_ENV = previous;
  }
});
