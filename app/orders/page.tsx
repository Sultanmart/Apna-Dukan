"use client";

import BottomNav from "@/app/components/BottomNav";

import BackButton from "@/app/components/BackButton";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type OrderItem = { name: string; quantity: number; subtotal: number; price?: number; image?: string };
type Order = {
  id: string; created_at: string; items: OrderItem[]; total?: number; total_amount?: number;
  payment_method: string; payment_status: string; status: string; order_status: string;
  maps_link?: string; delivery_partner_id?: string | null; delivery_partner_name?: string | null; delivery_partner_phone?: string | null; delivery_partner_accepted_at?: string | null;
};
const money = (n: number) => "₹" + Number(n || 0).toLocaleString("en-IN");
const bill = (id: string) => "AD-" + id.replace(/-/g, "").slice(0, 10).toUpperCase();
const steps = ["Placed", "Accepted", "Delivered"];
const norm = (s?: string) => (s || "").toLowerCase().replace(/_/g, " ");

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let token = "";
    let refreshing = false;
    const refreshOrders = async () => {
      if (!token || refreshing) return;
      refreshing = true;
      try {
        const response = await fetch("/api/my-orders", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Orders load nahi ho paaye.");
        if (alive) {
          const incoming = Array.isArray(result.orders) ? result.orders as Order[] : [];
          setOrders(current => {
            const incomingIds = new Set(incoming.map(order => String(order.id)));
            const retained = current.filter(order => !incomingIds.has(String(order.id)));
            return [...incoming, ...retained].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          });
          setError("");
        }
      } finally { refreshing = false; }
    };
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        token = data.session?.access_token || "";
        if (!token) { window.location.href = "/login"; return; }
        await refreshOrders();
        channel = supabase.channel("customer-orders-live").on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
          void refreshOrders().catch(e => { if (alive) setError(e instanceof Error ? e.message : "Order refresh nahi hua."); });
        }).subscribe();
        timer = setInterval(() => {
          void refreshOrders().catch(e => { if (alive) setError(e instanceof Error ? e.message : "Order refresh nahi hua."); });
        }, 3000);
        const onFocus = () => { void refreshOrders().catch(e => { if (alive) setError(e instanceof Error ? e.message : "Order refresh nahi hua."); }); };
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onFocus);
        (window as any).__apnaCustomerOrdersFocus = onFocus;
      } catch (e) { if (alive) setError(e instanceof Error ? e.message : "Kuchh galat hua."); }
      finally { if (alive) setLoading(false); }
    })();
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
      const onFocus = (window as any).__apnaCustomerOrdersFocus;
      if (onFocus) window.removeEventListener("focus", onFocus);
      if (onFocus) document.removeEventListener("visibilitychange", onFocus);
      delete (window as any).__apnaCustomerOrdersFocus;
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  async function cancelOrder(o: Order) {
    if (!window.confirm("Kya aap is order ko cancel karna chahte hain?")) return;
    setCancelling(o.id); setError("");
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Login session expire ho gayi. Dobara login karein.");
      const response = await fetch("/api/my-orders", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ orderId: o.id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Order cancel nahi hua.");
      setOrders(current => current.map(item => item.id === o.id ? { ...item, order_status: "Cancelled", status: "Cancelled" } : item));
    } catch (e) { setError(e instanceof Error ? e.message : "Order cancel nahi hua."); }
    finally { setCancelling(null); }
  }

  function shareBill(o: Order) {
    const lines = (o.items || []).map(i => `${i.name} x ${i.quantity} = ${money(i.subtotal)}`).join("\n");
    const msg = `*Apna Dukan - Order Bill*\nBill: ${bill(o.id)}\nDate: ${new Date(o.created_at).toLocaleString("en-IN")}\n\n${lines}\n\nTotal: ${money(Number(o.total_amount ?? o.total))}\nOrder: ${o.order_status || o.status}\nPayment: ${o.payment_method} / ${o.payment_status}`;
    window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
  }

  return <main className="min-h-screen bg-gray-50 p-4 pb-24"><div className="mx-auto max-w-3xl">
    <BackButton fallback="/" />
    <header className="flex items-center justify-between gap-3"><div><h1 className="text-2xl font-black text-green-800">My Orders</h1><p className="text-sm text-gray-500">Aapke sabhi orders aur unki tracking</p></div><a href="/" className="rounded-lg bg-green-700 px-4 py-2 font-bold text-white">Shopping</a></header>
    {loading ? <p className="py-12 text-center">Orders load ho rahe hain...</p> : orders.length === 0 && error ? <p className="mt-5 rounded-xl bg-red-50 p-4 text-red-700">{error}</p> : orders.length === 0 ? <div className="mt-6 rounded-xl bg-white p-8 text-center">Abhi tak koi order nahi hai.<a href="/" className="mt-3 block font-bold text-green-700">Shopping shuru karein</a></div> : orders.map(o => {
      const status = o.order_status || o.status || "Placed";
      const current = steps.findIndex(s => norm(s) === norm(status));
      const cancelled = norm(status) === "cancelled";
      const total = Number(o.total_amount ?? o.total ?? 0);
      return <article key={o.id} className="mt-5 rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex flex-wrap justify-between gap-2"><div><p className="text-xs text-gray-500">Bill Number</p><b>{bill(o.id)}</b><p className="mt-1 text-xs text-gray-500">{new Date(o.created_at).toLocaleString("en-IN")}</p></div><b className="text-xl text-green-700">{money(total)}</b></div>
        <div className="mt-4 rounded-xl bg-gray-50 p-3"><p className="text-sm text-gray-500">Order Status</p><b className={cancelled ? "text-red-600" : "text-green-700"}>{status}</b>
          {!cancelled && <div className="mt-3 grid grid-cols-5 gap-1">{steps.map((s,i)=><div key={s} className="text-center"><div className={`mx-auto h-2 rounded-full ${current >= i ? "bg-green-600" : "bg-gray-200"}`}/><p className="mt-1 text-[9px] leading-tight text-gray-500">{s}</p></div>)}</div>}
        </div>
        <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm"><span>Payment: <b>{o.payment_method || "—"}</b></span><span className={norm(o.payment_status)==="paid" ? "font-bold text-green-700" : "font-bold text-orange-600"}>{o.payment_status || "Pending"}</span></div>
        {o.delivery_partner_name && o.delivery_partner_phone && !["delivered","cancelled"].includes(norm(status)) && <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-green-800">Your Delivery Partner</p><div className="mt-1 flex flex-wrap items-center justify-between gap-3"><div><p className="font-extrabold text-gray-900">{o.delivery_partner_name}</p><p className="text-sm text-gray-600">Apna Dukan Delivery Partner</p></div><a href={"tel:"+o.delivery_partner_phone} className="rounded-lg bg-green-700 px-4 py-2 font-bold text-white">Call · {o.delivery_partner_phone}</a></div><p className="mt-2 text-xs text-green-800">{o.delivery_partner_accepted_at ? "Delivery partner ne aapka order accept kar liya hai." : "Aapka order delivery partner ko assign kar diya gaya hai."}</p></div>}
        <button onClick={() => setExpanded(expanded === o.id ? null : o.id)} className="mt-4 w-full rounded-lg border p-3 text-left font-bold">{expanded === o.id ? "Hide Order Details ▲" : "View Items & Bill Details ▼"}</button>
        {expanded === o.id && <div className="mt-3 rounded-xl border p-3"><b>Ordered Items</b>{(o.items || []).map((i,n)=><div key={n} className="flex justify-between gap-3 border-b py-2 text-sm"><span>{i.name} × {i.quantity}</span><b>{money(i.subtotal)}</b></div>)}<div className="flex justify-between pt-3 font-black"><span>Total Amount</span><span>{money(total)}</span></div><button onClick={() => shareBill(o)} className="mt-3 w-full rounded-lg bg-green-700 p-3 font-bold text-white">Share Bill on WhatsApp</button></div>}
        {["pending","placed"].includes(norm(status)) && <button disabled={cancelling===o.id} onClick={()=>cancelOrder(o)} className="mt-3 mr-3 rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-600 disabled:opacity-50">{cancelling===o.id ? "Cancelling..." : "Cancel Order"}</button>}
        {o.maps_link && <a href={o.maps_link} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-bold text-blue-700 underline">View Delivery Location</a>}
      </article>;
    })}
  </div><BottomNav />
      </main>;
}
