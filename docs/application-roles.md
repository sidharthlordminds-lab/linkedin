# Application roles

The application-wide hierarchy is **Super Admin → Admin → User**. These roles are separate from team Owner/Admin/Member roles.

| Capability | Super Admin | Admin | User |
| --- | --- | --- | --- |
| Use their own LinkedIn tools | Yes | Yes | Yes |
| Access the main business CRM | Yes | When enabled | When explicitly enabled |
| Create and manage regular User accounts | Yes | Yes | No |
| Create Admin accounts or change application roles | Yes | No | No |
| See and manage other administrators | Yes | No | No |
| Configure instance AI, email, storage and public sign-ups | Yes | No | No |

Open LinkedIn, then the account menu → Admin → Users, or `/dashboard/admin/users`. The page has **Create account** for Super Admins and **Create User** for Admins. The edit form uses an explicit role selector instead of the old Admin privileges checkbox. Created accounts can sign in with their email and initial password, regardless of whether public sign-ups are enabled. Share initial passwords privately; the UI does not retain them after closing the form. Users can change their own password in account settings.

Admins manage all regular Users on the instance, not just accounts they created. They cannot view or change Admin/Super Admin accounts through the management API. The Super Admin role can assign all three application roles, but cannot change their own account through this management screen. Use account settings for personal profile/password changes. A Super Admin must be demoted by another Super Admin before deletion, and the last Super Admin cannot be demoted. CRM connection/key settings are also restricted to Super Admins for shared-sign-in requests. Private bearer-based local automation keeps its existing policy. Requests recheck the actor's database role; UI hiding and cached JWT claims do not grant management rights.

## Migration and compatibility

`022_application_roles.sql` adds the role column and a deletion-in-progress flag. The earliest existing administrator by `created_at` (then ID to break ties) becomes the initial Super Admin. Other existing administrators become Admins. Existing nonadministrators remain Users. No passwords, connections, posts or CRM records are replaced. Fresh instance registration makes the first account a Super Admin; subsequent public sign-ups are Users. The old `is_admin` flag remains for compatibility with existing system-setting guards and is true only for Super Admin. Session payloads additionally expose the explicit `role`.

Management operations cannot elevate an Admin, edit peers, change their own role, or pass a legacy `isAdmin` payload. Password resets invalidate earlier sessions. Deletion is claimed before cleanup so promotion and sign-in cannot race account removal. Deleted accounts no longer produce a valid session.

## Deployment order

This release contains a database migration. Back up production first and deploy the VM backend before the matching Vercel frontend. The Docker backend entrypoint applies migration 022 before serving requests. Do not deploy the new frontend against an unmigrated database, and do not roll back to code that changes `is_admin` independently of the role column. If the original Super Admin mapping needs to be changed, sign in as that Super Admin and assign a second Super Admin before demoting the original account.

The role change does not automatically deploy the live VM or Vercel project. Local integration tests use fresh fixture accounts/databases, not production user accounts.


## Super Admin dashboard and modules

Super Admins land on `/dashboard/admin`. The overview reports real, instance-wide account roles, LinkedIn connection states, publishing totals/queues, lead-agent states, recent accounts and module changes. Refresh reloads these counts; they are stored-record counts, not live LinkedIn measurements.

`/dashboard/admin/modules` controls 13 modules independently for Admin and User roles. Existing modules stay enabled for Admins. Business CRM is off for Users by default, preserving their previous access until a Super Admin explicitly enables it. Super Admin access cannot be disabled. Enabling Business CRM for Users grants its workspace/API access while account management and system settings remain restricted. User management is available only to Admins and Super Admins. Turning off a parent LinkedIn/CRM module blocks child features even if their own switches are on. Save applies only changed cells together in a transaction with a history record. Discard restores the last saved matrix. Refresh is disabled while edits are unsaved.

Page and API requests read current policies from the database. Bearer API keys and MCP tool calls also enforce the relevant restrictions. Navigation refreshes with the session when the tab regains focus and every minute. The legacy CRM checks verified common-login session modules and updates its navigation on focus. Private local automation tokens preserve their existing policy.

LinkedIn workers recheck owner/author role policies before starting publishing, feed, insights, lead, Page/newsletter and connection jobs. Work already running can finish, and LinkedIn's own native scheduler cannot be cancelled by a CIT role setting. These switches preserve posts, contacts and existing connections. Shared legacy business automation has no per-user job owner; these role settings control access to its UI/API, rather than cancelling shared background campaigns.

Migration `023_module_access.sql` creates the policy and audit tables. Back up and migrate the VM backend before releasing the matching Vercel frontend. This change does not automatically deploy either live service.


Navigation uses the saved `/api/user/modules` policy for the current authenticated account, separately from the root/nested session-provider caches. Unknown or failed policy reads expose no module links. Both sidebars refresh on tab focus and every 30 seconds. Shared CRM destinations require Business CRM plus their own module, and the general CIT Set up destination is shown only to Super Admin. Personal account settings remain accessible. The LinkedIn dock link remains visible on integrated Next.js pages.
 Both the primary dock and LinkedIn sidebar are mounted inside the dashboard's server-resolved SessionProvider. The public root provider does not own authenticated navigation, preventing its unloaded session from disagreeing with the dashboard session.
