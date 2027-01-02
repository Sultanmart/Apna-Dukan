import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminEmail = (process.env.ADMIN_EMAIL || "ashuraza456@gmail.com").toLowerCase();
const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

async function authorized(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
  if (!token) return false;
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  return !error && data.user?.email?.toLowerCase() === adminEmail;
}

export async function GET(req: NextRequest) {
  if (!(await authorized(req))) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  const { data: movements, error } = await db
    .from("inventory_movements")
    .select("id,order_id,product_id,product_name,movement_type,quantity,stock_before,stock_after,note,created_at")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ movements: movements || [] });
}

export async function POST(req: NextRequest) {
  if (!(await authorized(req))) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  try {
    const body = await req.json();
    const productId = String(body.product_id || "").trim();
    const delta = Number(body.delta);
    const note = String(body.note || "Manual stock update").trim().slice(0, 160);
    if (!productId) return NextResponse.json({ error: "Product ID required" }, { status: 400 });
    if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 100000) return NextResponse.json({ error: "Valid stock quantity change required" }, { status: 400 });
    const { data, error } = await db.rpc("admin_adjust_product_stock", {
      p_product_id: productId,
      p_delta: delta,
      p_note: note || "Manual stock update",
    });
    if (error) throw error;
    if (data?.error) return NextResponse.json({ error: data.error }, { status: 409 });
    return NextResponse.json({ success: true, result: data });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Stock update failed" }, { status: 500 });
  }
}
