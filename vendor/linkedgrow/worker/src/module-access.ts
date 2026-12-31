import {db} from "./db.ts";
import type {ModuleId} from "../../shared/module-policy.ts";
/** Re-read before claiming work. Disabled queues wait without spending attempts. */
export async function moduleWorkAllowed(workspaceId:string,modules:ModuleId[]):Promise<boolean>{
 const r=await db().execute({sql:"SELECT role,deletion_pending FROM users WHERE id=?",args:[workspaceId]});
 const user=r.rows[0];if(!user||user.deletion_pending)return false;if(user.role==="super_admin")return true;
 const rows=await db().execute({sql:"SELECT module_key FROM application_module_access WHERE role=? AND enabled=0",args:[String(user.role)]});
 return !rows.rows.some(r=>modules.includes(String(r.module_key) as ModuleId));
}
export async function accountWorkAllowed(accountId:string,modules:ModuleId[]):Promise<boolean>{
 const r=await db().execute({sql:"SELECT workspace_id FROM linkedin_accounts WHERE id=?",args:[accountId]});
 return !!r.rows[0]&&await moduleWorkAllowed(String(r.rows[0].workspace_id),modules);
}
