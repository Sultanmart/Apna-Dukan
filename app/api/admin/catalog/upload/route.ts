import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminEmail = (process.env.ADMIN_EMAIL || "ashuraza456@gmail.com").toLowerCase();

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get("authorization")?.replace(/^Bearer\\s+/i, "");
    if (!token) return NextResponse.json({ error: "Admin login required" }, { status: 401 });
    const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await auth.auth.getUser(token);
    if (error || data.user?.email?.toLowerCase() !== adminEmail) {
      return NextResponse.json({ error: "Admin access denied" }, { status: 401 });
    }
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Image file missing" }, { status: 400 });
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) return NextResponse.json({ error: "Only JPG, PNG, WEBP or GIF images are allowed" }, { status: 400 });
    if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "Image size 5 MB se kam honi chahiye" }, { status: 400 });
    const ext = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    const path = `catalog/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: uploadError } = await db.storage.from("product-images").upload(path, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false
    });
    if (uploadError) throw uploadError;
    const { data: publicData } = db.storage.from("product-images").getPublicUrl(path);
    return NextResponse.json({ url: publicData.publicUrl, path });
  } catch (e: any) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Image upload failed" }, { status: 500 });
  }
}
