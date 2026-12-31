import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminEmail = (process.env.ADMIN_EMAIL || "ashuraza456@gmail.com").toLowerCase();
const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

async function authorized(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  return !error && data.user?.email?.toLowerCase() === adminEmail;
}
function parseCSV(csv: string): string[][] {
  const input=csv.replace(/^\\uFEFF/,"").replace(/\\0/g,"");
  const firstLine=input.split(/\\r?\\n/,1)[0]||"";
  const comma=(firstLine.match(/,/g)||[]).length;
  const semicolon=(firstLine.match(/;/g)||[]).length;
  const tab=(firstLine.match(/\\t/g)||[]).length;
  const delimiter=tab>comma&&tab>semicolon?"\\t":semicolon>comma?";":",";
  const rows:string[][]=[];let row:string[]=[];let cell="";let quoted=false;
  for(let i=0;i<input.length;i++){const ch=input[i];if(ch==='"'&&quoted&&input[i+1]==='"'){cell+='"';i++;}else if(ch==='"'){quoted=!quoted;}else if(ch===delimiter&&!quoted){row.push(cell.trim());cell="";}else if((ch==="\\n"||ch==="\\r")&&!quoted){if(ch==="\\r"&&input[i+1]==="\\n")i++;row.push(cell.trim());if(row.some(Boolean))rows.push(row);row=[];cell="";}else cell+=ch;}
  row.push(cell.trim());if(row.some(Boolean))rows.push(row);return rows;
}
function truth(v:unknown, fallback=true){if(v===undefined||v===null||v==="")return fallback;return ["true","1","yes","active"].includes(String(v).toLowerCase());}
function mapRows(csv:string){
  if(csv.length>5_000_000)throw new Error("Sheet CSV 5 MB se bada hai. Sheet ko chhota karein.");
  if(/<html|<!doctype/i.test(csv.slice(0,500)))throw new Error("Google Sheet public CSV format mein nahi hai. Publish to web karke CSV link use karein.");
  const rows=parseCSV(csv);
  const headerIndex=rows.findIndex(r=>r.some(x=>["name","product name"].includes(x.trim().toLowerCase()))&&r.some(x=>["id","sku","product_id"].includes(x.trim().toLowerCase())));
  if(headerIndex<0||rows.length<=headerIndex+1)throw new Error("CSV mein header aur kam se kam ek product row nahi mili. Google Sheets mein File > Share > Publish to web > Entire document/required tab > Comma-separated values (.csv) select karke naya published CSV link copy karein.");
  const headers=rows[headerIndex].map(x=>x.trim().replace(/^\\uFEFF/,"").toLowerCase());
  if(!headers.includes("name"))throw new Error("Required column 'name' missing hai.");
  const products=rows.slice(headerIndex+1).filter(r=>r.some(Boolean)).map((cells,i)=>{
    const raw=Object.fromEntries(headers.map((h,j)=>[h,cells[j]??""]));
    const number=(key:string,def=0)=>{const v=raw[key];return v===""||v===undefined?def:Number(v);};
    const name=String(raw.name||"").trim();
    const item={...raw,name,category:String(raw.category||""),price:number("price"),mrp:number("mrp"),stock:number("stock"),discount:number("discount"),sort:number("sort",999),low_stock_limit:number("low_stock_limit",5),unit:String(raw.unit||"piece"),image:String(raw.image||""),description:String(raw.description||""),sku:String(raw.sku||raw.id||raw.product_id||"").trim(),external_id:String(raw.id||raw.product_id||raw.sku||"").trim(),barcode:String(raw.barcode||""),active:truth(raw.active),trending:truth(raw.trending,false)};
    if(!name)throw new Error("Row "+(i+2)+": name missing.");
    for(const key of ["price","mrp","stock","discount","sort","low_stock_limit"]){if(!Number.isFinite(item[key as keyof typeof item] as number)||(item[key as keyof typeof item] as number)<0)throw new Error("Row "+(i+2)+": "+key+" invalid.");}
    if(item.discount>100)throw new Error("Row "+(i+2)+": discount 100 se zyada nahi ho sakta.");
    return item;
  });
  if(!products.length)throw new Error("Import ke liye product rows nahi mili.");
  if(products.length>500)throw new Error("Ek import mein maximum 500 products allowed hain.");
  const seen=new Set<string>();for(const p of products){const k=(p.sku||p.name).toLowerCase();if(seen.has(k))throw new Error("Sheet mein duplicate SKU/name mila: "+k);seen.add(k);}
  return products;
}
async function readSheet(csvUrl:string){
  let parsed:URL;try{parsed=new URL(csvUrl);}catch{throw new Error("Valid Google Sheets CSV URL daalein.");}
  if(parsed.protocol!=="https:"||!["docs.google.com","docs.googleusercontent.com","drive.google.com"].includes(parsed.hostname))throw new Error("Sirf Google Sheets ka HTTPS link allowed hai.");
  const response=await fetch(parsed.toString(),{cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error("Google Sheet fetch nahi hui. Link public/published hai ya nahi check karein.");
  return mapRows(await response.text());
}
export async function POST(req:NextRequest){
  if(!(await authorized(req)))return NextResponse.json({error:"Admin access denied"},{status:401});
  try{
    const body=await req.json();const csvUrl=String(body.csvUrl||"").trim();
    if(!csvUrl)return NextResponse.json({error:"Google Sheet CSV URL required hai."},{status:400});
    const products=await readSheet(csvUrl);
    if(body.action!=="import")return NextResponse.json({preview:products.slice(0,8),total:products.length,valid:true});
    const {data:existing,error:readError}=await db.from("catalog_items").select("id,data").eq("type","product");
    if(readError)throw readError;
    const bySku=new Map<string,any>();const byName=new Map<string,any>();
    for(const row of existing||[]){const d=row.data||{};if(d.sku)bySku.set(String(d.sku).toLowerCase(),row);if(d.name)byName.set(String(d.name).toLowerCase(),row);}
    let created=0,updated=0;
    for(const product of products){
      const match=(product.sku?bySku.get(product.sku.toLowerCase()):null)||byName.get(product.name.toLowerCase());
      const payload={...match?.data,...product};
      if(match){const {error}=await db.from("catalog_items").update({data:payload,active:product.active,sort:product.sort,updated_at:new Date().toISOString()}).eq("id",match.id);if(error)throw error;updated++;}
      else{const {error}=await db.from("catalog_items").insert({type:"product",data:payload,active:product.active,sort:product.sort});if(error)throw error;created++;}
    }
    return NextResponse.json({success:true,total:products.length,created,updated});
  }catch(e:any){return NextResponse.json({error:e?.message||"Google Sheet import failed",code:e?.code},{status:400});}
}
