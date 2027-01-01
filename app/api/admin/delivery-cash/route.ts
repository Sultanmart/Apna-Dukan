import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminEmail = "ashuraza456@gmail.com";
const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

async function authorize(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  return !error && data.user?.email?.toLowerCase() === adminEmail;
}

export async function GET(req: NextRequest) {
  if (!(await authorize(req))) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  const [{ data: partners, error: partnerError }, { data: orders, error: orderError }, { data: deposits, error: depositError }] = await Promise.all([
    db.from("delivery_partners").select("id,user_id,name,phone,active").order("name"),
    db.from("orders").select("delivery_partner_id,order_status,payment_status,payment_method,total_amount,total,delivered_at,created_at"),
    db.from("delivery_cash_deposits").select("*").order("deposit_date", { ascending: false }),
  ]);
  const failure = partnerError || orderError || depositError;
  if (failure) return NextResponse.json({ error: failure.message }, { status: 500 });
  const summary = (partners || []).map((partner: any) => {
    const assigned = (orders || []).filter((o: any) => String(o.delivery_partner_id) === String(partner.user_id));
    const codOrders = assigned.filter((o: any) => String(o.order_status).toLowerCase() === "delivered" && String(o.payment_status).toLowerCase() === "paid" && String(o.payment_method).toLowerCase() === "cod");
    const cancelled = assigned.filter((o: any) => String(o.order_status).toLowerCase() === "cancelled").length;
    const codDue = codOrders.reduce((sum: number, o: any) => sum + Number(o.total_amount ?? o.total ?? 0), 0);
    const partnerDeposits = (deposits || []).filter((d: any) => String(d.partner_user_id) === String(partner.user_id));
    const deposited = partnerDeposits.reduce((sum: number, d: any) => sum + Number(d.amount || 0), 0);
    const daily = new Map<string, { date: string; cod: number; online: number; delivered: number; cancelled: number }>();
    for (const o of assigned) {
      const dateValue = String(o.order_status).toLowerCase() === "delivered" ? (o.delivered_at || o.created_at) : o.created_at;
      const date = String(dateValue || "").slice(0, 10);
      if (!date) continue;
      const row = daily.get(date) || { date, cod: 0, online: 0, delivered: 0, cancelled: 0 };
      if (String(o.order_status).toLowerCase() === "delivered") {
        row.delivered++;
        if (String(o.payment_status).toLowerCase() === "paid" && String(o.payment_method).toLowerCase() === "cod") row.cod += Number(o.total_amount ?? o.total ?? 0);
        if (String(o.payment_status).toLowerCase() === "paid" && ["online", "upi", "prepaid"].includes(String(o.payment_method).toLowerCase())) row.online += Number(o.total_amount ?? o.total ?? 0);
      }
      if (String(o.order_status).toLowerCase() === "cancelled") row.cancelled++;
      daily.set(date, row);
    }
    const onlinePaid = assigned.filter((o: any) => String(o.order_status).toLowerCase() === "delivered" && String(o.payment_status).toLowerCase() === "paid" && ["online", "upi", "prepaid"].includes(String(o.payment_method).toLowerCase())).reduce((sum: number, o: any) => sum + Number(o.total_amount ?? o.total ?? 0), 0);
    return { ...partner, cod_due: codDue, online_paid: onlinePaid, deposited, balance: codDue - deposited, cancelled, daily: [...daily.values()].sort((a,b)=>b.date.localeCompare(a.date)) };
  });
  return NextResponse.json({ summary });
}

export async function POST(req: NextRequest) {
  if (!(await authorize(req))) return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
  try {
    const body = await req.json();
    const partnerUserId = String(body.partner_user_id || "");
    const amount = Number(body.amount);
    const note = String(body.note || "").trim().slice(0, 250);
    if (!partnerUserId || !Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: "Delivery Boy aur valid jama amount zaroori hai." }, { status: 400 });
    const { data: partner, error: partnerError } = await db.from("delivery_partners").select("user_id").eq("user_id", partnerUserId).maybeSingle();
    if (partnerError || !partner) return NextResponse.json({ error: partnerError?.message || "Delivery Partner nahi mila." }, { status: 404 });
    const { data, error } = await db.from("delivery_cash_deposits").insert({ partner_user_id: partnerUserId, amount, note: note || null, created_by: adminEmail }).select("*").single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ deposit: data });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Deposit save nahi hua." }, { status: 500 });
  }
}
