import { test } from "node:test";
import assert from "node:assert/strict";
import { allModules } from "./module-policy.ts";
import {
  normalizePermissions,
  resolvePermissions,
  accessFromPermissions,
  deniedPermission,
  permissionAction,
  mcpPermissionAction,
} from "./admin-permissions.ts";
import { isViewControl } from "./permission-controls.ts";
test("Edit implies View; missing individual permissions normalize to denied", () => {
  const p = normalizePermissions({ content: { visible: false, edit: true } });
  assert.deepEqual(p.content, { visible: true, edit: true });
  assert.deepEqual(p.ai, { visible: false, edit: false });
});
test("Existing Admins inherit role switches and individual overrides never elevate a role-wide denial", () => {
  const role = allModules();
  role.ai = false;
  const p = resolvePermissions(role, {
    ai: { visible: true, edit: true },
    content: { visible: true, edit: false },
  });
  assert.deepEqual(p.ai, { visible: false, edit: false });
  assert.deepEqual(p.content, { visible: true, edit: false });
  assert.equal(p.analytics.edit, true);
});
test("LinkedIn and CRM parents cap child Edit and View permissions", () => {
  const p = resolvePermissions(allModules(), {
    linkedin: { visible: true, edit: false },
    crm: { visible: false, edit: false },
  });
  assert.equal(p.content.visible, true);
  assert.equal(p.content.edit, false);
  assert.equal(p.team.edit, false);
  assert.equal(p.discovery.visible, false);
  assert.equal(p.outbound.edit, false);
  assert.equal(p.user_management.edit, true);
});
test("Read-only can GET a module but cannot POST, PUT, PATCH or DELETE it", () => {
  const p = resolvePermissions(allModules(), {
    content: { visible: true, edit: false },
  });
  assert.equal(deniedPermission(p, "/api/posts", "GET"), undefined);
  for (const method of ["POST", "PUT", "PATCH", "DELETE"])
    assert.equal(deniedPermission(p, "/api/posts/123", method), "content");
  assert.equal(deniedPermission(p, "/dashboard/studio"), undefined);
});
test("Hidden modules leave navigation while own security settings remain accessible", () => {
  const p = resolvePermissions(allModules(), {
    leads: { visible: false, edit: false },
  });
  assert.equal(accessFromPermissions(p).leads, false);
  assert.equal(deniedPermission(p, "/dashboard/agents"), "leads");
  assert.equal(deniedPermission(p, "/api/user/password", "PUT"), undefined);
  assert.equal(deniedPermission(p, "/api/auth/signout", "POST"), undefined);
});
test("MCP reads remain visible actions and generators/workflows require Edit", () => {
  assert.equal(permissionAction("HEAD"), "visible");
  for (const name of ["list_posts", "get_lead", "agent_analytics"])
    assert.equal(mcpPermissionAction(name), "visible");
  for (const name of [
    "draft_post",
    "generate_image",
    "schedule_post",
    "save_post",
    "find_leads",
  ])
    assert.equal(mcpPermissionAction(name), "edit");
});
test("Read-only controls keep search, filters and inspection while mutation controls are disabled", () => {
  for (const name of [
    "Search",
    "Filter status",
    "View post",
    "Preview",
    "Close",
    "Next",
    "Week",
  ])
    assert.equal(isViewControl(name), true);
  for (const name of [
    "Save draft",
    "Publish to LinkedIn",
    "Generate image",
    "Approve contact",
    "Delete",
    "Sync Now",
    "Create User",
    "Start agent",
  ])
    assert.equal(isViewControl(name), false);
});
