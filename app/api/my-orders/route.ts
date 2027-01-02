import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

export async function GET(req: NextRequest) {
  try {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error: authError } = await auth.auth.getUser(token);
    if (authError || !data.user) return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    const { data: orders, error } = await db.from("orders").select("id,created_at,items,total,total_amount,payment_method,payment_status,status,order_status,delivery_partner_id,delivery_partner_accepted_at,maps_link,customer_name,phone,address,city,pincode").eq("user_id", data.user.id).order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    const partnerIds = [...new Set((orders || []).map((order: any) => order.delivery_partner_id).filter(Boolean).map(String))];
    const { data: partners, error: partnerError } = partnerIds.length
      ? await db.from("delivery_partners").select("user_id,name,phone,active").in("user_id", partnerIds)
      : { data: [], error: null };
    if (partnerError) throw partnerError;
    const partnerMap = new Map((partners || []).map((partner: any) => [String(partner.user_id), partner]));
    const customerOrders = (orders || []).map((order: any) => {
      const partner: any = order.delivery_partner_id ? partnerMap.get(String(order.delivery_partner_id)) : null;
      return {
        ...order,
        delivery_partner_name: partner?.active ? partner.name : null,
        delivery_partner_phone: partner?.active ? partner.phone : null,
        items: (Array.isArray(order.items) ? order.items : []).filter((item: any) => item?.is_free_gift !== true && item?.product_id !== "free-gift"),
      };
    });
    return NextResponse.json({ orders: customerOrders });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not load orders" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error: authError } = await auth.auth.getUser(token);
    if (authError || !data.user) return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    const body = await req.json();
    const orderId = String(body.orderId || "").trim();
    if (!orderId) return NextResponse.json({ error: "Order ID required" }, { status: 400 });
    const { data: order, error: readError } = await db.from("orders")
      .select("id,user_id,order_status,status").eq("id", orderId).eq("user_id", data.user.id).maybeSingle();
    if (readError) throw readError;
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    const current = String(order.order_status || order.status || "pending").toLowerCase();
    if (!["pending", "placed"].includes(current)) {
      return NextResponse.json({ error: "Order ab cancel nahi ho sakta. Admin se sampark karein." }, { status: 409 });
    }
    const { data: updated, error } = await db.from("orders")
      .update({ order_status: "Cancelled" })
      .eq("id", orderId).eq("user_id", data.user.id)
      .in("order_status", ["pending", "placed"])
      .select("id,order_status,status").maybeSingle();
    if (error) throw error;
    if (!updated) return NextResponse.json({ error: "Order ki status badal chuki hai. Ab cancel nahi ho sakta; Admin se sampark karein." }, { status: 409 });
    return NextResponse.json({ order: updated });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Cancel order failed" }, { status: 500 });
  }
}
