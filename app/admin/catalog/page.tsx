"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Item = { id:string; type:"product"|"category"|"banner"; data:Record<string,any>; active:boolean; sort:number };
const empty = { type:"product", name:"", category:"", price:"", mrp:"", discount:"", image:"", description:"", stock:"", active:true, trending:false, sort:"999", link:"" };

export default function CatalogAdminPage() {
  const [token,setToken]=useState("");
  const [items,setItems]=useState<Item[]>([]);
  const [form,setForm]=useState<any>(empty);
  const [editing,setEditing]=useState<string|null>(null);
  const [filter,setFilter]=useState("all");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");

  async function request(method:string, body?:any, id?:string) {
    const response=await fetch("/api/admin/catalog"+(id?"?id="+encodeURIComponent(id):""),{method,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},...(body?{body:JSON.stringify(body)}:{})});
    const result=await response.json();
    if(!response.ok) throw new Error(result.error||"Request failed");
    return result;
  }
  async function load(t=token) { const r=await fetch("/api/admin/catalog",{headers:{Authorization:"Bearer "+t},cache:"no-store"}); const j=await r.json(); if(!r.ok) throw new Error(j.error); setItems(j.items||[]); }
  useEffect(()=>{(async()=>{const {data}=await supabase.auth.getSession(); if(!data.session){location.href="/admin";return;} if(data.session.user.email?.toLowerCase()!=="ashuraza456@gmail.com"){setError("Admin access only");return;} setToken(data.session.access_token); try{await load(data.session.access_token);}catch(e:any){setError(e.message);}})();},[]);
  function edit(item:Item){setEditing(item.id);setForm({...empty,...item.data,type:item.type});window.scrollTo({top:0,behavior:"smooth"});}
  async function save(e:FormEvent){e.preventDefault();setBusy(true);setError("");setMessage("");try{const data={...form,price:Number(form.price||0),mrp:Number(form.mrp||0),discount:Number(form.discount||0),stock:Number(form.stock||0),sort:Number(form.sort||999)};if(editing)await request("PATCH",{id:editing,data});else await request("POST",data);setForm(empty);setEditing(null);await load();setMessage("Catalog item save ho gaya.");}catch(e:any){setError(e.message);}finally{setBusy(false);}}
  async function remove(id:string){if(!confirm("Is item ko permanently delete karein?"))return;try{await request("DELETE",undefined,id);await load();setMessage("Item delete ho gaya.");}catch(e:any){setError(e.message);}}
  async function toggle(item:Item,key:"active"|"trending"){try{const data={...item.data,[key]:!item.data[key]};await request("PATCH",{id:item.id,data});await load();}catch(e:any){setError(e.message);}}
  const shown=items.filter(x=>filter==="all"||x.type===filter);
  return <main className="min-h-screen bg-gray-50 p-4 md:p-8"><div className="mx-auto max-w-6xl">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl font-black text-green-800">Apna Dukan · Catalog Manager</h1><p className="text-gray-600">Products, Trending, Categories aur Banner Slider</p></div><a href="/admin" className="rounded-xl border bg-white px-4 py-3 font-bold">← Admin Dashboard</a></header>
    {error&&<p className="mt-4 rounded-xl bg-red-100 p-3 text-red-700">{error}</p>}{message&&<p className="mt-4 rounded-xl bg-green-100 p-3 text-green-800">{message}</p>}
    <section className="mt-6 rounded-2xl bg-white p-5 shadow"><h2 className="text-xl font-black">{editing?"Edit Catalog Item":"Add New Catalog Item"}</h2>
      <form onSubmit={save} className="mt-4 grid gap-3 md:grid-cols-2">
        <select className="rounded-xl border p-3" value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option value="product">Product</option><option value="category">Category</option><option value="banner">Banner Slide</option></select>
        <input className="rounded-xl border p-3" placeholder="Name / Title" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required/>
        {form.type==="product"&&<><input className="rounded-xl border p-3" placeholder="Category" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}/><input className="rounded-xl border p-3" type="number" min="0" placeholder="Selling Price" value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/><input className="rounded-xl border p-3" type="number" min="0" placeholder="MRP" value={form.mrp} onChange={e=>setForm({...form,mrp:e.target.value})}/><input className="rounded-xl border p-3" type="number" min="0" placeholder="Discount %" value={form.discount} onChange={e=>setForm({...form,discount:e.target.value})}/><input className="rounded-xl border p-3" type="number" min="0" placeholder="Stock" value={form.stock} onChange={e=>setForm({...form,stock:e.target.value})}/></>}
        <input className="rounded-xl border p-3 md:col-span-2" placeholder="Image URL (https://...)" value={form.image} onChange={e=>setForm({...form,image:e.target.value})}/>
        <textarea className="rounded-xl border p-3 md:col-span-2" placeholder="Description" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/>
        {form.type==="banner"&&<input className="rounded-xl border p-3 md:col-span-2" placeholder="Banner click link (e.g. /)" value={form.link} onChange={e=>setForm({...form,link:e.target.value})}/>}
        <input className="rounded-xl border p-3" type="number" placeholder="Display order (lower first)" value={form.sort} onChange={e=>setForm({...form,sort:e.target.value})}/>
        <label className="flex items-center gap-2 rounded-xl border p-3"><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/> Active / Website par show karein</label>
        {form.type==="product"&&<label className="flex items-center gap-2 rounded-xl border p-3"><input type="checkbox" checked={form.trending} onChange={e=>setForm({...form,trending:e.target.checked})}/> Trending Product</label>}
        <div className="flex gap-2 md:col-span-2"><button disabled={busy} className="rounded-xl bg-green-700 px-6 py-3 font-bold text-white">{busy?"Saving...":editing?"Update Item":"Add Item"}</button>{editing&&<button type="button" onClick={()=>{setEditing(null);setForm(empty);}} className="rounded-xl border px-5 py-3 font-bold">Cancel</button>}</div>
      </form>
    </section>
    <section className="mt-6 rounded-2xl bg-white p-5 shadow"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-black">Catalog Items ({shown.length})</h2><select className="rounded-lg border p-2" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option><option value="product">Products</option><option value="category">Categories</option><option value="banner">Banners</option></select></div>
      <div className="mt-4 space-y-3">{shown.map(item=><article key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-3">{item.data.image&&<img src={item.data.image} alt="" className="h-16 w-16 rounded-lg object-cover"/>}<div className="min-w-0 flex-1"><b>{item.data.name}</b><p className="text-sm text-gray-500">{item.type} · {item.type==="product"?"₹"+item.data.price+" · Stock "+item.data.stock:"Sort "+item.sort}</p><p className="text-xs text-gray-500">{item.active?"Active":"Hidden"}{item.data.trending?" · Trending":""}</p></div><div className="flex flex-wrap gap-2"><button onClick={()=>edit(item)} className="rounded-lg border px-3 py-2 text-sm font-bold">Edit</button><button onClick={()=>toggle(item,"active")} className="rounded-lg border px-3 py-2 text-sm font-bold">{item.data.active===false?"Enable":"Disable"}</button>{item.type==="product"&&<button onClick={()=>toggle(item,"trending")} className="rounded-lg bg-orange-100 px-3 py-2 text-sm font-bold text-orange-800">{item.data.trending?"Untrend":"Make Trending"}</button>}<button onClick={()=>remove(item.id)} className="rounded-lg bg-red-100 px-3 py-2 text-sm font-bold text-red-700">Delete</button></div></article>)}</div>
    </section>
  </div></main>;
}
