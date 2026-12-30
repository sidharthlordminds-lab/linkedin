import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAISettingsUser } from "@/lib/team-utils";
import { encryptApiKey } from "@/lib/encryption";
import { invalidateSessionUser } from "@/lib/auth-user";
import { db, users } from "@/lib/db";
import { eq } from "drizzle-orm";
async function current() {
  const session=await auth();
  return session?.user?.id?getAISettingsUser(session.user.id):null;
}
export async function GET() {
  const data=await current();
  if(!data)return NextResponse.json({error:'Unauthorized'},{status:401});
  return NextResponse.json({configured:!!data.aiSettingsUser.exaSearchApiKey,canEdit:!data.isTeamMember},{headers:{'Cache-Control':'no-store'}});
}
export async function POST(request:NextRequest) {
  const data=await current();
  if(!data)return NextResponse.json({error:'Unauthorized'},{status:401});
  if(data.isTeamMember)return NextResponse.json({error:'The workspace owner manages the search key.'},{status:403});
  let key:string;
  try {
    const body=await request.json();
    if(typeof body.apiKey!=='string' || !/^[A-Za-z0-9_-]{12,512}$/.test(body.apiKey.trim()))throw new Error();
    key=body.apiKey.trim();
  }catch{return NextResponse.json({error:'Enter a valid Exa API key.'},{status:400});}
  try {
    const encrypted=encryptApiKey(key);
    await db.update(users).set({exaSearchApiKey:encrypted}).where(eq(users.id,data.user.id));
    invalidateSessionUser(data.user.id);
    return NextResponse.json({configured:true});
  }catch{return NextResponse.json({error:'Could not save the search key.'},{status:500});}
}
