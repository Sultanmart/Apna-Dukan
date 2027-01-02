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
    if (!name || name.length > 100 || !/^[6-9]\d{9}$/.test(phone) ||
        !address || address.length > 500 || !city || city.length > 100 ||
        !/^\d{6}$/.test(pincode))
      return NextResponse.json({ error: "Customer details सही भरें।" }, { status: 400 });
    if (!["UPI", "COD"].includes(method)) return NextResponse.json({ error: "Invalid payment method" }, { status: 400 });
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100)
      return NextResponse.json({ error: "Cart खाली है या गलत है।" }, { status: 400 });

    // Load both the legacy Google Sheet catalog and admin-managed Supabase catalog.
    const products = new Map<string, Record<string, any>>();
    const sheetUrl = process.env.GOOGLE_SHEET_CSV_URL;
    if (sheetUrl) {
      try {
        const sheetResponse = await fetch(sheetUrl, { cache: "no-store" });
        if (!sheetResponse.ok) throw new Error("Google Sheet response not OK");
        const csv = await sheetResponse.text();
        if (csv.includes("<html") || csv.includes("<!DOCTYPE")) throw new Error("Google Sheet CSV format invalid");
        const rows = parseCSV(csv);
        const headers = (rows[0] || []).map(x => x.toLowerCase());
        const catalog = rows.slice(1).map(row => Object.fromEntries(headers.map((h, i) => [h, row[i] || ""])));
        for (const p of catalog.filter(p => p.type?.toLowerCase() === "product")) {
          const key = String(p.id || p.sku || p.name || "").trim();
          if (key) products.set(key, p);
        }
      } catch (sheetError) {
        // Sheet is optional; Admin/Supabase products remain orderable if it is down.
        console.warn("Google Sheet unavailable during checkout:", sheetError);
      }
    }
    const { data: managed, error: managedError } = await db
      .from("catalog_items")
      .select("id,type,data,active")
      .eq("type", "product");
    if (managedError) throw managedError;

    // Use catalog_items as the canonical inventory source. Keep Sheet IDs/SKUs
    // as aliases, but persist the real catalog row ID into every new order item.
    for (const row of managed || []) {
      const managedProduct = {
        ...(row.data || {}),
        id: String(row.id),
        type: "product",
        active: row.active ? "true" : "false",
      };
      products.set(String(row.id), managedProduct);
      const externalId = String(row.data?.external_id || row.data?.sku || "").trim();
      if (externalId) products.set(externalId, managedProduct);
    }

    for (const [sheetKey, sheetProduct] of [...products.entries()]) {
      if (sheetProduct.type !== "product" || !sheetKey) continue;
      const matchingManaged = (managed || []).find((row: any) =>
        String(row.id) === sheetKey ||
        String(row.data?.external_id || "") === sheetKey ||
        (sheetProduct.sku && String(row.data?.sku || "") === String(sheetProduct.sku))
      );
      if (matchingManaged) {
        products.set(sheetKey, {
          ...(matchingManaged.data || {}),
          id: String(matchingManaged.id),
          type: "product",
          active: matchingManaged.active ? "true" : "false",
        });
        continue;
      }

      const externalId = String(sheetProduct.id || sheetProduct.sku || sheetKey).trim();
      const { data: created, error: createError } = await db
        .from("catalog_items")
        .insert({
          type: "product",
          active: ["true", "yes", "1"].includes(String(sheetProduct.active).toLowerCase()),
          sort: Number(sheetProduct.sort || 999),
          data: { ...sheetProduct, external_id: externalId, sku: String(sheetProduct.sku || externalId) },
        })
        .select("id,type,data,active")
        .single();
      if (createError) throw createError;
      const syncedProduct = {
        ...(created.data || {}),
        id: String(created.id),
        type: "product",
        active: created.active ? "true" : "false",
      };
      products.set(sheetKey, syncedProduct);
      products.set(externalId, syncedProduct);
    }
    if (products.size === 0) throw new Error("Product catalog खाली है।");
    const safeItems = [];
    const seenProductIds = new Set<string>();
    let subtotal = 0;
    for (const item of body.items) {
      const requestedId = String(item.product_id || "").trim();
      if (!requestedId || seenProductIds.has(requestedId)) {
        return NextResponse.json({ error: "Cart में duplicate या invalid product है। Cart refresh करें।" }, { status: 400 });
      }
      seenProductIds.add(requestedId);
      const product = products.get(requestedId);
      const qty = Number(item.quantity);
      const stock = Number(product?.stock);
      const maxQuantity = ["gram", "ml"].includes(String(product?.unit || "").toLowerCase()) ? 99999 : 99;
      if (!product || !["true", "yes", "1"].includes(String(product.active).toLowerCase()) ||
          !Number.isFinite(qty) || qty <= 0 || qty > maxQuantity || Math.round(qty * 1000) !== qty * 1000 ||
          !Number.isFinite(stock) || stock < qty)
        return NextResponse.json({ error: "किसी सामान का Stock उपलब्ध नहीं है। Cart refresh करें।" }, { status: 409 });
      const price = Number(product.price);
      if (!Number.isFinite(price) || price < 0 || !Number.isFinite(price * qty))
        throw new Error("Invalid catalog price");
      const rawMrp = Number(product.mrp || price);
      const mrp = Number.isFinite(rawMrp) && rawMrp >= price ? rawMrp : price;
      const line = Math.round(price * qty * 100) / 100;
      subtotal = Math.round((subtotal + line) * 100) / 100;
      safeItems.push({ product_id: String(product.id || requestedId), name: String(product.name || "Product"), category: String(product.category || ""),
        image: String(product.image || ""), price, mrp, quantity: qty, unit: String(product.unit || "piece"), subtotal: line });
    }
    const { data: promotionRows, error: promotionError } = await db
      .from("catalog_items").select("data,active").eq("type", "banner").limit(100);
    if (promotionError) throw promotionError;
    const promotionRow = promotionRows?.find((row: any) => row.data?._system_key === "gift_offer");
    // Gift offer is a free physical item, never wallet credit or a cash discount.
    // The gift_offer system row intentionally has active=false; data.enabled is authoritative,
    // matching the public catalog API. Missing settings must fail closed (no automatic offer).
    const promotion = promotionRow
      ? { ...promotionRow.data, enabled: promotionRow.data?.enabled === true }
      : { enabled: false, min_order: 500, max_gift_value: 10, gifts: [] };
    const threshold = Number(promotion?.min_order ?? 500);
    const maxGiftValue = Number(promotion?.max_gift_value ?? 10);
    if (promotion?.enabled === true && Number.isFinite(threshold) && threshold >= 0 &&
        Number.isFinite(maxGiftValue) && maxGiftValue >= 0 && subtotal >= threshold &&
        Array.isArray(promotion.gifts)) {
      const selectedEntry = String(promotion.selected_gift || "").trim();
      const selectedGift = promotion.gifts
        .filter((entry: any) => String(entry).trim() === selectedEntry)
        .map((entry: any) => {
          const [giftName, rawValue] = String(entry).split("|");
          return { name: String(giftName || "").trim(), value: Number(rawValue) };
        })
        .find((gift: { name: string; value: number }) =>
          gift.name && Number.isFinite(gift.value) && gift.value >= 0 && gift.value <= maxGiftValue
        );
      if (selectedGift) {
        safeItems.push({
          product_id: "free-gift", name: selectedGift.name + " (FREE GIFT)", category: "Free Gift",
          image: "", price: 0, mrp: selectedGift.value, quantity: 1, subtotal: 0, is_free_gift: true,
        });
      }
    }
    const latitude = body.latitude === null || body.latitude === undefined ? null : Number(body.latitude);
    const longitude = body.longitude === null || body.longitude === undefined ? null : Number(body.longitude);
    const hasCoordinates = latitude !== null && longitude !== null &&
      Number.isFinite(latitude) && Number.isFinite(longitude) &&
      latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
    const mapsLink = hasCoordinates ? `https://www.google.com/maps?q=${latitude},${longitude}` : "";
    const { data: order, error } = await db.from("orders").insert({
      user_id: authData.user.id, customer_id: authData.user.id, customer_name: name, phone,
      address, city, pincode, latitude: hasCoordinates ? latitude : null,
      longitude: hasCoordinates ? longitude : null,
      maps_link: mapsLink, items: safeItems, subtotal, delivery_charge: 0,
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
