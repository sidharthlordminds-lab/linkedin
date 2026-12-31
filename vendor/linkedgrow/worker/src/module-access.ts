import {db} from "./db.ts";
import {MODULES,type ModuleId} from "../../shared/module-policy.ts";
/** Re-read before claiming work. Disabled queues wait without spending attempts. */
export async function moduleWorkAllowed(workspaceId:string,modules:ModuleId[]):Promise<boolean>{
 const required=new Set(modules);
 for(const id of modules){const m=MODULES.find(m=>m.id===id);if(m?.group==='LinkedIn'&&id!=='linkedin'||id==='team')required.add('linkedin');if(m?.group==='Business'&&id!=='crm')required.add('crm');}
 const r=await db().execute({sql:"SELECT role,deletion_pending FROM users WHERE id=? AND account_disabled=0 AND approval_status='approved'",args:[workspaceId]});
 const user=r.rows[0];if(!user||user.deletion_pending)return false;if(user.role==="super_admin")return true;
 const rows=await db().execute({sql:"SELECT module_key FROM application_module_access WHERE role=? AND enabled=0",args:[String(user.role)]});
 if(rows.rows.some(r=>required.has(String(r.module_key) as ModuleId)))return false;
 if(user.role==='admin'){
  const individual=await db().execute({sql:"SELECT module_key,visible,can_edit FROM admin_module_permissions WHERE user_id=?",args:[workspaceId]});
  if(individual.rows.some(r=>required.has(String(r.module_key) as ModuleId)&&(!r.visible||!r.can_edit)))return false;
 }
 return true;
}
export async function accountWorkAllowed(accountId:string,modules:ModuleId[]):Promise<boolean>{
 const r=await db().execute({sql:"SELECT workspace_id FROM linkedin_accounts WHERE id=?",args:[accountId]});
 return !!r.rows[0]&&await moduleWorkAllowed(String(r.rows[0].workspace_id),modules);
}

export async function agentWorkAllowed(agentId:string,modules:ModuleId[]):Promise<boolean>{
 const r=await db().execute({sql:"SELECT workspace_id,created_by FROM agents WHERE id=?",args:[agentId]});
 const a=r.rows[0];return !!a&&await moduleWorkAllowed(String(a.workspace_id),modules)&&await moduleWorkAllowed(String(a.created_by),modules);
}
