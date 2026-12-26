"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Order = {
  id: string; created_at: string; items: { name: string; quantity: number; subtotal: number }[];
  total: number; total_amount: number; payment_method: string; payment_status: string;
  status: string; order_status: string; maps_link?: string;
};
const money = (n: number) => "₹" + Number(n || 0).toLocaleString("en-IN");
const bill = (id: string) => "AD-" + id.replace(/-/g, "").slice(0, 10).toUpperCase();

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) { window.location.href = "/login"; return; }
        const r = await fetch("/api/my-orders", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Orders load nahi hue");
        if (alive) setOrders(d.orders || []);
      } catch (e) { if (alive) setError(e instanceof Error ? e.message : "Error"); }
      finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, []);
  return <main className="min-h-screen bg-gray-50 p-4"><div className="mx-auto max-w-3xl">
    <header className="flex items-center justify-between"><h1 className="text-2xl font-black text-green-800">My Orders</h1><a href="/" className="font-bold text-green-700">Shopping</a></header>
    {loading ? <p className="py-12 text-center">Orders लोड हो रहे हैं...</p> : error ? <p className="mt-5 rounded-xl bg-red-50 p-4 text-red-700">{error}</p> : orders.length === 0 ? <div className="mt-6 rounded-xl bg-white p-8 text-center">अभी कोई Order नहीं है।<a href="/" className="mt-3 block font-bold text-green-700">Shopping शुरू करें</a></div> : orders.map(o => <article key={o.id} className="mt-5 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex flex-wrap justify-between gap-2"><div><b>{bill(o.id)}</b><p className="text-xs text-gray-500">{new Date(o.created_at).toLocaleString("en-IN")}</p></div><b className="text-green-700">{money(Number(o.total_amount ?? o.total))}</b></div>
      <p className="mt-3">Order Status: <b>{o.order_status || o.status || "Pending"}</b></p><p>Payment: <b>{o.payment_method} · {o.payment_status || "pending"}</b></p>
      <div className="mt-3 rounded-lg bg-gray-50 p-3"><b>Items</b>{(o.items || []).map((i,n)=><p key={n} className="text-sm">{i.name} × {i.quantity} — {money(i.subtotal)}</p>)}</div>
      {o.maps_link && <a href={o.maps_link} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-bold text-blue-700 underline">Delivery Location</a>}
    </article>)}
  </div></main>;
}
