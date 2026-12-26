
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const adminEmail = (process.env.ADMIN_EMAIL || "").toLowerCase();

const adminSupabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function authorize(req: NextRequest) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  if (!token || !adminEmail) return false;

  const userClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await userClient.auth.getUser(token);

  return (
    !error &&
    !!data.user &&
    data.user.email?.toLowerCase() === adminEmail
  );
}

function responseError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

// GET: Delivery Boys की सूची
export async function GET(req: NextRequest) {
  try {
    if (!(await authorize(req))) {
      return responseError("Admin access denied", 401);
    }

    const { data, error } = await adminSupabase
      .from("delivery_partners")
      .select("id, auth_user_id, name, phone, active, created_at")
      .order("created_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json({ partners: data || [] });
  } catch (error) {
    return responseError(
      error instanceof Error ? error.message : "Server error",
      500
    );
  }
}

// POST: नया Delivery Boy बनाना
export async function POST(req: NextRequest) {
  let createdUserId: string | null = null;

  try {
    if (!(await authorize(req))) {
      return responseError("Admin access denied", 401);
    }

    const body = await req.json();

    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").replace(/\D/g, "");
    const password = String(body.password || "");

    if (!name) return responseError("नाम जरूरी है");
    if (!/^[6-9]\d{9}$/.test(phone)) {
      return responseError("सही 10 अंकों का मोबाइल नंबर डालें");
    }
    if (password.length < 8) {
      return responseError("Password कम से कम 8 अक्षर का होना चाहिए");
    }

    const email = `${phone}@delivery.apnadukan.local`;

    const { data: existing } = await adminSupabase
      .from("delivery_partners")
      .select("id")
      .eq("phone", phone)
      .maybeSingle();

    if (existing) {
      return responseError("यह मोबाइल नंबर पहले से मौजूद है");
    }

    const { data: authData, error: authError } =
      await adminSupabase.auth.admin.createUser({
        email,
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

    const { data, error } = await adminSupabase
      .from("delivery_partners")
      .insert({
        auth_user_id: createdUserId,
        name,
        phone,
        active: true,
      })
      .select()
      .single();

    if (error) {
      await adminSupabase.auth.admin.deleteUser(createdUserId);
      throw error;
    }

    return NextResponse.json({ partner: data }, { status: 201 });
  } catch (error) {
    if (createdUserId) {
      await adminSupabase.auth.admin.deleteUser(createdUserId);
    }

    return responseError(
      error instanceof Error ? error.message : "Delivery Boy नहीं बना",
      500
    );
  }
}

// PATCH: नाम, Password या Active Status बदलना
export async function PATCH(req: NextRequest) {
  try {
    if (!(await authorize(req))) {
      return responseError("Admin access denied", 401);
    }

    const body = await req.json();
    const id = String(body.id || "");

    if (!id) return responseError("Partner ID जरूरी है");

    const { data: partner, error: findError } = await adminSupabase
      .from("delivery_partners")
      .select("*")
      .eq("id", id)
      .single();

    if (findError || !partner) {
      return responseError("Delivery Boy नहीं मिला", 404);
    }

    const updates: Record<string, unknown> = {};

    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim();
    }

    if (typeof body.active === "boolean") {
      updates.active = body.active;
    }

    if (body.name || body.active !== undefined) {
      const { error } = await adminSupabase
        .from("delivery_partners")
        .update(updates)
        .eq("id", id);

      if (error) throw error;
    }

    if (typeof body.password === "string" && body.password.length > 0) {
      if (body.password.length < 8) {
        return responseError("Password कम से कम 8 अक्षर का रखें");
      }

      const { error } = await adminSupabase.auth.admin.updateUserById(
        partner.auth_user_id,
        { password: body.password }
      );

      if (error) throw error;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return responseError(
      error instanceof Error ? error.message : "Update नहीं हुआ",
      500
    );
  }
}
