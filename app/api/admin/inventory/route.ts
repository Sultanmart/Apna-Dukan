import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminEmail = (process.env.ADMIN_EMAIL || "ashuraza456@gmail.com").toLowerCase();
const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

export async function GET(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
  if (!token) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error: authError } = await auth.auth.getUser(token);
  if (authError || data.user?.email?.toLowerCase() !== adminEmail) {
    return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  }
  const { data: movements, error } = await db
    .from("inventory_movements")
    .select("id,order_id,product_id,product_name,movement_type,quantity,stock_before,stock_after,created_at")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ movements: movements || [] });
}
