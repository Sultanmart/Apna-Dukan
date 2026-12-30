
"use client";

import BackButton from "@/app/components/BackButton";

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
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name },
          },
        });

        if (error) throw error;

        if (data.session) {
          window.location.href = "/profile";
          return;
        }

        setMessage("Account bana, lekin automatic login nahi hua. Supabase settings check karein.");
      } else if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;
        window.location.href = "/profile";
        return;
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });

        if (error) throw error;
        setMessage("Password reset link email par bhej diya gaya hai.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Kuch galat ho gaya.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-md"><BackButton fallback="/" /></div>
      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-lg">
        <img src="/logo.webp" alt="Apna Dukan" className="mx-auto h-20 w-20 object-contain" />

        <h1 className="mt-3 text-center text-2xl font-black text-green-700">
          Apna Dukan
        </h1>

        <h2 className="my-6 text-xl font-bold">
          {mode === "login" ? "Login Karein" : mode === "signup" ? "Naya Account Banayein" : "Password Reset"}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Poora Naam"
              className="w-full rounded-lg border p-3"
            />
          )}

          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email Address"
            className="w-full rounded-lg border p-3"
          />

          {mode !== "forgot" && (
            <input
              required
              minLength={6}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full rounded-lg border p-3"
            />
          )}

          <button
            disabled={loading}
            className="w-full rounded-lg bg-green-700 p-3 font-bold text-white"
          >
            {loading ? "Please Wait..." : mode === "login" ? "Login" : mode === "signup" ? "Register Now" : "Reset Password"}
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
              <button onClick={() => setMode("forgot")} className="text-green-700">
                Forgot Password?
              </button>
              <p>
                Naye Customer?
                <button onClick={() => setMode("signup")} className="ml-1 font-bold text-green-700">
                  Register Karein
                </button>
              </p>
            </>
          )}

          {mode !== "login" && (
            <button onClick={() => setMode("login")} className="font-bold text-green-700">
              Back to Login
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
