"use client";

import BackButton from "@/app/components/BackButton";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Kind = "product" | "category" | "banner" | "promotion";
type Item = { id:string; type:Kind; data:Record<string,any>; active:boolean; sort:number; created_at?:string };
const empty = { type:"product" as Kind, name:"", category:"", price:"", mrp:"", discount:"", image:"", description:"", stock:"0", unit:"piece", active:true, trending:false, sort:"999", link:"", sku:"", barcode:"", low_stock_limit:"5" };
const units = ["piece","kg","gram","litre","ml","packet","dozen","box","bottle","pair","roll","custom"];
const nav = [
 {key:"overview",label:"Overview",icon:"▦"},
 {key:"products",label:"All Products",icon:"▣"},
 {key:"trending",label:"Trending Products",icon:"🔥"},
 {key:"out",label:"Out of Stock",icon:"⚠"},
 {key:"low",label:"Low Stock",icon:"◷"},
 {key:"categories",label:"Categories",icon:"▤"},
 {key:"banners",label:"Banners & Slider",icon:"▧"},
 {key:"gifts",label:"Gift Offer",icon:"🎁"},
 {key:"inventory",label:"Inventory History",icon:"📦"},
 {key:"orders",label:"Order Management",icon:"🛒"},
 {key:"delivery",label:"Delivery Management",icon:"🚚"}
];

export default function CatalogAdminPage() {
 const [token,setToken]=useState("");
 const [items,setItems]=useState<Item[]>([]);
 const [inventoryMovements,setInventoryMovements]=useState<any[]>([]);
 const [inventoryLoading,setInventoryLoading]=useState(false);
 const [form,setForm]=useState<any>(empty);
 const [editing,setEditing]=useState<string|null>(null);
 const [view,setView]=useState(()=>{if(typeof window==="undefined")return "overview";const saved=localStorage.getItem("apna-dukan-admin-catalog-view");return nav.some(n=>n.key===saved)?saved:"overview";});
 const [query,setQuery]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [sidebar,setSidebar]=useState(true);
 const [importBusy,setImportBusy]=useState(false);
 const [sheetUrl,setSheetUrl]=useState("");
 const [sheetPreview,setSheetPreview]=useState<any>(null);
 const [giftEnabled,setGiftEnabled]=useState(true);
 const [giftThreshold,setGiftThreshold]=useState("500");
 const [giftMaxValue,setGiftMaxValue]=useState("10");
 const [giftLines,setGiftLines]=useState("Toffee | 2\nCandy | 3\nSmall Biscuit Pack | 5\nMini Chocolate | 10");
 const [selectedGift,setSelectedGift]=useState("");

 async function request(method:string,body?:any,id?:string) {
  const response=await fetch("/api/admin/catalog"+(id?"?id="+encodeURIComponent(id):""),{method,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},...(body?{body:JSON.stringify(body)}:{})});
  const result=await response.json(); if(!response.ok) throw new Error([result.error||"Request failed",result.code?`Code: ${result.code}`:"",result.details?`Details: ${result.details}`:"",result.hint?`Hint: ${result.hint}`:""].filter(Boolean).join(" · ")); return result;
 }
 async function loadInventory(t=token) {
  if(!t)return;
  setInventoryLoading(true);
  try{
   const r=await fetch("/api/admin/inventory",{headers:{Authorization:"Bearer "+t},cache:"no-store"});
   const j=await r.json();if(!r.ok)throw new Error(j.error||"Inventory history load failed");
   setInventoryMovements(j.movements||[]);
  }catch(e:any){setError(e.message||"Inventory history load failed");}
  finally{setInventoryLoading(false);}
 }
 async function load(t=token) {
  const r=await fetch("/api/admin/catalog",{headers:{Authorization:"Bearer "+t},cache:"no-store"});
  const j=await r.json(); if(!r.ok) throw new Error(j.error||"Catalog load failed"); setItems(j.items||[]);
 }
 useEffect(()=>{localStorage.setItem("apna-dukan-admin-catalog-view",String(view ?? "overview"));},[view]);
 useEffect(()=>{if(view==="inventory"&&token)void loadInventory(token);},[view,token]);
 useEffect(()=>{const p=items.find(x=>x.type==="promotion");if(p){setGiftEnabled(p.data.enabled===true);setGiftThreshold(String(p.data.min_order??500));setGiftMaxValue(String(p.data.max_gift_value??10));setGiftLines(Array.isArray(p.data.gifts)?p.data.gifts.join("\n"):"");setSelectedGift(String(p.data.selected_gift??""));}},[items]);
 async function saveGiftOffer(){setBusy(true);setError("");setMessage("");try{const min=Number(giftThreshold),max=Number(giftMaxValue);const gifts=giftLines.split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean);if(!Number.isFinite(min)||min<0||!Number.isFinite(max)||max<0)throw new Error("Order amount aur gift value sahi daalein.");if(giftEnabled&&!gifts.length)throw new Error("Offer ON karne ke liye kam se kam ek gift add karein.");if(giftEnabled&&!gifts.includes(selectedGift))throw new Error("Offer ON karne ke liye apna ek gift select karein.");for(const line of gifts){const [name,value]=line.split("|");if(!name?.trim()||!Number.isFinite(Number(value))||Number(value)<0||Number(value)>max)throw new Error("Har gift line ka format Name | Price ho aur price maximum gift value se zyada na ho.");}const data={type:"promotion",name:"Gift Offer",active:giftEnabled,enabled:giftEnabled,min_order:min,max_gift_value:max,gifts,selected_gift:selectedGift};const existing=items.find(x=>x.type==="promotion");if(existing)await request("PATCH",{id:existing.id,data});else await request("POST",data);await load();setMessage("Gift offer settings save ho gayi.");}catch(e:any){setError(e.message||"Gift offer save nahi hua.");}finally{setBusy(false);}}
 useEffect(()=>{setSheetUrl(localStorage.getItem("apna-dukan-google-sheet-url")||"");},[]);
 useEffect(()=>{(async()=>{const {data}=await supabase.auth.getSession();if(!data.session){location.href="/admin";return;}if(data.session.user.email?.toLowerCase()!=="ashuraza456@gmail.com"){setError("Admin access only");return;}setToken(data.session.access_token);try{await load(data.session.access_token);}catch(e:any){setError(e.message);}})();},[]);
 function edit(item:Item){setEditing(item.id);setForm({...empty,...item.data,__editing_id:item.id,type:item.type,stock:String(item.data.stock??0),price:String(item.data.price??""),mrp:String(item.data.mrp??""),sort:String(item.sort??999)});setView(item.type==="product"?"products":item.type==="category"?"categories":"banners");window.scrollTo({top:0,behavior:"smooth"});}
 async function compressCatalogImage(file:File):Promise<File>{
  if(!file.type.startsWith("image/"))throw new Error("Please select a valid image.");
  if(file.type==="image/gif")throw new Error("GIF upload ke bajay JPG, PNG ya WEBP image use karein.");
  if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Sirf JPG, PNG ya WEBP image upload karein.");
  const bitmap=await createImageBitmap(file);
  try{
   const maxSide=view==="banners"?1800:1200;
   const scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
   const canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext("2d");
   if(!ctx)throw new Error("Image compression start nahi ho paya.");
   ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Image compress nahi ho payi.")),"image/webp",0.78));
   const base=(file.name.slice(0,file.name.lastIndexOf(".")>0?file.name.lastIndexOf("."):file.name.length)||"image").replace(/[^a-zA-Z0-9_-]/g,"-");
   return new File([blob],base+".webp",{type:"image/webp",lastModified:Date.now()});
  }finally{bitmap.close();}
 }
 async function uploadImage(file:File){
  setBusy(true);setError("");setMessage("");
  try{
   const optimized=await compressCatalogImage(file);
   const body=new FormData();body.append("file",optimized);
   const response=await fetch("/api/admin/catalog/upload",{method:"POST",headers:{Authorization:"Bearer "+token},body});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Image upload failed");
   setForm((current:any)=>({...current,image:result.url}));
   const kb=Math.max(1,Math.round(optimized.size/1024));
   setMessage("Image compress hokar upload ho gayi ("+kb+" KB). Ab Save/Update karein.");
  }catch(e:any){setError(e.message||"Image upload failed");}
  finally{setBusy(false);}
 }
 async function save(e:FormEvent){e.preventDefault();setBusy(true);setError("");setMessage("");try{const targetId=editing||form.__editing_id||null;const {__editing_id,...formData}=form;const data={...formData,type:view==="products"?"product":view==="categories"?"category":"banner",price:Number(formData.price||0),mrp:Number(formData.mrp||0),discount:Number(formData.discount||0),stock:Number(formData.stock||0),sort:Number(formData.sort||999),low_stock_limit:Number(formData.low_stock_limit||5),active:Boolean(formData.active),trending:Boolean(formData.trending)};if(targetId)await request("PATCH",{id:targetId,data});else await request("POST",data);setForm(empty);setEditing(null);await load();setMessage(targetId?"Product update ho gaya; naya item create nahi hua.":"Naya item save ho gaya.");}catch(e:any){setError(e.message);}finally{setBusy(false);}}
 async function remove(id:string){if(!confirm("Permanently delete karein?"))return;try{await request("DELETE",undefined,id);await load();setMessage("Item delete ho gaya.");}catch(e:any){setError(e.message);}}
 async function patch(item:Item,changes:Record<string,any>){try{const data={...item.data,...changes};await request("PATCH",{id:item.id,data});await load();setMessage("Product update ho gaya.");}catch(e:any){setError(e.message);}}
 async function adjustStock(item:Item,delta:number){
  setBusy(true);setError("");setMessage("");
  try{
   const response=await fetch("/api/admin/inventory",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({product_id:item.id,delta,note:delta>0?"Admin ne stock badhaya":"Admin ne stock kam kiya"})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Stock update failed");
   await Promise.all([load(),loadInventory()]);
   setMessage(item.data.name+" ka stock "+(delta>0?"badhkar ":"ghatkar ")+result.result.stock_after+" ho gaya. History mein record save hai.");
  }catch(e:any){setError(e.message||"Stock update failed");}
  finally{setBusy(false);}
 }
 const products=items.filter(x=>x.type==="product");
 const counts={products:products.length,trending:products.filter(x=>x.data.trending).length,out:products.filter(x=>Number(x.data.stock||0)<=0).length,low:products.filter(x=>Number(x.data.stock||0)>0&&Number(x.data.stock||0)<=Number(x.data.low_stock_limit??5)).length};
 const shown=useMemo(()=>items.filter(x=>{
  const match=x.data.name?.toLowerCase().includes(query.toLowerCase())||x.data.category?.toLowerCase().includes(query.toLowerCase())||x.data.sku?.toLowerCase().includes(query.toLowerCase());
  if(!match)return false;
  if(view==="products")return x.type==="product";
  if(view==="trending")return x.type==="product"&&x.data.trending===true;
  if(view==="out")return x.type==="product"&&Number(x.data.stock||0)<=0;
  if(view==="low")return x.type==="product"&&Number(x.data.stock||0)>0&&Number(x.data.stock||0)<=Number(x.data.low_stock_limit??5);
  if(view==="categories")return x.type==="category";
  if(view==="banners")return x.type==="banner";
  if(view==="gifts")return x.type==="promotion";
  return false;
 }),[items,view,query]);
 const money=(n:any)=>"₹"+Number(n||0).toLocaleString("en-IN");
 function csvRows(source:string):string[][] {
  const rows:string[][]=[]; let row:string[]=[]; let cell=""; let quoted=false;
  for(let i=0;i<source.length;i++){const ch=source[i];if(ch==='"'&&quoted&&source[i+1]==='"'){cell+='"';i++;}else if(ch==='"'){quoted=!quoted;}else if(ch===","&&!quoted){row.push(cell.trim());cell="";}else if((ch==="\n"||ch==="\r")&&!quoted){if(ch==="\r"&&source[i+1]==="\n")i++;row.push(cell.trim());if(row.some(Boolean))rows.push(row);row=[];cell="";}else cell+=ch;}
  row.push(cell.trim());if(row.some(Boolean))rows.push(row);return rows;
 }
 function exportProducts(){
  const headers=["name","type","category","price","mrp","stock","unit","image","description","sku","active","trending","sort","discount","low_stock_limit","barcode"];
  const rows=products.map(p=>headers.map(h=>h==="type"?"product":h==="sort"?p.sort:h==="active"?p.active:h==="trending"?Boolean(p.data.trending):p.data[h]??""));
  const csv=[headers,...rows].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
  const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8;"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="apna-dukan-products.csv";a.click();URL.revokeObjectURL(url);
 }
 async function importProducts(file:File){
  setImportBusy(true);setError("");setMessage("");
  try{
   const rows=csvRows(await file.text());if(rows.length<2)throw new Error("CSV mein header aur kam se kam ek product row honi chahiye.");
   const headers=rows[0].map(h=>h.trim().toLowerCase());if(!headers.includes("name"))throw new Error("CSV mein 'name' column zaroori hai.");
   const records=rows.slice(1).filter(r=>r.some(Boolean));if(records.length>500)throw new Error("Ek baar mein maximum 500 products import kar sakte hain.");
   let imported=0;const failures:string[]=[];
   for(let i=0;i<records.length;i++){
    const row=Object.fromEntries(headers.map((h,j)=>[h,rowValue(records[i][j]??"")]));
    const payload={...empty,...row,type:"product",name:String(row.name||"").trim(),price:Number(row.price||0),mrp:Number(row.mrp||0),stock:Number(row.stock||0),discount:Number(row.discount||0),sort:Number(row.sort||999),low_stock_limit:Number(row.low_stock_limit||5),active:row.active===undefined?true:!["false","0","no","hidden"].includes(String(row.active).toLowerCase()),trending:["true","1","yes"].includes(String(row.trending||"").toLowerCase())};
    if(!payload.name||![payload.price,payload.mrp,payload.stock,payload.discount,payload.sort,payload.low_stock_limit].every(Number.isFinite)||payload.price<0||payload.mrp<0||payload.stock<0){failures.push("Row "+(i+2)+": invalid name/number");continue;}
    try{
     const key=String(payload.sku||"").trim().toLowerCase();
     const existing=products.find(p=>key ? String(p.data.sku||"").trim().toLowerCase()===key : String(p.data.name||"").trim().toLowerCase()===payload.name.toLowerCase());
     if(existing) await request("PATCH",{id:existing.id,data:{...existing.data,...payload}});
     else await request("POST",payload);
     imported++;
    }catch(e:any){failures.push("Row "+(i+2)+": "+(e.message||"failed"));}
   }
   await load();setMessage(imported+" product(s) import ho gaye."+(failures.length?" "+failures.length+" row(s) skip hue: "+failures.slice(0,3).join(" | "):""));
  }catch(e:any){setError(e.message||"CSV import failed");}finally{setImportBusy(false);}
 }
 async function sheetRequest(action:"preview"|"import"){
  setImportBusy(true);setError("");setMessage("");
  try{
   if(!sheetUrl.trim())throw new Error("Google Sheet CSV URL daalein.");
   const response=await fetch("/api/admin/catalog/sheet",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({csvUrl:sheetUrl.trim(),action})});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Google Sheet request failed");
   localStorage.setItem("apna-dukan-google-sheet-url",sheetUrl.trim());
   if(action==="preview"){setSheetPreview(result);setMessage(result.total+" rows check ho gayi. Confirm karne se pehle preview dekhein.");}
   else{setSheetPreview(null);await load();setMessage("Google Sheet sync complete: "+result.created+" naye products, "+result.updated+" updated, total "+result.total+".");}
  }catch(e:any){setError(e.message||"Google Sheet sync failed");}finally{setImportBusy(false);}
 }
 function rowValue(value:string){return value.trim();}

 return <main className="min-h-screen bg-[#f3f7f5] text-slate-800">
  <div className="flex min-h-screen">
   <aside className={(sidebar?"w-64":"w-16")+" hidden shrink-0 bg-gradient-to-b from-[#073d31] via-[#064b39] to-[#052e26] text-white shadow-2xl shadow-emerald-950/20 transition-all duration-200 md:block"}>
    <div className="sticky top-0 flex h-screen flex-col">
     <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] p-5"><div className="font-black text-lg">{sidebar?"🛍 Apna Dukan":"🛍"}</div><button onClick={()=>setSidebar(!sidebar)} className="rounded-lg bg-white/10 px-2 py-1">{sidebar?"‹":"›"}</button></div>
     <nav className="flex-1 space-y-1 overflow-y-auto p-2">{nav.map(n=><button key={n.key} onClick={()=>{if(["orders","delivery"].includes(n.key)){location.href="/admin#"+n.key;return;}setView(n.key);setEditing(null);setForm(empty);}} title={n.label} className={"flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-left text-sm font-semibold transition-all "+(view===n.key?"bg-emerald-400 text-emerald-950 shadow-lg shadow-black/10":"text-emerald-50/75 hover:bg-white/10 hover:text-white")}><span className="w-5 text-center">{n.icon}</span>{sidebar&&<span>{n.label}</span>}</button>)}</nav>
     <button onClick={async()=>{await supabase.auth.signOut();location.href="/admin";}} className="m-2 rounded-xl bg-red-600/20 px-3 py-3 text-left text-sm font-bold text-red-200">⇥ {sidebar?"Logout":""}</button>
    </div>
   </aside>
   <section className="min-w-0 flex-1 p-4 md:p-8 xl:px-10">
    <nav aria-label="Admin sections" className="mb-4 flex gap-2 overflow-x-auto pb-1 md:hidden">{nav.map(n=><button key={n.key} onClick={()=>{if(["orders","delivery"].includes(n.key)){location.href="/admin#"+n.key;return;}setView(n.key);setEditing(null);setForm(empty);}} className={"shrink-0 rounded-xl px-3 py-2 text-xs font-bold "+(view===n.key?"bg-green-700 text-white":"border bg-white text-slate-700")}>{n.icon} {n.label}</button>)}</nav>
    <header className="flex flex-wrap items-center justify-between gap-3"><div><BackButton fallback="/admin" label={view==="overview"?"Admin Dashboard":"Overview par wapas"} onBack={()=>{if(editing){setEditing(null);setForm(empty);return;}if(view!=="overview"){setView("overview");setQuery("");return;}location.href="/admin";}} /><p className="text-xs font-bold uppercase tracking-widest text-green-700">Admin Control Center</p><h1 className="text-2xl font-black md:text-3xl">{nav.find(n=>n.key===view)?.label||"Dashboard"}</h1><p className="text-sm text-slate-500">Products, stock, trending, categories aur homepage slides manage karein.</p></div><button onClick={()=>load()} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 font-bold shadow-sm transition hover:border-emerald-300 hover:text-emerald-800">↻ Refresh</button></header>
    {error&&<p className="mt-4 rounded-xl bg-red-100 p-3 text-red-700">{error}</p>}{message&&<p className="mt-4 rounded-xl bg-green-100 p-3 text-green-800">{message}</p>}
    {view==="overview"&&<><div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">{[{t:"Total Products",v:counts.products,c:"products"},{t:"Trending",v:counts.trending,c:"trending"},{t:"Out of Stock",v:counts.out,c:"out"},{t:"Low Stock",v:counts.low,c:"low"}].map(k=><button key={k.c} onClick={()=>setView(k.c)} className="rounded-[22px] border border-slate-100 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg"><p className="text-sm text-slate-500">{k.t}</p><p className="mt-2 text-3xl font-black">{k.v}</p><p className="mt-2 text-xs font-bold text-green-700">Manage →</p></button>)}</div><div className="mt-6 grid gap-4 md:grid-cols-2"><button onClick={()=>{setView("products");setEditing(null);setForm(empty);}} className="rounded-[24px] bg-gradient-to-br from-[#08734f] to-[#064b39] p-7 text-left font-black text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5"><span className="text-2xl">＋</span><p className="mt-2 text-xl">Add / Manage Products</p><p className="mt-1 text-sm font-normal text-green-100">Price, unit, stock, trending, status aur details</p></button><button onClick={()=>setView("banners")} className="rounded-[24px] bg-gradient-to-br from-slate-800 to-slate-950 p-7 text-left font-black text-white shadow-lg shadow-slate-900/15 transition hover:-translate-y-0.5"><span className="text-2xl">▧</span><p className="mt-2 text-xl">Homepage Banners & Slider</p><p className="mt-1 text-sm font-normal text-slate-300">Slides add, edit, activate aur order set karein</p></button><button onClick={()=>setView("gifts")} className="rounded-[24px] bg-gradient-to-br from-amber-400 to-orange-500 p-7 text-left font-black text-white shadow-lg shadow-orange-900/10 transition hover:-translate-y-0.5"><span className="text-2xl">🎁</span><p className="mt-2 text-xl">Free Gift Offer</p><p className="mt-1 text-sm font-normal text-amber-50">Minimum order aur apna gift khud select karein</p></button></div></>}
    {view==="inventory"&&<section className="mt-6 overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b p-5"><div><h2 className="text-xl font-black">📦 Inventory Movement History</h2><p className="mt-1 text-sm text-slate-500">Order accept par stock deduction aur cancellation par stock restore ka record.</p></div><button onClick={()=>loadInventory()} className="rounded-xl border px-4 py-2 text-sm font-bold">↻ Refresh History</button></div>{inventoryLoading?<p className="p-6 text-sm text-slate-500">Loading inventory history...</p>:inventoryMovements.length===0?<div className="p-8 text-center"><p className="text-lg font-black">Abhi koi stock movement nahi hai</p><p className="mt-1 text-sm text-slate-500">Naye order ko Accept karne ke baad entries yahan dikhengi.</p></div>:<div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-emerald-50 text-xs uppercase text-emerald-900"><tr><th className="p-3">Date / Time</th><th className="p-3">Product</th><th className="p-3">Order / Note</th><th className="p-3">Action</th><th className="p-3">Qty</th><th className="p-3">Stock Before</th><th className="p-3">Stock After</th></tr></thead><tbody>{inventoryMovements.map((m:any)=><tr key={m.id} className="border-t"><td className="whitespace-nowrap p-3">{new Date(m.created_at).toLocaleString("en-IN")}</td><td className="p-3 font-bold">{m.product_name||m.product_id}</td><td className="p-3 text-xs"><b>{m.order_id==="MANUAL"?"Manual":String(m.order_id).slice(0,12)}</b>{m.note&&<p className="text-slate-500">{m.note}</p>}</td><td className="p-3"><span className={"rounded-full px-2.5 py-1 text-xs font-black "+(m.movement_type==="deduct"?"bg-amber-100 text-amber-800":m.movement_type==="adjustment_in"?"bg-blue-100 text-blue-800":m.movement_type==="adjustment_out"?"bg-rose-100 text-rose-800":"bg-green-100 text-green-800")}>{m.movement_type==="deduct"?"− Deducted":m.movement_type==="restore"?"+ Restored":m.movement_type==="adjustment_in"?"+ Manual Added":"− Manual Removed"}</span></td><td className="p-3 font-bold">{m.quantity}</td><td className="p-3">{m.stock_before}</td><td className="p-3 font-black">{m.stock_after}</td></tr>)}</tbody></table></div>}<p className="border-t bg-slate-50 p-3 text-xs text-slate-500">Latest 500 stock movements show ho rahe hain.</p></section>}
    {view==="gifts"&&<section className="mt-6 rounded-2xl bg-white p-5 shadow-sm"><div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-black">🎁 Free Gift Settings</h2><p className="mt-1 text-sm text-slate-500">Surprise gift: admin yahan decide karega. Customer ko offer ya gift ka naam nahi dikhaya jayega.</p></div><label className="flex items-center gap-2 rounded-xl border p-3 text-sm font-bold"><input type="checkbox" checked={giftEnabled} onChange={e=>setGiftEnabled(e.target.checked)}/> Offer ON</label></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-bold">Minimum order amount (₹)<input type="number" min="0" step="1" value={giftThreshold} onChange={e=>setGiftThreshold(e.target.value)} className="mt-2 w-full rounded-xl border p-3"/></label><label className="text-sm font-bold">Maximum gift value (₹)<input type="number" min="0" step="0.5" value={giftMaxValue} onChange={e=>setGiftMaxValue(e.target.value)} className="mt-2 w-full rounded-xl border p-3"/></label></div><label className="mt-4 block text-sm font-bold">Available gifts <span className="font-normal text-slate-500">(har line: Gift Name | Value)</span><textarea rows={7} value={giftLines} onChange={e=>{setGiftLines(e.target.value);if(!e.target.value.split(String.fromCharCode(10)).includes(selectedGift))setSelectedGift("");}} placeholder={"Toffee | 2\nMini Chocolate | 10"} className="mt-2 w-full rounded-xl border p-3 font-mono text-sm"/></label><label className="mt-4 block text-sm font-bold">Customer ko kaunsa gift dena hai? <select value={selectedGift} onChange={e=>setSelectedGift(e.target.value)} className="mt-2 w-full rounded-xl border p-3"><option value="">Gift select karein</option>{giftLines.split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean).map(g=><option key={g} value={g}>{g.replace("|","— ₹")}</option>)}</select></label><p className="mt-2 text-xs text-slate-500">Aap jo gift select karke save karenge, eligible har order mein wahi physical gift pack hoga. Customer ko gift ka naam nahi bataya jayega — yeh surprise rahega. Offer OFF karne par gift nahi milega.</p><button onClick={saveGiftOffer} disabled={busy} className="mt-5 rounded-xl bg-green-700 px-6 py-3 font-bold text-white disabled:opacity-50">{busy?"Saving...":"Save Gift Offer Settings"}</button></section>}
    {view==="products"&&<section className="mt-6 rounded-2xl border border-green-100 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-black">Bulk Product Manager</h2><p className="mt-1 text-sm text-slate-500">Admin se products manage karein, CSV export karein ya Google Sheet se bulk sync karein.</p></div><button onClick={exportProducts} disabled={!products.length} className="rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-40">↓ Export {products.length} Products</button></div><label className="mt-4 flex cursor-pointer flex-wrap items-center justify-center gap-2 rounded-xl border-2 border-dashed border-green-200 bg-green-50 p-5 text-center font-bold text-green-800">{importBusy?"Importing products...":"↑ Choose Product CSV to Import"}<input type="file" accept=".csv,text/csv" className="sr-only" disabled={importBusy} onChange={e=>{const file=e.target.files?.[0];if(file)void importProducts(file);e.currentTarget.value="";}}/></label><p className="mt-2 text-xs text-slate-500">Required column: name. Optional: category, price, mrp, stock, unit, image, description, sku, active, trending, sort, discount, low_stock_limit, barcode. Maximum 500 rows per import.</p>
 <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4"><h3 className="font-black text-blue-950">Google Sheets se Products Sync</h3><p className="mt-1 text-xs text-blue-900">Sheet ko File → Share → Publish to web → CSV karke uska published CSV link yahan paste karein. Sheet mein name column zaroori hai.</p><input value={sheetUrl} onChange={e=>{setSheetUrl(e.target.value);setSheetPreview(null);}} placeholder="https://docs.google.com/spreadsheets/d/.../pub?output=csv" className="mt-3 w-full rounded-xl border bg-white p-3 text-sm"/><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={importBusy||!sheetUrl.trim()} onClick={()=>sheetRequest("preview")} className="rounded-xl border border-blue-300 bg-white px-4 py-2 text-sm font-bold text-blue-900 disabled:opacity-50">{importBusy?"Checking...":"Preview Google Sheet"}</button><button type="button" disabled={importBusy||!sheetPreview?.valid} onClick={()=>sheetRequest("import")} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Confirm & Sync Products</button></div>
 {sheetPreview&&<div className="mt-3 rounded-lg bg-white p-3"><p className="font-bold text-green-800">✓ {sheetPreview.total} valid product rows found</p><div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr><th className="p-2">Name</th><th className="p-2">SKU</th><th className="p-2">Price</th><th className="p-2">Stock</th></tr></thead><tbody>{sheetPreview.preview.map((p:any,i:number)=><tr key={i} className="border-t"><td className="p-2">{p.name}</td><td className="p-2">{p.sku||"—"}</td><td className="p-2">₹{p.price}</td><td className="p-2">{p.stock}</td></tr>)}</tbody></table></div><p className="mt-2 text-xs text-slate-500">Preview mein pehli 8 rows dikh rahi hain. Confirm karne par same SKU (ya SKU na ho to same name) wale products update honge; baaki naye add honge.</p></div>}</div></section>}
    {["products","categories","banners"].includes(view ?? "")&&<section className="mt-6 rounded-2xl bg-white p-5 shadow-sm"><h2 className="text-xl font-black">{editing?"Edit Item":"Add New "+(view==="products"?"Product":view==="categories"?"Category":"Banner Slide")}</h2><form onSubmit={save} className="mt-4 grid gap-3 md:grid-cols-2">
      <input type="hidden" name="type" value={view==="products"?"product":view==="categories"?"category":"banner"}/>
      {view!=="products"&&<p className="rounded-xl border bg-slate-50 p-3 text-sm font-bold text-slate-600">{view==="categories"?"Category item":"Homepage banner / slider item"}</p>}
      <input className="rounded-xl border p-3" placeholder={view==="banners"?"Slide Heading":view==="categories"?"Category Name":"Product Name"} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required/>
      {view==="products"&&<><input className="rounded-xl border p-3" placeholder="Category Name" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}/><input className="rounded-xl border p-3" placeholder="SKU / Item Code" value={form.sku} onChange={e=>setForm({...form,sku:e.target.value})}/><input className="rounded-xl border p-3" type="number" min="0" step="0.01" placeholder="Selling Price (₹)" value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/><input className="rounded-xl border p-3" type="number" min="0" step="0.01" placeholder="MRP (₹)" value={form.mrp} onChange={e=>setForm({...form,mrp:e.target.value})}/><input className="rounded-xl border p-3" type="number" min="0" step="0.001" placeholder="Stock Quantity" value={form.stock} onChange={e=>setForm({...form,stock:e.target.value})}/><select className="rounded-xl border p-3" value={form.unit} onChange={e=>setForm({...form,unit:e.target.value})}>{units.map(u=><option key={u} value={u}>{u}</option>)}</select><input className="rounded-xl border p-3" type="number" min="0" placeholder="Low Stock Alert Limit" value={form.low_stock_limit} onChange={e=>setForm({...form,low_stock_limit:e.target.value})}/><input className="rounded-xl border p-3" type="number" min="0" max="100" placeholder="Discount %" value={form.discount} onChange={e=>setForm({...form,discount:e.target.value})}/><input className="rounded-xl border p-3" placeholder="Barcode (optional)" value={form.barcode} onChange={e=>setForm({...form,barcode:e.target.value})}/></>}
      <div className="grid gap-3 md:col-span-2 md:grid-cols-2"><input className="rounded-xl border p-3" placeholder="Image URL (https://...)" value={form.image} onChange={e=>setForm({...form,image:e.target.value})}/><label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-green-300 bg-green-50 p-3 text-sm font-bold text-green-800">{busy?"Uploading...":"↑ Upload Image (JPG, PNG, WEBP)" }<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadImage(file);e.currentTarget.value="";}}/></label></div>
      {form.image&&<div className="md:col-span-2"><p className="mb-2 text-xs font-bold text-slate-500">IMAGE PREVIEW</p><img src={form.image} alt="Product preview" className="h-32 w-32 rounded-xl border bg-slate-50 object-contain" onError={e=>{e.currentTarget.style.display="none";}} onLoad={e=>{e.currentTarget.style.display="block";}}/></div>}
      <textarea className="rounded-xl border p-3 md:col-span-2" placeholder="Description / Details" rows={3} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/>
      {view==="banners"&&<input className="rounded-xl border p-3 md:col-span-2" placeholder="Slide click link (e.g. /)" value={form.link} onChange={e=>setForm({...form,link:e.target.value})}/>}
      <input className="rounded-xl border p-3" type="number" placeholder="Display Order (small number appears first)" value={form.sort} onChange={e=>setForm({...form,sort:e.target.value})}/>
      <label className="flex items-center gap-2 rounded-xl border p-3"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/> Website par show karein</label>
      {view==="products"&&<label className="flex items-center gap-2 rounded-xl border p-3"><input type="checkbox" checked={form.trending} onChange={e=>setForm({...form,trending:e.target.checked})}/> Trending section mein show karein</label>}
      <div className="flex gap-2 md:col-span-2"><button disabled={busy} className="rounded-xl bg-green-700 px-6 py-3 font-bold text-white">{busy?"Saving...":editing?"Update":"Save "+(view==="products"?"Product":view==="categories"?"Category":"Banner")}</button>{editing&&<button type="button" onClick={()=>{setEditing(null);setForm(empty);}} className="rounded-xl border px-5 py-3 font-bold">Cancel</button>}</div>
    </form></section>}
    {["products","categories","banners","trending","out","low"].includes(view ?? "")&&<section className="mt-6 rounded-2xl bg-white p-5 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black">{view==="out"?"Out of Stock":view==="low"?"Low Stock":view==="trending"?"Trending Products":"Saved Items"} ({shown.length})</h2><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, category, SKU..." className="rounded-xl border p-2"/></div>{view==="products"&&<p className="mt-2 text-xs text-slate-500">Quick Stock: − / + se quantity ek-ek karke badlein ya ghatayein. Detailed stock value Edit se set karein.</p>}<div className="mt-4 space-y-3">{shown.map(item=><article key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-3">{item.data.image&&<img src={item.data.image} alt="" className="h-16 w-16 rounded-lg object-cover"/>}<div className="min-w-0 flex-1"><b>{item.data.name}</b><p className="text-sm text-slate-500">{item.type} · {item.type==="product"?money(item.data.price)+" / "+(item.data.unit||"piece")+" · Stock "+item.data.stock+" "+(item.data.unit||"piece"):"Sort "+item.sort}</p><p className="text-xs text-slate-500">{Number(item.data.stock||0)<=0&&item.type==="product"?"OUT OF STOCK · ":Number(item.data.stock||0)<=Number(item.data.low_stock_limit??5)&&item.type==="product"?"LOW STOCK · ":""}{item.active?"Active":"Hidden"}{item.data.trending?" · 🔥 Trending":""}</p></div><div className="flex flex-wrap items-center gap-2">{item.type==="product"&&<div className="flex items-center gap-2 rounded-lg bg-slate-100 p-1"><button disabled={busy||Number(item.data.stock||0)<=0} onClick={()=>adjustStock(item,-(item.data.unit==="kg"||item.data.unit==="litre"?0.25:item.data.unit==="gram"||item.data.unit==="ml"?50:1))} className="h-9 w-9 rounded-md border bg-white text-lg font-black disabled:opacity-40" aria-label="Decrease stock">−</button><span className="min-w-8 text-center text-sm font-black tabular-nums">{Number(item.data.stock||0)} {item.data.unit||"piece"}</span><button disabled={busy} onClick={()=>adjustStock(item,item.data.unit==="kg"||item.data.unit==="litre"?0.25:item.data.unit==="gram"||item.data.unit==="ml"?50:1)} className="h-9 w-9 rounded-md border bg-white text-lg font-black" aria-label="Increase stock">+</button></div>}<button onClick={()=>edit(item)} className="rounded-lg border px-3 py-2 text-sm font-bold">Edit</button>{item.type==="product"&&<button onClick={()=>patch(item,{trending:!item.data.trending})} className="rounded-lg bg-orange-100 px-3 py-2 text-sm font-bold text-orange-800">{item.data.trending?"Remove Trending":"Make Trending"}</button>}<button onClick={()=>patch(item,{active:!item.active})} className="rounded-lg border px-3 py-2 text-sm font-bold">{item.active?"Hide":"Show"}</button><button onClick={()=>remove(item.id)} className="rounded-lg bg-red-100 px-3 py-2 text-sm font-bold text-red-700">Delete</button></div></article>)}{shown.length===0&&<p className="py-10 text-center text-slate-500">Is section mein abhi koi item nahi hai.</p>}</div></section>}
    {!["overview","products","categories","banners","trending","out","low","orders","delivery","customers","reports","offers","settings"].includes(view ?? "")&&<p className="mt-6 rounded-xl bg-white p-6">Coming soon</p>}
    {["customers","reports","offers","settings"].includes(view ?? "")&&<div className="mt-6 rounded-2xl bg-white p-6"><p className="font-bold">{view==="customers"?"Customer records aur repeat order insights":view==="reports"?"Sales aur inventory reports":view==="offers"?"Coupon aur promotional offers":"Store settings"} ka dedicated module next phase mein connect hoga. Abhi existing order aur delivery controls Dashboard se open honge.</p><a href="/admin" className="mt-3 inline-block font-bold text-green-700">Open main Admin Dashboard →</a></div>}
    {["orders","delivery"].includes(view ?? "")&&<div className="mt-6 rounded-2xl bg-white p-6"><p className="font-bold">Existing {view==="orders"?"Order Management":"Delivery Management"} screen khol rahe hain...</p><a href={"/admin#"+view} className="mt-3 inline-block font-bold text-green-700">Open section →</a></div>}
   </section>
  </div>
 </main>;
}
