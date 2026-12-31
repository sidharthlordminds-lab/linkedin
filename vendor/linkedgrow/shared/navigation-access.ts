import {missingModule,type ModuleAccess} from "./module-policy.ts";
/** Unknown permissions never expose links while the session is loading. */
export function canShowModuleLink(access:ModuleAccess|null|undefined,href:string):boolean {
 return !!access&&!missingModule(access,href.split("?")[0]);
}
export function canShowPlace(place:string,role:string|undefined,access:ModuleAccess|null|undefined):boolean {
 if(!access||!role)return false;
 if(place==="setup")return role==="super_admin";
 if(place==="linkedin")return access.linkedin===true;
 if(["today","people","calendar","numbers"].includes(place))return access.crm===true;
 if(place==="outbound"||place==="inbound")return access.crm===true&&access[place]===true;
 return false;
}
