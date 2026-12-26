"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const ADMIN_EMAIL = "ashuraza456@gmail.com";

type Order = {
  id: string;
  customer_name: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  pincode: string | null;
  items: any;
  total_amount: number | null;
  total: number | null;
  payment_method: string | null;
  payment_status: string | null;
  status: string | null;
  order_status: string | null;
  created_at: string;
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user || auth.user.email?.toLowerCase() !== ADMIN_EMAIL) {
        window.location.href = "/admin";
        return;
      }
      const { data, error } = await supabase
        .from("orders")
        .select("id,customer_name,phone,address,city,pincode,items,total_amount,total,payment_method,payment_status,status,order_status,created_at")
        .order("created_at", { ascending: false });
      if (error) setError(error.message);
      else setOrders((data || []) as Order[]);
      setLoading(false);
    }
    load();
  }, []);

  return (
    <main className="min-h-screen bg-gray-100 p-4 md:p-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h1 className="text-2xl font-black text-green-800">Apna Dukan — Orders & Bills</h1><p className="text-sm text-gray-500">Admin order register</p></div>
          <a href="/admin" className="rounded-xl border bg-white px-4 py-2 font-bold">← Admin Dashboard</a>
        </div>
        {loading && <p className="mt-6 rounded-xl bg-white p-5">Orders load ho rahe hain...</p>}
        {error && <p className="mt-6 rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
        {!loading && !error && orders.length === 0 && <p className="mt-6 rounded-xl bg-white p-5">Abhi koi order nahi hai.</p>}
        <div className="mt-5 space-y-4">
          {orders.map((o) => {
            const bill = "AD-" + o.id.replace(/-/g, "").slice(0, 10).toUpperCase();
            const amount = Number(o.total_amount ?? o.total ?? 0);
            const items = Array.isArray(o.items) ? o.items : [];
            return <section key={o.id} className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="flex flex-wrap justify-between gap-3">
                <div><p className="text-xs text-gray-500">Bill Number</p><h2 className="text-xl font-black text-green-800">{bill}</h2><p className="text-xs text-gray-400">Order ID: {o.id}</p></div>
                <div className="text-right"><p className="text-2xl font-black">₹{amount.toFixed(2)}</p><p className="text-sm">Payment: {o.payment_method || "—"} / {o.payment_status || "pending"}</p><p className="text-sm">Order: {o.order_status || o.status || "pending"}</p></div>
              </div>
              <div className="mt-4 grid gap-2 border-t pt-3 text-sm md:grid-cols-2">
                <p><b>Customer:</b> {o.customer_name || "—"} ({o.phone || "—"})</p><p><b>Date:</b> {new Date(o.created_at).toLocaleString("en-IN")}</p>
                <p className="md:col-span-2"><b>Address:</b> {[o.address,o.city,o.pincode].filter(Boolean).join(", ") || "—"}</p>
              </div>
              <div className="mt-3 rounded-xl bg-gray-50 p-3"><b>Items</b>{items.map((it:any,i:number)=><div key={i} className="flex justify-between gap-3 border-b py-2 text-sm last:border-0"><span>{it.name} × {it.quantity}</span><b>₹{Number(it.subtotal ?? Number(it.price||0)*Number(it.quantity||0)).toFixed(2)}</b></div>)}</div>
            </section>;
          })}
        </div>
      </div>
    </main>
  );
}
