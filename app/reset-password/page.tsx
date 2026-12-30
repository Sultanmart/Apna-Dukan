
"use client";

import BackButton from "@/app/components/BackButton";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");

    if (password !== confirmPassword) {
      setMessage("Dono password match nahi kar rahe.");
      return;
    }

    if (password.length < 6) {
      setMessage("Password kam se kam 6 characters ka hona chahiye.");
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.updateUser({
      password,
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Password successfully change ho gaya!");
      setPassword("");
      setConfirmPassword("");
    }

    setLoading(false);
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-4"><div className="w-full max-w-md"><BackButton fallback="/login" /></div>
      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-lg">
        <h1 className="text-2xl font-black text-green-700">
          Apna Dukan
        </h1>

        <h2 className="mt-6 text-xl font-bold">
          Naya Password Banayein
        </h2>

        <form onSubmit={handleReset} className="mt-5 space-y-4">
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Naya Password"
            className="w-full rounded-lg border p-3"
          />

          <input
            type="password"
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Password Dobara Likhein"
            className="w-full rounded-lg border p-3"
          />

          <button
            disabled={loading}
            className="w-full rounded-lg bg-green-700 p-3 font-bold text-white disabled:opacity-50"
          >
            {loading ? "Please wait..." : "Password Update Karein"}
          </button>
        </form>

        {message && (
          <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">
            {message}
          </p>
        )}

        <a
          href="/login"
          className="mt-6 block text-center text-sm font-semibold text-green-700"
        >
          Login Page Par Wapas Jayein
        </a>
      </div>
    </main>
  );
}
