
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
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "");

  if (!token) {
    return { error: "Login required", status: 401 };
  }

  const { data: authData, error: authError } =
    await supabaseAdmin.auth.getUser(token);

  if (authError || !authData.user) {
    return { error: "Invalid login session", status: 401 };
  }

  const partnerSelect = "id, user_id, name, phone, active";

  // Resolve the delivery account by the authenticated profile first.
  const { data: partnerByUser, error: userLookupError } = await supabaseAdmin
    .from("delivery_partners")
    .select(partnerSelect)
    .eq("user_id", authData.user.id)
    .maybeSingle();

  if (userLookupError) return { error: userLookupError.message, status: 500 };

  // Legacy accounts may have an old/missing user_id. Recover by the exact
  // delivery login phone, then relink the partner row to this authenticated
  // profile so future Admin assignments and Delivery lookups use one ID.
  let partner = partnerByUser;
  if (!partner) {
    const email = String(authData.user.email || "").toLowerCase();
    const emailMatch = email.match(/^([6-9]\d{9})@delivery\.apnadukan\.local$/);
    const metadataPhone = String(authData.user.user_metadata?.phone || "").replace(/\D/g, "");
    const loginPhone = emailMatch?.[1] || metadataPhone;
    if (loginPhone && /^[6-9]\d{9}$/.test(loginPhone)) {
      const { data: partnerByPhone, error: phoneLookupError } = await supabaseAdmin
        .from("delivery_partners")
        .select(partnerSelect)
        .eq("phone", loginPhone)
        .maybeSingle();
      if (phoneLookupError) return { error: phoneLookupError.message, status: 500 };
      if (partnerByPhone) {
        const oldUserId = partnerByPhone.user_id;
        const { data: relinked, error: relinkError } = await supabaseAdmin
          .from("delivery_partners")
          .update({ user_id: authData.user.id })
          .eq("id", partnerByPhone.id)
          .select(partnerSelect)
          .single();
        if (relinkError) return { error: "Delivery account mila, lekin profile link repair nahi hua: " + relinkError.message, status: 500 };
        partner = relinked;
        if (oldUserId && oldUserId !== authData.user.id) {
          // Preserve any orders previously assigned to this partner's stale ID.
          const { error: reassignmentError } = await supabaseAdmin
            .from("orders")
            .update({ delivery_partner_id: authData.user.id })
            .eq("delivery_partner_id", oldUserId);
          if (reassignmentError) return { error: "Delivery profile repair hua, lekin purane orders relink nahi hue: " + reassignmentError.message, status: 500 };
        }
      }
    }
  }

  if (!partner) {
    const email = String(authData.user.email || "").toLowerCase();
    const emailMatch = email.match(/^([6-9]\d{9})@delivery\.apnadukan\.local$/);
    const metadataPhone = String(authData.user.user_metadata?.phone || "").replace(/\D/g, "");
    const loginPhone = emailMatch?.[1] || metadataPhone;

    if (loginPhone && /^[6-9]\d{9}$/.test(loginPhone)) {
      const { data: partnerByPhone, error: phoneLookupError } = await supabaseAdmin
        .from("delivery_partners")
        .select(partnerSelect)
        .eq("phone", loginPhone)
        .maybeSingle();

      if (phoneLookupError) {
        return { error: phoneLookupError.message, status: 500 };
      }
      partner = partnerByPhone;
    }
  }

  if (!partner) {
    return { error: "Delivery account not found. Admin se is mobile number ka delivery account verify karwayein.", status: 403 };
  }

  if (!partner.active) {
    return { error: "Your delivery account is inactive", status: 403 };
  }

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
