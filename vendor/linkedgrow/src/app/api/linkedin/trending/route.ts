import { decryptApiKey } from "@/lib/encryption";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { loadSessionUser } from "@/lib/auth-user";
import { rateLimit } from "@/lib/rate-limit";
import { findLinkedInTrends, type TrendResults } from "@/lib/linkedin-trends";
export const maxDuration=45;
const cache=new Map<string,{expires:number;data:TrendResults}>();
export async function POST(request:NextRequest) {
  const session=await auth();
  if(!session?.user?.id)return NextResponse.json({error:'Unauthorized'},{status:401});
  const user=await loadSessionUser(session.user.id);
  if(!user)return NextResponse.json({error:'User not found'},{status:404});
  let subject:string,days:number,region:string;
  try {
    const body=await request.json();
    if(typeof body.subject!=='string' || body.subject.trim().length<2 || body.subject.length>160 || ![7,30,90].includes(body.days) || !['','IN','US','GB','CA','AU'].includes(body.region??''))throw new Error();
    subject=body.subject.trim();days=body.days;region=body.region||'';
  }catch{return NextResponse.json({error:'Enter a subject of 2–160 characters and select a date range.'},{status:400});}
  const owner=user.teamOwnerId??user.user.id;
  const key=JSON.stringify([owner,subject.toLowerCase(),days,region]);
  const saved=cache.get(key);
  if(saved && saved.expires>Date.now())return NextResponse.json({...saved.data,cached:true},{headers:{'Cache-Control':'no-store'}});
  if(!rateLimit('linkedin-trending:'+owner,{maxRequests:6,windowMs:60_000}).success)return NextResponse.json({error:'Please wait a minute before searching again.'},{status:429});
  try {
    const encryptedKey=(user.owner??user.user).exaSearchApiKey;
    const apiKey=encryptedKey?decryptApiKey(encryptedKey):undefined;
    if(encryptedKey&&!apiKey) return NextResponse.json({error:'Re-enter your Exa key under Search settings.'},{status:400});
    const data=await findLinkedInTrends(subject,days,region,apiKey||undefined);
    for(const [id,value] of cache)if(value.expires<Date.now())cache.delete(id);
    if(cache.size>=100)cache.delete(cache.keys().next().value!);
    cache.set(key,{expires:Date.now()+10*60_000,data});
    return NextResponse.json({...data,cached:false},{headers:{'Cache-Control':'no-store'}});
  }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Could not search for posts. Try again later.'},{status:502});}
}
