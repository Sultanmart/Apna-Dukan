
import { createClient } from "@supabase/supabase-js";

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
  try {
    const sheetUrl = process.env.GOOGLE_SHEET_CSV_URL;

    if (!sheetUrl) {
      return Response.json(
        { error: "GOOGLE_SHEET_CSV_URL is missing in Vercel." },
        { status: 500 }
      );
    }

    const response = await fetch(sheetUrl, {
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error("Google Sheet load nahi hui.");
    }

    const csv = await response.text();

    if (csv.includes("<html") || csv.includes("<!DOCTYPE")) {
      throw new Error("Google Sheet CSV format mein publish nahi hai.");
    }

    const rows = parseCSV(csv);

    if (rows.length < 2) {
      return Response.json({
        products: [],
        categories: [],
        banners: [],
      });
    }

    const headers = rows[0].map((h) =>
      h.trim().toLowerCase()
    );

    const records = rows.slice(1).map((row) => {
      const item: Record<string, string> = {};

      headers.forEach((header, index) => {
        item[header] = row[index] || "";
      });

      return item;
    });

    const active = (item: Record<string, string>) =>
      ["true", "yes", "1"].includes(
        (item.active || "").toLowerCase()
      );

    const sort = (
      a: Record<string, string>,
      b: Record<string, string>
    ) => Number(a.sort || 999) - Number(b.sort || 999);

    const products = records
      .filter((item) => item.type?.toLowerCase() === "product" && active(item))
      .sort(sort);

    const categories = records
      .filter((item) => item.type?.toLowerCase() === "category" && active(item))
      .sort(sort);

    const banners = records
      .filter((item) => item.type?.toLowerCase() === "banner" && active(item))
      .sort(sort);

    // Admin-managed records are stored in Supabase and appended to the Sheet catalog.
    const { data: managed, error: managedError } = await createCatalogReader()
      .from("catalog_items")
      .select("id,type,data,active,sort")
      .eq("active", true)
      .order("sort", { ascending: true });

    if (managedError) throw managedError;

    const managedRecords = (managed || []).map((row: any) => ({
      ...row.data,
      id: row.id,
      type: row.type,
      active: row.active ? "true" : "false",
      sort: String(row.sort ?? 999),
    }));

    const allProducts = [...products, ...managedRecords.filter((x: any) => x.type === "product")];
    const allCategories = [...categories, ...managedRecords.filter((x: any) => x.type === "category")];
    const allBanners = [...banners, ...managedRecords.filter((x: any) => x.type === "banner")];

    return Response.json({
      products: allProducts,
      categories: allCategories,
      banners: allBanners,
    });
  } catch (error) {
    console.error("Catalog error:", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Catalog load failed",
      },
      { status: 500 }
    );
  }
}
