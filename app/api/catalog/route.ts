
import { createClient } from "@supabase/supabase-js";

// Public catalog data can be cached briefly to reduce repeat database reads.
export const dynamic = "force-dynamic";
export const revalidate = 0;

function createCatalogReader() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function parseCSV(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];

    if (char === '"' && quoted && csv[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell.trim());
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && csv[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  row.push(cell.trim());
  if (row.some((v) => v !== "")) rows.push(row);

  return rows;
}

export async function GET() {
  // Google Sheet is an optional bulk-import source. Supabase catalog_items
  // is the admin-managed source and must continue working if the Sheet is down.
  let records: Record<string, string>[] = [];
  let sheetWarning = "";

  try {
    const sheetUrl = process.env.GOOGLE_SHEET_CSV_URL;
    if (sheetUrl) {
      const response = await fetch(sheetUrl, { next: { revalidate: 60 } });
      if (!response.ok) throw new Error("Google Sheet response not OK");
      const csv = await response.text();
      if (csv.includes("<html") || csv.includes("<!DOCTYPE")) {
        throw new Error("Google Sheet CSV format mein publish nahi hai.");
      }
      const rows = parseCSV(csv);
      if (rows.length >= 2) {
        const headers = rows[0].map((h) => h.trim().toLowerCase());
        records = rows.slice(1).map((row) => {
          const item: Record<string, string> = {};
          headers.forEach((header, index) => { item[header] = row[index] || ""; });
          return item;
        });
      }
    }
  } catch (error) {
    sheetWarning = error instanceof Error ? error.message : "Google Sheet load nahi hui.";
    console.warn("Optional Google Sheet catalog unavailable:", sheetWarning);
  }

  const active = (item: Record<string, any>) =>
    ["true", "yes", "1"].includes(String(item.active ?? "").toLowerCase());
  const sort = (a: Record<string, any>, b: Record<string, any>) =>
    Number(a.sort || 999) - Number(b.sort || 999);

  const sheetProducts = records.filter((item) => item.type?.toLowerCase() === "product" && active(item)).sort(sort);
  const sheetCategories = records.filter((item) => item.type?.toLowerCase() === "category" && active(item)).sort(sort);
  const sheetBanners = records.filter((item) => item.type?.toLowerCase() === "banner" && active(item)).sort(sort);

  try {
    const { data: managed, error } = await createCatalogReader()
      .from("catalog_items")
      .select("id,type,data,active,sort")
      .eq("active", true)
      .order("sort", { ascending: true });
    if (error) throw error;

    const managedRecords = (managed || []).map((row: any) => ({
      ...row.data,
      id: row.id,
      type: row.type,
      active: row.active ? "true" : "false",
      sort: String(row.sort ?? 999),
    }));

    // Merge both sources without showing duplicate rows. Admin-managed entries
    // take priority when the same product/category/banner ID exists in the Sheet.
    const mergeById = (sheetItems: any[], adminItems: any[]) => {
      const merged: any[] = [];
      const idToIndex = new Map<string, number>();
      const nameToIndex = new Map<string, number>();
      const keys = (item: any) => [...new Set([
        item.sku, item.external_id, item.product_id, item.id,
      ].map(v => String(v ?? "").trim().toLowerCase()).filter(Boolean))];
      const add = (item: any, prefer: boolean) => {
        const ids = keys(item);
        const name = String(item.name ?? "").trim().toLowerCase();
        let index: number | undefined;
        for (const key of ids) {
          const found = idToIndex.get(key);
          if (found !== undefined) { index = found; break; }
        }
        if (index === undefined && name) index = nameToIndex.get(name);
        if (index === undefined) index = merged.length;
        if (index === merged.length) merged.push(item);
        else if (prefer) merged[index] = item;
        for (const key of ids) idToIndex.set(key, index);
        if (name) nameToIndex.set(name, index);
      };
      for (const item of sheetItems) add(item, false);
      for (const item of adminItems) add(item, true);
      return merged.sort(sort);
    };
    const adminProducts = managedRecords.filter((x: any) => x.type === "product");
    const adminCategories = managedRecords.filter((x: any) => x.type === "category");
    const adminBanners = managedRecords.filter((x: any) => x.type === "banner" && x.data?._system_key !== "gift_offer");
    // Admin stores Gift Offer as a special banner row (_system_key=gift_offer).
    // The table-level active flag is intentionally false for this system row;
    // the actual ON/OFF setting lives inside data.enabled.
    const { data: promotionRow, error: promotionError } = await createCatalogReader()
      .from("catalog_items").select("data").eq("type", "banner")
      .filter("data->>_system_key", "eq", "gift_offer").maybeSingle();
    if (promotionError) throw promotionError;
    const promotion = promotionRow?.data
      ? { ...promotionRow.data, enabled: promotionRow.data.enabled === true }
      : { enabled: false, min_order: 500, max_gift_value: 10, gifts: [] };

    return Response.json({
      products: mergeById(sheetProducts, adminProducts),
      categories: mergeById(sheetCategories, adminCategories),
      banners: mergeById(sheetBanners, adminBanners),
      promotion,
      source: { googleSheet: records.length > 0, adminCatalog: true },
      ...(sheetWarning ? { warning: "Google Sheet unavailable; admin catalog is still active." } : {}),
    }, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Supabase catalog error:", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Catalog load failed" },
      { status: 500 }
    );
  }
}
