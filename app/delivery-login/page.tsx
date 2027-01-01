
"use client";

import BackButton from "@/app/components/BackButton";
import DeliveryInstallApp from "@/app/components/DeliveryInstallApp";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function DeliveryLoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const cleanPhone = phone.replace(/\D/g, "");

    if (cleanPhone.length < 10) {
      setError("सही मोबाइल नंबर डालें।");
      return;
    }

    if (!password) {
      setError("पासवर्ड डालें।");
      return;
    }

    setLoading(true);

    try {
      const email = `${cleanPhone}@delivery.apnadukan.local`;

      const { error: loginError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (loginError) {
        throw new Error("मोबाइल नंबर या पासवर्ड गलत है।");
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      if (!token) {
        throw new Error("Login session नहीं मिली। दोबारा कोशिश करें।");
      }

      const response = await fetch("/api/delivery/orders", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        await supabase.auth.signOut();
        throw new Error(data.error || "यह Delivery Account सक्रिय नहीं है।");
      }

      router.replace("/delivery");
    } catch (err: any) {
      setError(err.message || "Login नहीं हो पाया।");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-gray-100 p-4"><div className="w-full max-w-md"><BackButton fallback="/" /></div>
      <form
        onSubmit={handleLogin}
        className="w-full max-w-md rounded-2xl bg-white p-7 shadow-lg"
      >
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-bold text-green-700">Apna Dukan</h1>
          <p className="mt-2 text-gray-600">Delivery Partner Login</p>
        </div>

        <label className="mb-2 block font-medium text-gray-700">
          मोबाइल नंबर
        </label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="अपना मोबाइल नंबर डालें"
          className="mb-4 w-full rounded-lg border p-3 outline-none focus:border-green-600"
          required
        />

        <label className="mb-2 block font-medium text-gray-700">
          पासवर्ड
        </label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="पासवर्ड डालें"
          className="mb-4 w-full rounded-lg border p-3 outline-none focus:border-green-600"
          required
        />

        {error && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-green-600 p-3 font-semibold text-white hover:bg-green-700 disabled:opacity-60"
        >
          {loading ? "Login हो रहा है..." : "Login करें"}
        </button>

        <DeliveryInstallApp />

        <p className="mt-5 text-center text-xs text-gray-500">
          Login details Admin से प्राप्त करें।
        </p>
      </form>
    </main>
  );
}
