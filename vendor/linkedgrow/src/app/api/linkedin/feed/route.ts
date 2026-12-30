import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { loadSessionUser } from "@/lib/auth-user";
import { client } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { feedAccounts,feedRequest,queueFeedRequest } from "../../../../../shared/linkedin-feed-queue";
export const dynamic='force-dynamic';
async function owner() {
  const session=await auth();if(!session?.user?.id)return null;
  const data=await loadSessionUser(session.user.id);return data?data.teamOwnerId??data.user.id:null;
}
const headers={'Cache-Control':'no-store'};
export async function GET(request:NextRequest) {
  const workspace=await owner();if(!workspace)return NextResponse.json({error:'Unauthorized'},{status:401});
  const accounts=await feedAccounts(client,workspace);
  const id=request.nextUrl.searchParams.get('accountId')||String(accounts[0]?.id||'');
  if(id&&!accounts.some(a=>a.id===id))return NextResponse.json({error:'Connected LinkedIn account not found.'},{status:404});
  return NextResponse.json({accounts,job:id?await feedRequest(client,workspace,id):null},{headers});
}
export async function POST(request:NextRequest) {
  const workspace=await owner();if(!workspace)return NextResponse.json({error:'Unauthorized'},{status:401});
  let accountId:string,subject:string,days:number;
  try {
    const body=await request.json();
    if(typeof body.accountId!=='string'||body.accountId.length>100||typeof body.subject!=='string'||body.subject.length>160||![7,30,90].includes(body.days))throw new Error();
    accountId=body.accountId;subject=body.subject.trim();days=body.days;
  }catch{return NextResponse.json({error:'Select your LinkedIn account and a valid date range.'},{status:400});}
  const accounts=await feedAccounts(client,workspace);
  if(!accounts.some(a=>a.id===accountId))return NextResponse.json({error:'Connect an active LinkedIn account first.'},{status:400});
  if(!rateLimit('linkedin-feed:'+workspace,{maxRequests:6,windowMs:60_000}).success)return NextResponse.json({error:'Please wait a minute before refreshing again.'},{status:429});
  const {job}=await queueFeedRequest(client,workspace,accountId,subject,days);
  return NextResponse.json({job},{status:202,headers});
}
