
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminEmail = (process.env.ADMIN_EMAIL || "ashuraza456@gmail.com").trim().toLowerCase();

const db = createClient(url, serviceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

async function authorize(req: NextRequest) {
  const token = req.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!token || !adminEmail) return false;

  const authClient = createClient(url, anonKey);

  const { data, error } = await authClient.auth.getUser(token);

  return (
    !error &&
    !!data.user &&
    data.user.email?.toLowerCase() === adminEmail
  );
}

// GET: Delivery Boy List
export async function GET(req: NextRequest) {
  try {
    if (!(await authorize(req))) {
      return fail("Admin access denied", 401);
    }

    const { data, error } = await db
      .from("delivery_partners")
      .select("id, user_id, name, phone, active, created_at")
      .order("created_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json({
      partners: data || [],
    });
  } catch (error: any) {
    return fail(error.message || "Server error", 500);
  }
}

// POST: Create Delivery Boy
export async function POST(req: NextRequest) {
  let createdUserId: string | null = null;

  try {
    if (!(await authorize(req))) {
      return fail("Admin access denied", 401);
    }

    const body = await req.json();

    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").replace(/\D/g, "");
    const password = String(body.password || "");

    if (!name) return fail("Delivery Boy ka naam zaroori hai");

    if (!/^[6-9]\d{9}$/.test(phone)) {
      return fail("Sahi 10 digit mobile number daalein");
    }

    if (password.length < 8) {
      return fail("Password kam se kam 8 characters ka hona chahiye");
    }

    const { data: existing, error: checkError } = await db
      .from("delivery_partners")
      .select("id")
      .eq("phone", phone)
      .maybeSingle();

    if (checkError) throw checkError;

    if (existing) {
      return fail("Yeh mobile number pehle se registered hai");
    }

    const loginEmail = `${phone}@delivery.apnadukan.local`;

    const { data: authData, error: authError } =
      await db.auth.admin.createUser({
        email: loginEmail,
        password,
        email_confirm: true,
        user_metadata: {
          name,
          phone,
          role: "delivery",
        },
      });

    if (authError) throw authError;

    createdUserId = authData.user.id;

    const { data, error } = await db
      .from("delivery_partners")
      .insert({
        user_id: createdUserId,
        name,
        phone,
        active: true,
      })
      .select("id, user_id, name, phone, active, created_at")
      .single();

    if (error) throw error;

    return NextResponse.json(
      { success: true, partner: data },
      { status: 201 }
    );
  } catch (error: any) {
    if (createdUserId) {
      await db.auth.admin.deleteUser(createdUserId);
    }

    return fail(error.message || "Delivery Boy create nahi hua", 500);
  }
}

// PATCH: Update Status / Password / Name
export async function PATCH(req: NextRequest) {
  try {
    if (!(await authorize(req))) {
      return fail("Admin access denied", 401);
    }

    const body = await req.json();
    const id = String(body.id || "");

    if (!id) return fail("Partner ID zaroori hai");

    const { data: partner, error: findError } = await db
      .from("delivery_partners")
      .select("id, user_id, name, phone, active")
      .eq("id", id)
      .single();

    if (findError || !partner) {
      return fail("Delivery Boy nahi mila", 404);
    }

    const updates: Record<string, any> = {};

    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim();
    }

    if (typeof body.active === "boolean") {
      updates.active = body.active;
    }

    if (Object.keys(updates).length > 0) {
      const { error } = await db
        .from("delivery_partners")
        .update(updates)
        .eq("id", id);

      if (error) throw error;
    }

    if (typeof body.password === "string" && body.password.length > 0) {
      if (body.password.length < 8) {
        return fail("Password minimum 8 characters ka rakhein");
      }

      const { error } = await db.auth.admin.updateUserById(
        partner.user_id,
        { password: body.password }
      );

      if (error) throw error;
    }

    return NextResponse.json({
      success: true,
      message: "Update successful",
    });
  } catch (error: any) {
    return fail(error.message || "Update nahi hua", 500);
  }
}
