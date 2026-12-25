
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
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);

  return rows;
}

export async function GET() {
  try {
    const sheetId = process.env.GOOGLE_SHEET_ID;

    if (!sheetId) {
      return Response.json(
        { error: "GOOGLE_SHEET_ID environment variable is missing." },
        { status: 500 }
      );
    }

    const sheetUrl =
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=0`;

    const response = await fetch(sheetUrl, {
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error("Google Sheet could not be loaded.");
    }

    const csv = await response.text();

    if (csv.includes("<html") || csv.includes("<!DOCTYPE")) {
      throw new Error(
        "Sheet public nahi hai. Google Sheets mein Publish to web enable karein."
      );
    }

    const rows = parseCSV(csv);

    if (rows.length < 2) {
      return Response.json({
        products: [],
        categories: [],
        banners: [],
      });
    }

    const headers = rows[0].map((h) => h.toLowerCase());

    const records = rows.slice(1).map((row) => {
      const item: Record<string, string> = {};

      headers.forEach((header, index) => {
        item[header] = row[index] || "";
      });

      return item;
    });

    const isActive = (item: Record<string, string>) =>
      item.active.toLowerCase() === "true" ||
      item.active.toLowerCase() === "yes" ||
      item.active === "1";

    const sortItems = (a: Record<string, string>, b: Record<string, string>) =>
      Number(a.sort || 999) - Number(b.sort || 999);

    const products = records
      .filter((item) => item.type.toLowerCase() === "product" && isActive(item))
      .sort(sortItems);

    const categories = records
      .filter((item) => item.type.toLowerCase() === "category" && isActive(item))
      .sort(sortItems);

    const banners = records
      .filter((item) => item.type.toLowerCase() === "banner" && isActive(item))
      .sort(sortItems);

    return Response.json(
      { products, categories, banners },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Catalog API error:", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Catalog load karne mein problem hui.",
      },
      { status: 500 }
    );
  }
}
