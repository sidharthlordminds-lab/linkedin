import {parse} from "acorn";

type RecordNode=Record<string,unknown>;
type Article={title:string;textContent:string;excerpt:string};
const object=(value:unknown):value is RecordNode=>!!value&&typeof value==="object"&&!Array.isArray(value);

function literal(value:unknown):string {
  if(!object(value))return "";
  if(value.type==="Literal"&&typeof value.value==="string")return value.value;
  if(value.type==="TemplateLiteral"&&Array.isArray(value.expressions)&&!value.expressions.length&&Array.isArray(value.quasis)){
    return value.quasis.map(part=>object(part)&&object(part.value)&&typeof part.value.cooked==="string"?part.value.cooked:"").join("");
  }
  return "";
}
function properties(node:RecordNode):Map<string,unknown>{
  const result=new Map<string,unknown>();
  for(const property of Array.isArray(node.properties)?node.properties:[]){
    if(!object(property)||property.type!=="Property"||property.computed||!object(property.key))continue;
    const key=property.key.type==="Identifier"?String(property.key.name):literal(property.key);
    result.set(key,property.value);
  }
  return result;
}
function text(node:unknown,depth=0):string {
  if(depth>12||!object(node))return "";
  const value=literal(node);
  if(value)return value;
  if(node.type==="ArrayExpression"&&Array.isArray(node.elements))return node.elements.map(item=>text(item,depth+1)).filter(Boolean).join("\n\n");
  if(node.type==="ObjectExpression"){
    const props=properties(node);
    for(const field of ["x","text","html","children","content","items","body","articleBody","markdown"]){
      const found=text(props.get(field),depth+1);
      if(found)return found;
    }
  }
  return "";
}
function clean(value:string):string{
  return value.replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi," ")
    .replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&")
    .replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/[ \t]+/g," ").trim();
}

/** Parse static literal data only. Calls, expressions, imports and templates with substitutions are never evaluated. */
export function extractBundledArticle(script:string,pageUrl:string):Article|null {
  let slug:string;
  try{slug=decodeURIComponent(new URL(pageUrl).pathname.split("/").filter(Boolean).pop()||"");}catch{return null;}
  if(!slug||!script.includes(slug)||script.length>2*1024*1024)return null;
  let tree:unknown;
  try{tree=parse(script,{ecmaVersion:"latest",sourceType:"module"});}catch{return null;}
  const pending:unknown[]=[tree];
  let visited=0;
  while(pending.length&&visited++<250000){
    const node=pending.pop();
    if(!object(node))continue;
    if(node.type==="ObjectExpression"){
      const props=properties(node);
      if(literal(props.get("slug"))===slug){
        const title=clean(literal(props.get("title")));
        let content="";
        for(const field of ["articleBody","content","body","markdown"]){
          content=clean(text(props.get(field)));
          if(content)break;
        }
        if(title&&content.split(/\s+/).length>=100)return {title,textContent:content,excerpt:content.slice(0,200)};
      }
    }
    for(const value of Object.values(node)){
      if(Array.isArray(value))pending.push(...value);
      else if(object(value))pending.push(value);
    }
  }
  return null;
}

export async function extractPublishedArticle(
  html:string,pageUrl:string,readScript:(url:string)=>Promise<string>,
):Promise<Article|null>{
  const page=new URL(pageUrl);
  const urls=new Set<string>();
  for(const match of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)){
    try{
      const url=new URL(match[1],page);
      if(url.origin===page.origin&&!url.username&&!url.password)urls.add(url.href);
    }catch{}
  }
  for(const url of [...urls].slice(0,3)){
    try{const found=extractBundledArticle(await readScript(url),pageUrl);if(found)return found;}catch{}
  }
  return null;
}
