"use client";

import BackButton from "@/app/components/BackButton";
import { useState } from "react";
import { supabase } from "@/lib/supabase";

type AuthMethod = "email" | "phone";
type Mode = "login" | "signup" | "forgot";

export default function LoginPage() {
  const [method, setMethod] = useState<AuthMethod>("email");
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const normalizedPhone = () => {
    const digits = phone.replace(/\\D/g, "");
    if (digits.length === 10) return `+91${digits}`;
    if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
    return "";
  };

  function switchMethod(next: AuthMethod) {
    setMethod(next);
    setMessage("");
    setOtpSent(false);
    setOtp("");
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    setLoading(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: name } },
        });
        if (error) throw error;
        if (data.session) {
          window.location.href = "/profile";
          return;
        }
        setMessage("Account ban gaya hai. Email verification ke baad login karein.");
      } else if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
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

  const phoneLoginEmail = (digits: string) => "91" + digits + "@phone.apnadukan.in";

  async function handlePhoneSubmit(e: React.FormEvent) {
    e.preventDefault(); setMessage(""); setLoading(true);
    try {
      const digits = phone.replace(/\D/g, "").slice(-10);
      if (!/^\d{10}$/.test(digits)) throw new Error("10 digit ka sahi mobile number dalein.");
      if (password.length < 6) throw new Error("Password kam se kam 6 characters ka hona chahiye.");
      const emailAlias = phoneLoginEmail(digits);
      if (mode === "signup") {
        if (!name.trim()) throw new Error("Apna poora naam dalein.");
        const { data, error } = await supabase.auth.signUp({ email: emailAlias, password, options: { data: { full_name: name.trim(), phone: "+91" + digits, auth_method: "phone" } } });
        if (error) {
          if (/already registered|already been registered|user already registered/i.test(error.message)) throw new Error("Is mobile number se account pehle se bana hua hai. Login karein.");
          throw error;
        }
        if (data.session) { window.location.href = "/profile"; return; }
        setMessage("Account bana, lekin Supabase me Email Confirmation ON hai. Admin ko ise OFF karna hoga; tab bina OTP registration chalega.");
      } else if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: emailAlias, password });
        if (error) { if (/invalid login credentials/i.test(error.message)) throw new Error("Mobile number ya password galat hai."); throw error; }
        window.location.href = "/profile"; return;
      } else { throw new Error("Phone account password reset abhi available nahi hai."); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Login nahi ho paya."); }
    finally { setLoading(false); }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-md"><BackButton fallback="/" /></div>
      <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-lg">
        <img src="/logo.webp" alt="Apna Dukan" className="mx-auto h-20 w-20 object-contain" />
        <h1 className="mt-3 text-center text-2xl font-black text-green-700">Apna Dukan</h1>
        <h2 className="my-5 text-xl font-bold">
          {mode === "login" ? "Login Karein" : mode === "signup" ? "Naya Account Banayein" : "Password Reset"}
        </h2>

        {mode !== "forgot" && (
          <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-gray-100 p-1">
            <button type="button" onClick={() => switchMethod("email")}
              className={`rounded-lg p-2 text-sm font-semibold ${method === "email" ? "bg-white text-green-700 shadow" : "text-gray-600"}`}>
              Email / Gmail
            </button>
            <button type="button" onClick={() => switchMethod("phone")}
              className={`rounded-lg p-2 text-sm font-semibold ${method === "phone" ? "bg-white text-green-700 shadow" : "text-gray-600"}`}>
              Mobile Number
            </button>
          </div>
        )}

        {method === "email" ? (
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === "signup" && (
              <input required value={name} onChange={e => setName(e.target.value)}
                placeholder="Poora Naam" className="w-full rounded-lg border p-3" />
            )}
            <input required type="email" value={email} onChange={e => setEmail(e.target.value)}
              placeholder="Email Address" className="w-full rounded-lg border p-3" />
            {mode !== "forgot" && (
              <input required minLength={6} type="password" value={password}
                onChange={e => setPassword(e.target.value)} placeholder="Password (kam se kam 6 characters)"
                className="w-full rounded-lg border p-3" />
            )}
            <button disabled={loading} className="w-full rounded-lg bg-green-700 p-3 font-bold text-white disabled:opacity-60">
              {loading ? "Please Wait..." : mode === "login" ? "Login" : mode === "signup" ? "Register Now" : "Reset Password"}
            </button>
          </form>
        ) : (
          <form onSubmit={handlePhoneSubmit} className="space-y-4">
            {mode === "signup" && <input required value={name} onChange={e => setName(e.target.value)} placeholder="Poora Naam" className="w-full rounded-lg border p-3" />}
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Mobile Number</label>
              <div className="flex">
                <span className="rounded-l-lg border border-r-0 bg-gray-100 px-3 py-3 text-gray-700">+91</span>
                <input required type="tel" inputMode="numeric" maxLength={10} value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="10 digit mobile number" className="w-full rounded-r-lg border p-3" />
              </div>
            </div>
            <input required minLength={6} type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Password (kam se kam 6 characters)" className="w-full rounded-lg border p-3" />
            <button disabled={loading} className="w-full rounded-lg bg-green-700 p-3 font-bold text-white disabled:opacity-60">{loading ? "Please Wait..." : mode === "signup" ? "Mobile se Register karein" : "Mobile se Login karein"}</button>
          </form>
        )}

        {message && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}

        <div className="mt-6 space-y-3 text-center text-sm">
          {mode === "login" && (
            <>
              {method === "email" && <button onClick={() => { setMode("forgot"); setMessage(""); }}
                className="text-green-700">Forgot Password?</button>}
              <p>Naye Customer?
                <button onClick={() => { setMode("signup"); setOtpSent(false); setOtp(""); setMessage(""); }}
                  className="ml-1 font-bold text-green-700">Register Karein</button>
              </p>
            </>
          )}
          {mode !== "login" && (
            <button onClick={() => { setMode("login"); setOtpSent(false); setOtp(""); setMessage(""); }}
              className="font-bold text-green-700">Back to Login</button>
          )}
        </div>
        {method === "phone" && mode !== "forgot" && (
          <p className="mt-5 text-center text-xs text-gray-500">
            OTP nahi lagega. Mobile number aur password se account banega aur login hoga.
          </p>
        )}
      </div>
    </main>
  );
}
