import { test } from "node:test";
import assert from "node:assert/strict";
import { canAssignRole, canManageAccount, canManageUsers, roleOf } from "./roles";

test("only the three explicit application roles grant management", () => {
  assert.equal(roleOf({ role: "super_admin" }), "super_admin");
  assert.equal(canManageUsers({ role: "admin" }), true);
  assert.equal(canManageUsers({ role: "user" }), false);
  assert.equal(canManageUsers({ role: "owner" }), false);
  assert.equal(canManageUsers({ role: true }), false);
});
test("Admins manage only regular Users and cannot create peers or elevate themselves", () => {
  const admin = { id: "a", role: "admin" };
  assert.equal(canManageAccount(admin, { id: "u", role: "user" }), true);
  for (const target of [{ id: "a", role: "admin" }, { id: "b", role: "admin" }, { id: "s", role: "super_admin" }]) {
    assert.equal(canManageAccount(admin, target), false);
  }
  assert.equal(canAssignRole(admin, "user"), true);
  assert.equal(canAssignRole(admin, "admin"), false);
  assert.equal(canAssignRole(admin, "super_admin"), false);
});
test("Super Admins manage other accounts but cannot mutate their own role through user management", () => {
  const superAdmin = { id: "s", role: "super_admin" };
  for (const role of ["super_admin", "admin", "user"]) {
    assert.equal(canAssignRole(superAdmin, role), true);
    assert.equal(canManageAccount(superAdmin, { id: "another", role }), true);
  }
  assert.equal(canManageAccount(superAdmin, superAdmin), false);
  assert.equal(canAssignRole(superAdmin, "owner"), false);
  assert.equal(canAssignRole({ role: "user" }, "user"), false);
});
