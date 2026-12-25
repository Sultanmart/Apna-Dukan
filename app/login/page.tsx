
"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name },
            emailRedirectTo: `${window.location.origin}/login`,
          },
        });

        if (error) throw error;
        setMessage("Registration successful! Email par verification link check karein.");
      } else if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;
        window.location.href = "/";
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });

        if (error) throw error;
        setMessage("Password reset link aapke email par bhej diya gaya hai.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Kuch galat ho gaya.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-lg">
        <div className="text-center mb-7">
          <img src="/logo.webp" alt="Apna Dukan" className="mx-auto h-20 w-20 object-contain" />
          <h1 className="mt-3 text-2xl font-extrabold text-green-700">Apna Dukan</h1>
          <p className="mt-1 text-sm text-gray-500">हर घर की जरूरत, अब आसान!</p>
        </div>

        <h2 className="mb-5 text-xl font-bold text-gray-800">
          {mode === "login" ? "Login karein" : mode === "signup" ? "Naya account banayein" : "Password reset karein"}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aapka poora naam"
              className="w-full rounded-lg border p-3 outline-green-600"
            />
          )}

          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="w-full rounded-lg border p-3 outline-green-600"
          />

          {mode !== "forgot" && (
            <input
              required
              minLength={6}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (kam se kam 6 characters)"
              className="w-full rounded-lg border p-3 outline-green-600"
            />
          )}

          <button
            disabled={loading}
            className="w-full rounded-lg bg-green-600 py-3 font-bold text-white hover:bg-green-700 disabled:opacity-60"
          >
            {loading ? "Please wait..." : mode === "login" ? "Login karein" : mode === "signup" ? "Register karein" : "Reset link bhejein"}
          </button>
        </form>

        {message && (
          <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">
            {message}
          </p>
        )}

        <div className="mt-6 space-y-3 text-center text-sm">
          {mode === "login" && (
            <>
              <button onClick={() => { setMode("forgot"); setMessage(""); }} className="text-green-700">
                Password bhool gaye?
              </button>
              <p>
                Naya account?{" "}
                <button onClick={() => { setMode("signup"); setMessage(""); }} className="font-bold text-green-700">
                  Register karein
                </button>
              </p>
            </>
          )}

          {mode !== "login" && (
            <button onClick={() => { setMode("login"); setMessage(""); }} className="font-bold text-green-700">
              Wapas Login par jayein
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
