import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminEmail = (process.env.ADMIN_EMAIL || "ashuraza456@gmail.com").toLowerCase();
const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

async function authorized(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  return !error && data.user?.email?.toLowerCase() === adminEmail;
}
export async function GET(req: NextRequest) {
  if (!(await authorized(req))) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  const { data, error } = await db.from("catalog_items").select("*").order("sort").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ items: (data || []).map((row: any) => row.data?._system_key === "gift_offer" ? { ...row, type: "promotion" } : row) });
}
export async function POST(req: NextRequest) {
  if (!(await authorized(req))) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  try {
    const b = await req.json();
    const type = String(b.type || "");
    const name = String(b.name || "").trim();
    if (!["product", "category", "banner", "promotion"].includes(type)) return NextResponse.json({ error: "Invalid item type" }, { status: 400 });
    if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });
    const payload = {
      ...b,
      type,
      name,
      category: String(b.category || ""),
      price: Number(b.price || 0),
      mrp: Number(b.mrp || 0),
      discount: Number(b.discount || 0),
      image: String(b.image || ""),
      description: String(b.description || ""),
      stock: Number(b.stock || 0),
      unit: String(b.unit || "piece"),
      sku: String(b.sku || ""),
      barcode: String(b.barcode || ""),
      low_stock_limit: Number(b.low_stock_limit ?? 5),
      active: b.active !== false,
      trending: b.trending === true,
      sort: Number(b.sort || 999),
      link: String(b.link || ""),
    };
    const isGiftOffer = type === "promotion";
    if (isGiftOffer) payload._system_key = "gift_offer";
    const { data, error } = await db.from("catalog_items").insert({ type: isGiftOffer ? "banner" : type, data: payload, active: isGiftOffer ? false : payload.active, sort: payload.sort }).select("*").single();
    if (error) throw error;
    return NextResponse.json({ item: data?._system_key === "gift_offer" ? { ...data, type: "promotion" } : data }, { status: 201 });
  } catch (e: any) { return NextResponse.json({ error: e instanceof Error ? e.message : "Create failed", code: e?.code, details: e?.details, hint: e?.hint }, { status: 500 }); }
}
export async function PATCH(req: NextRequest) {
  if (!(await authorized(req))) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  try {
    const b = await req.json();
    if (!b.id || !b.data || typeof b.data !== "object") return NextResponse.json({ error: "ID and data are required" }, { status: 400 });
    const isGiftOffer = b.data?._system_key === "gift_offer" || b.data?.type === "promotion";
    const storedData = isGiftOffer ? { ...b.data, _system_key: "gift_offer" } : b.data;
    const { data, error } = await db.from("catalog_items").update({ data: storedData, active: isGiftOffer ? false : b.data.active !== false, sort: Number(b.data.sort || 999), updated_at: new Date().toISOString() }).eq("id", b.id).select("*").single();
    if (error) throw error;
    return NextResponse.json({ item: data?._system_key === "gift_offer" ? { ...data, type: "promotion" } : data });
  } catch (e: any) { return NextResponse.json({ error: e instanceof Error ? e.message : "Update failed", code: e?.code, details: e?.details, hint: e?.hint }, { status: 500 }); }
}
export async function DELETE(req: NextRequest) {
  if (!(await authorized(req))) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });
  const { error } = await db.from("catalog_items").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
