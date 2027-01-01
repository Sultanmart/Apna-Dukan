
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const allowedStatuses = [
  "Accepted",
  "Picked Up",
  "Out for Delivery",
  "Delivered",
];

type DeliveryPartner = { id: string; user_id: string; name: string; phone: string | null; active: boolean };
type PartnerResult = { partner: DeliveryPartner; status: 200 } | { error: string; status: number };

async function getDeliveryPartner(req: NextRequest): Promise<PartnerResult> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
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

  // Legacy recovery: compare normalized phone numbers, because older rows may
  // contain +91, spaces, or punctuation while the login email stores 10 digits.
  if (!partner) {
    const email = String(authData.user.email || "").toLowerCase();
    const emailPhone = email.match(/^([6-9]\\d{9})@delivery\\.apnadukan\\.local$/)?.[1] || "";
    const metadataPhone = String(authData.user.user_metadata?.phone || "").replace(/\\D/g, "");
    const authPhone = String(authData.user.phone || "").replace(/\\D/g, "");
    const candidates = new Set([emailPhone, metadataPhone.slice(-10), authPhone.slice(-10)].filter(p => /^[6-9]\\d{9}$/.test(p)));

    if (candidates.size) {
      const { data: rows, error: rowsError } = await supabaseAdmin
        .from("delivery_partners").select(partnerSelect);
      if (rowsError) return { error: rowsError.message, status: 500 };
      const matches = (rows || []).filter((row: any) => {
        const normalized = String(row.phone || "").replace(/\\D/g, "").slice(-10);
        return candidates.has(normalized);
      });
      if (matches.length > 1) {
        return { error: "Is mobile number se multiple Delivery accounts mile. Admin mein duplicate Delivery Boy record check karein.", status: 409 };
      }
      if (matches.length === 1) partner = matches[0] as DeliveryPartner;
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
      .eq("delivery_partner_id", partner.user_id)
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

    if (!orderId || (!allowedStatuses.includes(newStatus) &&
      !["paid", "pending"].includes(String(newPaymentStatus || "").toLowerCase()))) {
      return NextResponse.json(
        { error: "Invalid order ID, order status or payment status" },
        { status: 400 }
      );
    }

    // Confirm that this order is assigned to the logged-in delivery partner.
    const { data: order, error: findError } = await supabaseAdmin
      .from("orders")
      .select("id, order_status")
      .eq("id", orderId)
      .eq("delivery_partner_id", partner.user_id)
      .maybeSingle();

    if (findError || !order) {
      return NextResponse.json(
        { error: "Order not found or not assigned to you" },
        { status: 404 }
      );
    }

    if (allowedStatuses.includes(newStatus)) {
      const statusOrder = ["Accepted", "Picked Up", "Out for Delivery", "Delivered"];
      const normalizeStatus = (value: unknown) => String(value || "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
      const currentIndex = statusOrder.findIndex(s => normalizeStatus(s) === normalizeStatus(order.order_status));
      const requestedIndex = statusOrder.findIndex(s => normalizeStatus(s) === normalizeStatus(newStatus));

      // Delivery progress is one-way: completed/current steps cannot be clicked again,
      // and future steps cannot be skipped.
      if (requestedIndex !== currentIndex + 1) {
        return NextResponse.json(
          { error: currentIndex >= requestedIndex
              ? "Yeh status pehle hi complete ho chuka hai."
              : "Pehle pichhla delivery step complete karein." },
          { status: 409 }
        );
      }

      const { data: inventoryResult, error: inventoryError } = await supabaseAdmin.rpc(
        "set_order_status_with_inventory",
        { p_order_id: String(orderId), p_new_status: newStatus }
      );
      if (inventoryError) {
        return NextResponse.json({ error: inventoryError.message }, { status: 500 });
      }
      if (inventoryResult?.error) {
        return NextResponse.json({ error: inventoryResult.error }, { status: 409 });
      }
    }

    const updates: Record<string, string> = {};
    if (["paid", "pending"].includes(String(newPaymentStatus || "").toLowerCase())) {
      updates.payment_status = String(newPaymentStatus).toLowerCase();
    }

    let updatedOrder: any = null;
    if (Object.keys(updates).length) {
      const { data, error: updateError } = await supabaseAdmin
        .from("orders")
        .update(updates)
        .eq("id", orderId)
        .eq("delivery_partner_id", partner.user_id)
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
        .eq("delivery_partner_id", partner.user_id)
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
