import { test } from "node:test";
import assert from "node:assert/strict";
import { accountFields } from "./account-management";

test("new managed accounts normalise emails and default to User", () => {
  const value = accountFields({ email: " Person@Example.com ", name: " Person ", password: "Valid-password-123" }, true);
  assert.equal(value.email, "person@example.com");
  assert.equal(value.name, "Person");
  assert.equal(value.role, "user");
});
test("legacy flags, malformed roles and weak credentials are rejected", () => {
  const base = { email: "person@example.com", password: "Valid-password-123" };
  for (const patch of [{ isAdmin: true }, { role: "owner" }, { role: {} },
    { email: 123 }, { name: {} }, { email: "not-an-email" },
    { password: "password" }, { password: "short1" }, { password: "A1".repeat(65) }]) {
    assert.throws(() => accountFields({ ...base, ...patch }, true));
  }
});
test("edits do not reset missing fields or change the password when left blank", () => {
  assert.deepEqual(accountFields({ name: "Updated", password: "" }, false), { name: "Updated" });
  assert.deepEqual(accountFields({ role: "admin" }, false), { role: "admin" });
});
