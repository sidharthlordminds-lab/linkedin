-- Preserve the first existing administrator as Super Admin; all other legacy
-- administrators become Admin. Public registrations always receive User.
ALTER TABLE users ADD COLUMN deletion_pending INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('super_admin', 'admin', 'user'));
UPDATE users SET role = 'admin' WHERE is_admin = 1;
UPDATE users SET role = 'super_admin' WHERE id = (SELECT id FROM users WHERE role = 'admin' ORDER BY COALESCE(created_at, 0), id LIMIT 1);
-- Compatibility for existing system-setting guards: is_admin now means Super
-- Admin only. Admin user-management access is checked with the explicit role.
UPDATE users SET is_admin = CASE WHEN role = 'super_admin' THEN 1 ELSE 0 END;
