
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Partner = {
  id: string;
  name: string;
  phone: string;
  active: boolean;
  created_at: string;
};

export default function AdminPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function api(method: string, body?: object) {
    const response = await fetch("/api/admin/delivery-partners", {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Request failed");
    }

    return result;
  }

  async function loadPartners(currentToken: string) {
    const response = await fetch("/api/admin/delivery-partners", {
      headers: { Authorization: `Bearer ${currentToken}` },
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok) throw new Error(result.error);

    setPartners(result.partners || []);
  }

  useEffect(() => {
    async function init() {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (error || !data.session) {
          window.location.href = "/login";
          return;
        }

        const currentToken = data.session.access_token;
        setToken(currentToken);

        await loadPartners(currentToken);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error");
      } finally {
        setLoading(false);
      }
    }

    init();
  }, []);

  async function addPartner(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      await api("POST", { name, phone, password });
      setName("");
      setPhone("");
      setPassword("");
      await loadPartners(token);
      setMessage("Delivery Boy सफलतापूर्वक जोड़ दिया गया!");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setSaving(false);
    }
  }

  async function togglePartner(partner: Partner) {
    try {
      setError("");
      await api("PATCH", {
        id: partner.id,
        active: !partner.active,
      });
      await loadPartners(token);
      setMessage("Status बदल दिया गया।");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  }

  async function changePassword(partner: Partner) {
    const newPassword = window.prompt(
      `${partner.name} का नया Password डालें (कम से कम 8 अक्षर)`
    );

    if (!newPassword) return;

    try {
      await api("PATCH", {
        id: partner.id,
        password: newPassword,
      });
      setMessage("Password सफलतापूर्वक बदल दिया गया।");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen grid place-items-center">
        Admin Dashboard Loading...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-100 p-4 md:p-8">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-black text-green-800">
              Apna Dukan
            </h1>
            <p className="text-gray-600">Admin Dashboard</p>
          </div>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.href = "/login";
            }}
            className="rounded-xl bg-red-600 px-5 py-3 font-bold text-white"
          >
            Logout
          </button>
        </header>

        {error && (
          <div className="mt-5 rounded-xl bg-red-100 p-4 text-red-700">
            {error}
          </div>
        )}

        {message && (
          <div className="mt-5 rounded-xl bg-green-100 p-4 text-green-800">
            {message}
          </div>
        )}

        <section className="mt-7 rounded-2xl bg-white p-5 shadow">
          <h2 className="text-xl font-black">
            + नया Delivery Boy जोड़ें
          </h2>

          <form onSubmit={addPartner} className="mt-5 grid gap-4 md:grid-cols-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Delivery Boy का पूरा नाम"
              className="rounded-xl border p-3"
              required
            />

            <input
              value={phone}
              onChange={(e) =>
                setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
              }
              placeholder="10 अंकों का मोबाइल नंबर"
              className="rounded-xl border p-3"
              required
            />

            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Login Password (कम से कम 8 अक्षर)"
              type="password"
              minLength={8}
              className="rounded-xl border p-3"
              required
            />

            <button
              disabled={saving}
              className="rounded-xl bg-green-700 p-3 font-bold text-white disabled:opacity-50"
            >
              {saving ? "जोड़ रहे हैं..." : "Delivery Boy जोड़ें"}
            </button>
          </form>
        </section>

        <section className="mt-7 rounded-2xl bg-white p-5 shadow">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-black">
              Delivery Boys ({partners.length})
            </h2>

            <button
              onClick={() => loadPartners(token)}
              className="rounded-lg border px-4 py-2"
            >
              Refresh
            </button>
          </div>

          {partners.length === 0 ? (
            <p className="py-10 text-center text-gray-500">
              अभी कोई Delivery Boy नहीं है।
            </p>
          ) : (
            <div className="mt-5 space-y-3">
              {partners.map((partner) => (
                <div
                  key={partner.id}
                  className="rounded-xl border p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-black">{partner.name}</h3>
                      <p className="text-sm text-gray-600">
                        +91 {partner.phone}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        जोड़ा गया:{" "}
                        {new Date(partner.created_at).toLocaleDateString("en-IN")}
                      </p>
                      <p className={partner.active ? "mt-2 text-sm font-bold text-green-700" : "mt-2 text-sm font-bold text-red-600"}>
                        {partner.active ? "Active" : "Inactive"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => changePassword(partner)}
                        className="rounded-lg border px-3 py-2 text-sm font-bold"
                      >
                        Password बदलें
                      </button>

                      <button
                        onClick={() => togglePartner(partner)}
                        className={
                          partner.active
                            ? "rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white"
                            : "rounded-lg bg-green-700 px-3 py-2 text-sm font-bold text-white"
                        }
                      >
                        {partner.active ? "Disable" : "Enable"}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
