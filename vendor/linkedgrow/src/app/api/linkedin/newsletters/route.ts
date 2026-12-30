import {NextRequest,NextResponse} from "next/server";
import {auth} from "@/lib/auth";
import {loadSessionUser} from "@/lib/auth-user";
import {client} from "@/lib/db";
import {feedAccounts} from "../../../../../shared/linkedin-feed-queue";
import {resolvePageDestination} from "../../../../../shared/linkedin-pages";
import {rateLimit} from "@/lib/rate-limit";
export const dynamic="force-dynamic";
async function handle(request:NextRequest,refresh:boolean){
  const session=await auth();
  if(!session?.user?.id)return NextResponse.json({error:"Unauthorized"},{status:401});
  const user=await loadSessionUser(session.user.id);
  if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});
  const owner=user.teamOwnerId??user.user.id;
  try{
    const accountId=request.nextUrl.searchParams.get("accountId")||"";
    const pageId=request.nextUrl.searchParams.get("pageId")||"";
    const accounts=await feedAccounts(client,owner);
    if(!accounts.some(account=>account.id===accountId))throw Error("Choose a connected LinkedIn account.");
    if(pageId)await resolvePageDestination(client,owner,accountId,pageId);
    const args=[owner,accountId,pageId];
    const read=async()=> (await client.execute({sql:"SELECT status,newsletters,error,updated_at FROM linkedin_newsletter_lists WHERE workspace_id=? AND linkedin_account_id=? AND linkedin_page_id=?",args})).rows[0];
    let row=await read();
    if(!row || refresh){
      if(!row || !["queued","checking"].includes(String(row.status))){
        if(!rateLimit("newsletters:"+owner,{maxRequests:12,windowMs:60000}).success)return NextResponse.json({error:"Wait a minute before refreshing again."},{status:429});
        await client.execute({sql:`INSERT INTO linkedin_newsletter_lists(id,workspace_id,linkedin_account_id,linkedin_page_id,updated_at) VALUES(?,?,?,?,?)
          ON CONFLICT(workspace_id,linkedin_account_id,linkedin_page_id) DO UPDATE SET status='queued',error='',updated_at=excluded.updated_at`,
          args:[crypto.randomUUID(),...args,Math.floor(Date.now()/1000)]});
        row=await read();
      }
    }
    return NextResponse.json({status:row?.status,newsletters:JSON.parse(String(row?.newsletters||"[]")),error:row?.error,updatedAt:row?.updated_at},{headers:{"Cache-Control":"no-store"}});
  }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Could not load newsletters."},{status:400});}
}
export async function GET(request:NextRequest){return handle(request,false);}
export async function POST(request:NextRequest){return handle(request,true);}
