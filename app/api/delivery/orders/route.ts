
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const allowedStatuses = [
  "Delivered",
];

type DeliveryPartner = { id: string; user_id: string; name: string; phone: string | null; active: boolean };
type PartnerResult = { partner: DeliveryPartner; status: 200 } | { error: string; status: number };

async function getDeliveryPartner(req: NextRequest): Promise<PartnerResult> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return { error: "Login required", status: 401 };

  const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !authData.user) return { error: "Invalid login session", status: 401 };

  const partnerSelect = "id, user_id, name, phone, active";
  const userId = authData.user.id;

  // First choice: exact authenticated profile link.
  const { data: byUser, error: userError } = await supabaseAdmin
    .from("delivery_partners").select(partnerSelect).eq("user_id", userId).maybeSingle();
  if (userError) return { error: userError.message, status: 500 };

  let partner: DeliveryPartner | null = byUser as DeliveryPartner | null;

  // Recover older Delivery Boy records by phone. Login always uses
  // <10-digit-phone>@delivery.apnadukan.local, but older accounts may have
  // phone values stored with +91, spaces, or other punctuation.
  if (!partner) {
    const normalizePhone = (value: unknown) => {
      const digits = String(value || "").replace(/\D/g, "");
      return digits.length >= 10 ? digits.slice(-10) : "";
    };
    const email = String(authData.user.email || "").toLowerCase();
    const emailLocal = email.split("@")[0] || "";
    const candidates = new Set([
      normalizePhone(emailLocal),
      normalizePhone(authData.user.user_metadata?.phone),
      normalizePhone(authData.user.user_metadata?.mobile),
      normalizePhone(authData.user.user_metadata?.mobile_number),
      normalizePhone(authData.user.phone),
    ].filter(p => /^[6-9]\d{9}$/.test(p)));

    if (candidates.size) {
      const { data: rows, error: rowsError } = await supabaseAdmin
        .from("delivery_partners").select(partnerSelect);
      if (rowsError) return { error: "Delivery account lookup failed: " + rowsError.message, status: 500 };
      const matches = (rows || []).filter((row: any) => candidates.has(normalizePhone(row.phone)));
      // Prefer an exact auth-user link if duplicate legacy phone rows exist.
      const exact = matches.find((row: any) => String(row.user_id) === userId);
      if (exact) partner = exact as DeliveryPartner;
      else if (matches.length === 1) partner = matches[0] as DeliveryPartner;
      else if (matches.length > 1) {
        return { error: "Is mobile number se multiple Delivery accounts mile. Admin mein duplicate Delivery Boy record check karein.", status: 409 };
      }
    }
  }

  if (!partner) {
    return { error: "Delivery account not found. Admin mein 8299398648 wale Delivery Boy ka phone aur login account link check karein.", status: 403 };
  }
  if (!partner.active) return { error: "Your delivery account is inactive", status: 403 };

  // Keep the existing linked profile ID: orders.delivery_partner_id references
  // profiles.id, and Admin assigns using delivery_partners.user_id.
  return { partner, status: 200 };
}

export async function GET(req: NextRequest) {
  try {
    const result = await getDeliveryPartner(req);

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    const { partner } = result;

    const { data: orders, error } = await supabaseAdmin
      .from("orders")
      .select("*")
      .in("delivery_partner_id", [...new Set([partner.user_id, partner.id].filter(Boolean))])
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ partner, orders: orders || [] });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Server error" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const result = await getDeliveryPartner(req);

    if (!("partner" in result)) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status }
      );
    }

    const { partner } = result;
    const body = await req.json();
    const orderId = body.orderId;
    const newStatus = body.status;
    const newPaymentStatus = body.payment_status;
    const newPaymentMethod = body.payment_method;

    if (!orderId) {
      return NextResponse.json({ error: "Order ID required" }, { status: 400 });
    }

    if (body.action === "cancel") {
      const { data: assignedOrder, error: cancelFindError } = await supabaseAdmin
        .from("orders")
        .select("id, order_status")
        .eq("id", orderId)
        .in("delivery_partner_id", [...new Set([partner.user_id, partner.id].filter(Boolean))])
        .maybeSingle();
      if (cancelFindError) return NextResponse.json({ error: cancelFindError.message }, { status: 500 });
      if (!assignedOrder) return NextResponse.json({ error: "Order not found or not assigned to you" }, { status: 404 });
      const currentStatus = String(assignedOrder.order_status || "").toLowerCase();
      if (!["pending", "accepted"].includes(currentStatus)) return NextResponse.json({ error: "Sirf Pending ya Accepted order cancel ho sakta hai. Delivered/Cancelled order nahi." }, { status: 409 });
      const { data: cancelResult, error: cancelError } = await supabaseAdmin.rpc("set_order_status_with_inventory", {
        p_order_id: String(orderId), p_new_status: "Cancelled"
      });
      if (cancelError) return NextResponse.json({ error: "Order cancel nahi hua: " + cancelError.message }, { status: 500 });
      if (cancelResult?.error) return NextResponse.json({ error: cancelResult.error }, { status: 409 });
      const { data: cancelledOrder, error: cancelledReadError } = await supabaseAdmin.from("orders").select("*").eq("id", orderId).single();
      if (cancelledReadError) return NextResponse.json({ error: cancelledReadError.message }, { status: 500 });
      return NextResponse.json({ message: "Order cancelled", order: cancelledOrder });
    }

    if (body.action === "accept") {
      const { data: assignedOrder, error: acceptFindError } = await supabaseAdmin
        .from("orders")
        .select("id, order_status, delivery_partner_accepted_at")
        .eq("id", orderId)
        .in("delivery_partner_id", [...new Set([partner.user_id, partner.id].filter(Boolean))])
        .maybeSingle();
      if (acceptFindError) return NextResponse.json({ error: acceptFindError.message }, { status: 500 });
      if (!assignedOrder) return NextResponse.json({ error: "Order not found or not assigned to you" }, { status: 404 });
      if (assignedOrder.delivery_partner_accepted_at) return NextResponse.json({ message: "Order pehle hi accept ho chuka hai." });
      if (!["pending", "accepted"].includes(String(assignedOrder.order_status || "").toLowerCase())) {
        return NextResponse.json({ error: "Yeh order ab accept nahi ho sakta." }, { status: 409 });
      }
      if (String(assignedOrder.order_status || "").toLowerCase() === "pending") {
        const { data: inventoryResult, error: inventoryError } = await supabaseAdmin.rpc("set_order_status_with_inventory", {
          p_order_id: String(orderId), p_new_status: "Accepted"
        });
        if (inventoryError) { const message=String(inventoryError.message||""); if (String((inventoryError as any).code||"")==="42883" || message.includes("set_order_status_with_inventory")) return NextResponse.json({ error: "Stock workflow SQL migration Supabase mein run nahi hui. Admin se 202612300001_inventory_stock_workflow.sql run karwayein." }, { status: 503 }); return NextResponse.json({ error: "Order accept nahi hua: " + message }, { status: 500 }); }
        if (inventoryResult?.error) return NextResponse.json({ error: inventoryResult.error }, { status: 409 });
      }
      const { data: acceptedOrder, error: acceptError } = await supabaseAdmin
        .from("orders")
        .update({ delivery_partner_accepted_at: new Date().toISOString() })
        .eq("id", orderId)
        .in("delivery_partner_id", [...new Set([partner.user_id, partner.id].filter(Boolean))])
        .is("delivery_partner_accepted_at", null)
        .select("*")
        .single();
      if (acceptError) return NextResponse.json({ error: acceptError.message }, { status: 500 });
      return NextResponse.json({ message: "Order accepted", order: acceptedOrder });
    }

    if (!allowedStatuses.includes(newStatus) &&
      !["paid", "pending"].includes(String(newPaymentStatus || "").toLowerCase())) {
      return NextResponse.json(
        { error: "Invalid order ID, order status or payment status" },
        { status: 400 }
      );
    }

    // Confirm that this order is assigned to the logged-in delivery partner.
    const { data: order, error: findError } = await supabaseAdmin
      .from("orders")
      .select("id, order_status, payment_status, delivery_partner_accepted_at")
      .eq("id", orderId)
      .in("delivery_partner_id", [...new Set([partner.user_id, partner.id].filter(Boolean))])
      .maybeSingle();

    if (findError || !order) {
      return NextResponse.json(
        { error: "Order not found or not assigned to you" },
        { status: 404 }
      );
    }

    if (newStatus === "Delivered") {
      if (String(order.order_status || "").toLowerCase() === "delivered") return NextResponse.json({ error: "Yeh order pehle hi Delivered mark ho chuka hai." }, { status: 409 });
      if (String(order.order_status || "").toLowerCase() !== "accepted") return NextResponse.json({ error: "Order ko pehle Admin accept kare." }, { status: 409 });
      if (!order.delivery_partner_accepted_at) return NextResponse.json({ error: "Pehle Accept Delivery button dabayein." }, { status: 409 });
      if (String(newPaymentStatus || "").toLowerCase() !== "paid" || !["COD","Online"].includes(String(newPaymentMethod || ""))) return NextResponse.json({ error: "COD ya Online payment confirm karein." }, { status: 400 });
      const { data: inventoryResult, error: inventoryError } = await supabaseAdmin.rpc("set_order_status_with_inventory", { p_order_id: String(orderId), p_new_status: "Delivered" });
      if (inventoryError) return NextResponse.json({ error: inventoryError.message }, { status: 500 });
      if (inventoryResult?.error) return NextResponse.json({ error: inventoryResult.error }, { status: 409 });
    }

    const updates: Record<string, string> = {};
    if (newStatus === "Delivered") updates.delivered_at = new Date().toISOString();
    if (String(newPaymentStatus || "").toLowerCase() === "paid") updates.payment_status = "paid";
    if (["COD","Online"].includes(String(newPaymentMethod || ""))) updates.payment_method = String(newPaymentMethod);

    let updatedOrder: any = null;
    if (Object.keys(updates).length) {
      const { data, error: updateError } = await supabaseAdmin
        .from("orders")
        .update(updates)
        .eq("id", orderId)
        .in("delivery_partner_id", [...new Set([partner.user_id, partner.id].filter(Boolean))])
        .select("*")
        .single();
      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }
      updatedOrder = data;
    } else {
      const { data, error: readError } = await supabaseAdmin
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .in("delivery_partner_id", [...new Set([partner.user_id, partner.id].filter(Boolean))])
        .single();
      if (readError) {
        return NextResponse.json({ error: readError.message }, { status: 500 });
      }
      updatedOrder = data;
    }

    return NextResponse.json({
      message: "Order status updated",
      order: updatedOrder,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Server error" },
      { status: 500 }
    );
  }
}
