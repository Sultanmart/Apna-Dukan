import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminEmail = (process.env.ADMIN_EMAIL || "ashuraza456@gmail.com").toLowerCase();
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function isAdmin(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  return !error && data.user?.email?.toLowerCase() === adminEmail;
}
export async function GET(req: NextRequest) {
  if (!(await isAdmin(req))) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  const { data, error } = await db.from("orders").select("*").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const { data: partners, error: partnerError } = await db.from("delivery_partners").select("id,user_id,name,phone,active").eq("active", true).order("name");
  if (partnerError) return NextResponse.json({ error: partnerError.message }, { status: 500 });
  const partnerByProfileId = new Map((partners || []).filter((p:any)=>p.user_id).map((p:any)=>[String(p.user_id),p]));
  const orders = (data || []).map((order:any)=>{const partner=order.delivery_partner_id?partnerByProfileId.get(String(order.delivery_partner_id)):null;return {...order,delivery_partner_name:partner?.name||null,delivery_partner_phone:partner?.phone||null};});
  return NextResponse.json({ orders, partners: (partners || []).map((p:any)=>({...p,assignment_id:p.user_id})) });
}
export async function PATCH(req: NextRequest) {
  if (!(await isAdmin(req))) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  try {
    const body = await req.json();
    const id = String(body.orderId || "");
    if (!id) return NextResponse.json({ error: "Order ID required" }, { status: 400 });
    const updates: Record<string, unknown> = {};
    const allowedStatuses = ["pending", "Accepted", "Delivered", "Cancelled"];
    if (typeof body.order_status === "string") {
      if (!allowedStatuses.includes(body.order_status)) return NextResponse.json({ error: "Invalid order status" }, { status: 400 });
      // Delivered must be confirmed by the assigned delivery partner after they accept the order.
      // Admin can accept or cancel, but cannot bypass the delivery/payment confirmation flow.
      if (body.order_status === "Delivered") {
        return NextResponse.json({ error: "Order ko Delivered sirf assigned Delivery Boy hi COD/Online payment confirm karke mark kar sakta hai." }, { status: 403 });
      }
      if (body.order_status === "Cancelled") {
        const { data: currentOrder, error: currentOrderError } = await db
          .from("orders").select("order_status").eq("id", id).maybeSingle();
        if (currentOrderError) throw currentOrderError;
        if (String(currentOrder?.order_status || "").toLowerCase() === "delivered") {
          return NextResponse.json({ error: "Delivered order ko cancel nahi kar sakte. Stock dobara add nahi kiya gaya." }, { status: 409 });
        }
      }
      // Inventory deduction/restoration and order status update run atomically in PostgreSQL.
      const { data: inventoryResult, error: inventoryError } = await db.rpc("set_order_status_with_inventory", {
        p_order_id: id,
        p_new_status: body.order_status,
      });
      if (inventoryError) { const message=String(inventoryError.message||""); if (String((inventoryError as any).code||"")==="42883" || message.includes("set_order_status_with_inventory")) return NextResponse.json({ error: "Stock workflow SQL migration Supabase mein run nahi hui. Pehle 202612300001_inventory_stock_workflow.sql run karein." }, { status: 503 }); throw inventoryError; }
      if (inventoryResult?.error) {
        return NextResponse.json({ error: inventoryResult.error }, { status: 409 });
      }
      // Keep legacy constrained `status` column unchanged; UI reads order_status first.
    }
    if (typeof body.payment_method === "string") { if (!["COD","Online"].includes(body.payment_method)) return NextResponse.json({ error: "Invalid payment method" }, { status: 400 }); updates.payment_method = body.payment_method; }
    if (typeof body.payment_status === "string") {
      if (!["pending", "paid", "failed"].includes(body.payment_status.toLowerCase())) return NextResponse.json({ error: "Invalid payment status" }, { status: 400 });
      updates.payment_status = body.payment_status.toLowerCase();
    }
    if (body.delivery_partner_id === null || typeof body.delivery_partner_id === "string") {
      if (typeof body.delivery_partner_id === "string") {
        const requestedPartnerId = body.delivery_partner_id.trim();
        if (!requestedPartnerId) return NextResponse.json({ error: "Delivery Partner ID is empty" }, { status: 400 });
        const { data: partner, error: partnerError } = await db
          .from("delivery_partners")
          .select("id, user_id, active")
          .eq("user_id", requestedPartnerId)
          .maybeSingle();
        if (partnerError) throw partnerError;
        if (!partner) return NextResponse.json({ error: "Selected Delivery Boy database mein nahi mila. Delivery Boy list refresh karke dobara assign karein." }, { status: 400 });
        if (!partner.active) return NextResponse.json({ error: "Yeh Delivery Boy inactive hai. Active Delivery Boy select karein." }, { status: 400 });
        // orders.delivery_partner_id has a foreign key to profiles.id.
        // delivery_partners.user_id is the linked profiles/auth user ID.
        updates.delivery_partner_id = partner.user_id;
      } else {
        updates.delivery_partner_id = null;
      }
    }
    if (!Object.keys(updates).length && typeof body.order_status !== "string") {
      return NextResponse.json({ error: "No updates supplied" }, { status: 400 });
    }
    if (Object.keys(updates).length) {
      const { data, error } = await db.from("orders").update(updates).eq("id", id).select("*").single();
      if (error) throw error;
      return NextResponse.json({ order: data });
    }
    const { data, error } = await db.from("orders").select("*").eq("id", id).single();
    if (error) throw error;
    return NextResponse.json({ order: data });
  } catch (e) {
    const detail = e && typeof e === "object" ? e as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown } : null;
    return NextResponse.json({ error: String(detail?.message || (e instanceof Error ? e.message : e) || "Update failed"), code: detail?.code || null, details: detail?.details || null, hint: detail?.hint || null }, { status: 500 });
  }
}