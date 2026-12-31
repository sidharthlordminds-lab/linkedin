-- Existing Admins inherit role module switches until individually configured.
PRAGMA foreign_keys=ON;
CREATE TABLE admin_module_permissions (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 module_key TEXT NOT NULL,
 visible INTEGER NOT NULL CHECK(visible IN(0,1)),
 can_edit INTEGER NOT NULL CHECK(can_edit IN(0,1) AND (can_edit=0 OR visible=1)),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY(user_id,module_key)
);
CREATE TABLE admin_permission_revisions (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE admin_permission_audit (
 id TEXT PRIMARY KEY,
 actor_id TEXT NOT NULL,
 target_id TEXT NOT NULL,
 changes TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX admin_permission_audit_target_idx ON admin_permission_audit(target_id,created_at DESC);
