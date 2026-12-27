import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

function parseCSV(csv: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (ch === '"' && quoted && csv[i + 1] === '"') { cell += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) { row.push(cell.trim()); cell = ""; }
    else if ((ch === "\n" || ch === "\r") && !quoted) {
      if (ch === "\r" && csv[i + 1] === "\n") i++;
      row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); return rows;
}

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ error: "Login required" }, { status: 401 });
    const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await auth.auth.getUser(token);
    if (authError || !authData.user) return NextResponse.json({ error: "Invalid login session" }, { status: 401 });

    const body = await req.json();
    const name = String(body.customer_name || "").trim();
    const phone = String(body.phone || "").replace(/\D/g, "");
    const address = String(body.address || "").trim();
    const city = String(body.city || "").trim();
    const pincode = String(body.pincode || "").trim();
    const method = String(body.payment_method || "");
    if (!name || !/^[6-9]\d{9}$/.test(phone) || !address || !city || !/^\d{6}$/.test(pincode))
      return NextResponse.json({ error: "Customer details सही भरें।" }, { status: 400 });
    if (!["UPI", "COD"].includes(method)) return NextResponse.json({ error: "Invalid payment method" }, { status: 400 });
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100)
      return NextResponse.json({ error: "Cart खाली है या गलत है।" }, { status: 400 });

    // Load both the legacy Google Sheet catalog and admin-managed Supabase catalog.
    const products = new Map<string, Record<string, any>>();
    const sheetUrl = process.env.GOOGLE_SHEET_CSV_URL;
    if (sheetUrl) {
      const sheetResponse = await fetch(sheetUrl, { cache: "no-store" });
      if (!sheetResponse.ok) throw new Error("Product catalog उपलब्ध नहीं है।");
      const rows = parseCSV(await sheetResponse.text());
      const headers = (rows[0] || []).map(x => x.toLowerCase());
      const catalog = rows.slice(1).map(row => Object.fromEntries(headers.map((h, i) => [h, row[i] || ""])));
      for (const p of catalog.filter(p => p.type?.toLowerCase() === "product")) {
        products.set(String(p.id), p);
      }
    }
    const { data: managed, error: managedError } = await db
      .from("catalog_items")
      .select("id,type,data,active")
      .eq("type", "product")
      .eq("active", true);
    if (managedError) throw managedError;
    for (const row of managed || []) {
      products.set(String(row.id), {
        ...(row.data || {}),
        id: String(row.id),
        type: "product",
        active: row.active ? "true" : "false",
      });
    }
    if (products.size === 0) throw new Error("Product catalog खाली है।");
    const safeItems = [];
    let subtotal = 0;
    for (const item of body.items) {
      const product = products.get(String(item.product_id));
      const qty = Number(item.quantity);
      if (!product || !["true", "yes", "1"].includes(String(product.active).toLowerCase()) ||
          !Number.isInteger(qty) || qty < 1 || qty > 99 || qty > Number(product.stock))
        return NextResponse.json({ error: "किसी सामान का Stock उपलब्ध नहीं है। Cart refresh करें।" }, { status: 409 });
      const price = Number(product.price);
      if (!Number.isFinite(price) || price < 0) throw new Error("Invalid catalog price");
      const line = price * qty; subtotal += line;
      safeItems.push({ product_id: String(product.id), name: String(product.name), category: String(product.category || ""),
        image: String(product.image || ""), price, mrp: Number(product.mrp || price), quantity: qty, subtotal: line });
    }
    const { data: order, error } = await db.from("orders").insert({
      user_id: authData.user.id, customer_id: authData.user.id, customer_name: name, phone,
      address, city, pincode, latitude: typeof body.latitude === "number" && Number.isFinite(body.latitude) ? body.latitude : null,
      longitude: typeof body.longitude === "number" && Number.isFinite(body.longitude) ? body.longitude : null,
      maps_link: String(body.maps_link || ""), items: safeItems, subtotal, delivery_charge: 0,
      total_amount: subtotal, total: subtotal, payment_method: method, payment_status: "pending",
      status: "pending", order_status: "pending",
    }).select("id").single();
    if (error) throw error;
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    console.error("Create order error:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Order create failed" }, { status: 500 });
  }
}
