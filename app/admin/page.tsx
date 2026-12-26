
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const ADMIN_EMAIL = "ashuraza456@gmail.com";

type Partner = {
  id: string;
  user_id: string;
  name: string;
  phone: string | null;
  active: boolean;
  created_at: string | null;
};

export default function AdminPage() {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState("");
  const [partners, setPartners] = useState<Partner[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadPartners(currentToken: string) {
    const response = await fetch("/api/admin/delivery-partners", {
      headers: { Authorization: `Bearer ${currentToken}` },
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Delivery boys load nahi hue");
    }

    setPartners(data.partners || []);
  }

  async function checkAdmin(session: any) {
    if (!session) {
      setToken("");
      setPartners([]);
      setLoading(false);
      return;
    }

    if (session.user?.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      await supabase.auth.signOut();
      setToken("");
      setPartners([]);
      setError("Aapke account ko Admin access nahi hai.");
      setLoading(false);
      return;
    }

    try {
      setToken(session.access_token);
      await loadPartners(session.access_token);
    } catch (err: any) {
      setError(err.message || "Dashboard load nahi hua");
    }

    setLoading(false);
  }

  useEffect(() => {
    let mounted = true;

    async function start() {
      const { data } = await supabase.auth.getSession();
      if (mounted) await checkAdmin(data.session);
    }

    start();

    return () => {
      mounted = false;
    };
  }, []);

  async function adminLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setError(error.message);
      setSaving(false);
      return;
    }

    if (data.user?.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      await supabase.auth.signOut();
      setError("Sirf Admin account se login kar sakte hain.");
      setSaving(false);
      return;
    }

    try {
      setToken(data.session.access_token);
      await loadPartners(data.session.access_token);
      setPassword("");
    } catch (err: any) {
      setError(err.message || "Dashboard load nahi hua");
    }

    setSaving(false);
  }

  async function addPartner(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!name.trim() || !phone.trim() || !newPassword) {
      setError("Name, mobile aur password tino bharein.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/delivery-partners", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          password: newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || "Delivery boy add nahi hua");

      setName("");
      setPhone("");
      setNewPassword("");
      setMessage("Delivery boy successfully add ho gaya.");
      await loadPartners(token);
    } catch (err: any) {
      setError(err.message);
    }

    setSaving(false);
  }

  async function togglePartner(partner: Partner) {
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/delivery-partners", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: partner.id,
          active: !partner.active,
        }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || "Status update nahi hua");

      setMessage("Delivery boy ka status update ho gaya.");
      await loadPartners(token);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function changePassword(partner: Partner) {
    if (!newPassword || newPassword.length < 6) {
      setError("Naya password kam se kam 6 characters ka hona chahiye.");
      return;
    }

    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/delivery-partners", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: partner.id,
          password: newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) throw new Error(data.error || "Password change nahi hua");

      setNewPassword("");
      setMessage(`${partner.name} ka password change ho gaya.`);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    setToken("");
    setPartners([]);
    setError("");
    setMessage("");
  }

  if (loading) {
    return <main className="p-8 text-center">Loading...</main>;
  }

  if (!token) {
    return (
      <main className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <form
          onSubmit={adminLogin}
          className="bg-white w-full max-w-md rounded-xl shadow p-6 space-y-4"
        >
          <h1 className="text-2xl font-bold text-center">Apna Dukan Admin</h1>
          <p className="text-center text-gray-500">Admin Login</p>

          {error && <p className="bg-red-100 text-red-700 p-3 rounded">{error}</p>}

          <div>
            <label className="block mb-1">Admin Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border rounded-lg p-3"
              required
            />
          </div>

          <div>
            <label className="block mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border rounded-lg p-3"
              placeholder="Admin password"
              required
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-green-600 text-white rounded-lg p-3 font-semibold disabled:opacity-50"
          >
            {saving ? "Login ho raha hai..." : "Admin Login"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="bg-white rounded-xl shadow p-5 flex justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold">Apna Dukan Admin</h1>
            <p className="text-sm text-gray-500">{ADMIN_EMAIL}</p>
          </div>
          <button onClick={logout} className="bg-red-600 text-white px-4 py-2 rounded-lg">
            Logout
          </button>
        </header>

        {message && <p className="bg-green-100 text-green-700 p-3 rounded">{message}</p>}
        {error && <p className="bg-red-100 text-red-700 p-3 rounded">{error}</p>}

        <section className="bg-white rounded-xl shadow p-5">
          <h2 className="text-xl font-bold mb-4">Delivery Boy Add Karein</h2>

          <form onSubmit={addPartner} className="grid gap-3 md:grid-cols-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Delivery boy ka naam"
              className="border rounded-lg p-3"
              required
            />

            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Mobile number"
              className="border rounded-lg p-3"
              required
            />

            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Login password (minimum 6 characters)"
              className="border rounded-lg p-3 md:col-span-2"
              minLength={6}
              required
            />

            <button
              disabled={saving}
              className="bg-green-600 text-white rounded-lg p-3 font-semibold md:col-span-2 disabled:opacity-50"
            >
              {saving ? "Please wait..." : "Add Delivery Boy"}
            </button>
          </form>
        </section>

        <section className="bg-white rounded-xl shadow p-5">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold">Delivery Boys ({partners.length})</h2>
            <button
              onClick={() => loadPartners(token)}
              className="border rounded-lg px-3 py-2"
            >
              Refresh
            </button>
          </div>

          {partners.length === 0 ? (
            <p className="text-gray-500">Abhi koi delivery boy nahi hai.</p>
          ) : (
            <div className="space-y-4">
              {partners.map((partner) => (
                <div key={partner.id} className="border rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <h3 className="font-bold">{partner.name}</h3>
                      <p className="text-gray-500">{partner.phone || "Mobile nahi diya"}</p>
                    </div>
                    <span className={partner.active ? "text-green-700" : "text-red-700"}>
                      {partner.active ? "Active" : "Disabled"}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => togglePartner(partner)}
                      className="bg-blue-600 text-white px-3 py-2 rounded-lg"
                    >
                      {partner.active ? "Disable" : "Enable"}
                    </button>

                    <button
                      onClick={() => changePassword(partner)}
                      className="bg-orange-600 text-white px-3 py-2 rounded-lg"
                    >
                      Change Password
                    </button>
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
