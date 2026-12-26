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
    const { data: orders, error } = await db.from("orders").select("id,created_at,items,total,total_amount,payment_method,payment_status,status,order_status,delivery_partner_id,maps_link,customer_name,phone,address,city,pincode").eq("user_id", data.user.id).order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return NextResponse.json({ orders: orders || [] });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not load orders" }, { status: 500 });
  }
}
