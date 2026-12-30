import { test } from "node:test";
import assert from "node:assert/strict";
import { assertFrontendEnvironment, backendRewrites, deploymentRole } from "./deployment";

const env = { CIT_DEPLOYMENT_ROLE: "frontend", APP_URL: "https://cit.example.com",
  CIT_BACKEND_ORIGIN: "https://backend.example.com", TURSO_DATABASE_URL: "https://backend.example.com",
  AUTH_SECRET: "a".repeat(64), TURSO_AUTH_TOKEN: "b".repeat(64) };

test("local and backend modes do not rewrite the existing application", () => {
  assert.deepEqual(backendRewrites({}), []);
  assert.deepEqual(backendRewrites({ CIT_DEPLOYMENT_ROLE: "backend" }), []);
  assert.equal(deploymentRole({}), "local");
});
test("frontend routes APIs, media and legacy shell to the VM without putting credentials in destinations", () => {
  assert.doesNotThrow(() => assertFrontendEnvironment(env));
  const rules = backendRewrites(env);
  assert.equal(rules.length, 4);
  assert.ok(rules.some(rule => rule.source === "/api/:path*"));
  assert.ok(!JSON.stringify(rules).includes(env.TURSO_AUTH_TOKEN));
  assert.ok(!rules.some(rule => rule.source.startsWith("/dashboard")));
});
test("invalid, recursive and incomplete split deployments fail closed", () => {
  for (const patch of [{ CIT_BACKEND_ORIGIN: "http://backend.example.com" },
    { CIT_BACKEND_ORIGIN: env.APP_URL }, { CIT_BACKEND_ORIGIN: "https://u:p@backend.example.com" },
    { AUTH_SECRET: "" }, { TURSO_AUTH_TOKEN: "" }, { TURSO_DATABASE_URL: "file:local.db" }]) {
    assert.throws(() => assertFrontendEnvironment({ ...env, ...patch }));
  }
});
