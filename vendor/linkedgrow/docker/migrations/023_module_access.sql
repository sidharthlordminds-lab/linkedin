-- No rows means enabled, preserving all existing role permissions.
CREATE TABLE application_module_access (
 role TEXT NOT NULL CHECK(role IN ('admin','user')),
 module_key TEXT NOT NULL,
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY(role,module_key)
);
CREATE TABLE application_module_audit (
 id TEXT PRIMARY KEY,
 actor_id TEXT NOT NULL,
 changes TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
-- Preserve the existing default: regular Users do not see the shared CRM
-- until a Super Admin explicitly grants that module to their role.
INSERT INTO application_module_access(role,module_key,enabled,updated_by,updated_at)
VALUES('user','crm',0,'migration',unixepoch()*1000);
