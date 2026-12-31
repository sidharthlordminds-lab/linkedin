import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MODULES,
  allModules,
  requiredModules,
  missingModule,
} from "./module-policy.ts";
test("module IDs are unique and existing access defaults enabled", () => {
  assert.equal(new Set(MODULES.map((m) => m.id)).size, MODULES.length);
  assert.ok(Object.values(allModules()).every(Boolean));
});
test("parent LinkedIn disable closes pages and API endpoints", () => {
  const a = allModules();
  a.linkedin = false;
  for (const p of [
    "/dashboard/workspace",
    "/dashboard/studio",
    "/api/posts",
    "/api/linkedin/pages",
    "/api/agents/a/leads",
    "/api/v1/posts",
    "/api/mcp",
  ])
    assert.equal(missingModule(a, p), "linkedin", p);
});
test("personal settings, authentication and module management remain accessible", () => {
  const a = allModules();
  a.linkedin = false;
  for (const p of [
    "/api/auth/session",
    "/api/user/modules",
    "/dashboard/settings",
    "/dashboard/admin/modules",
    "/api/admin/modules",
    "/dashboard/module-unavailable",
  ])
    assert.equal(missingModule(a, p), undefined, p);
});
test("specific module restrictions do not close unrelated manual tools", () => {
  const a = allModules();
  a.ai = false;
  a.carousel = false;
  a.analytics = false;
  assert.equal(missingModule(a, "/api/ai/generate-image"), "ai");
  assert.equal(missingModule(a, "/dashboard/repurpose"), "ai");
  assert.equal(missingModule(a, "/api/carousels/slide"), "carousel");
  assert.equal(missingModule(a, "/api/linkedin/sync"), "analytics");
  assert.equal(missingModule(a, "/dashboard/studio"), undefined);
  assert.equal(missingModule(a, "/api/posts"), undefined);
});
test("role management is separately controlled and route matching respects boundaries", () => {
  assert.deepEqual(requiredModules("/api/admin/users/123"), [
    "user_management",
  ]);
  assert.deepEqual(requiredModules("/api/teamwork"), []);
  assert.ok(requiredModules("/api/team/invite").includes("team"));
});

test("dashboard previews and saved content templates respect module restrictions",()=>{const a=allModules();a.linkedin=false;assert.equal(missingModule(a,"/api/dashboard/overview"),"linkedin");a.linkedin=true;a.leads=false;assert.equal(missingModule(a,"/api/dashboard/overview"),"leads");a.content=false;assert.equal(missingModule(a,"/api/user/templates"),"content")});
