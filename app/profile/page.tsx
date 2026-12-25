
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function ProfilePage() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadProfile() {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        setMessage("Pehle apne account mein Login karein.");
        setLoading(false);
        return;
      }

      setUser(data.user);

      const { data: profileData } = await supabase
        .from("profiles")
        .select("full_name, phone, role")
        .eq("id", data.user.id)
        .maybeSingle();

      setProfile(profileData);
      setLoading(false);
    }

    loadProfile();
  }, []);

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  if (loading) {
    return <main className="p-10 text-center">Loading...</main>;
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50 p-5">
        <div className="rounded-2xl bg-white p-8 text-center shadow">
          <h1 className="text-2xl font-bold">Apna Dukan</h1>
          <p className="my-4">{message}</p>
          <a href="/login" className="rounded-lg bg-green-700 px-6 py-3 text-white">
            Login Karein
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 p-5">
      <div className="mx-auto max-w-lg rounded-2xl bg-white p-6 shadow">
        <div className="text-center">
          <img src="/logo.webp" alt="Apna Dukan" className="mx-auto h-20 w-20 object-contain" />
          <h1 className="mt-3 text-2xl font-black text-green-700">
            My Account
          </h1>
          <p className="text-gray-500">Apna Dukan Customer Profile</p>
        </div>

        <div className="mt-8 space-y-4">
          <div className="rounded-lg bg-gray-50 p-4">
            <p className="text-sm text-gray-500">Full Name</p>
            <p className="font-bold">{profile?.full_name || user.user_metadata?.full_name || "Not available"}</p>
          </div>

          <div className="rounded-lg bg-gray-50 p-4">
            <p className="text-sm text-gray-500">Email Address</p>
            <p className="font-bold">{user.email}</p>
          </div>

          <div className="rounded-lg bg-gray-50 p-4">
            <p className="text-sm text-gray-500">Account Type</p>
            <p className="font-bold capitalize">{profile?.role || "Customer"}</p>
          </div>
        </div>

        <a
          href="/"
          className="mt-6 block rounded-lg bg-green-700 p-3 text-center font-bold text-white"
        >
          Home Page
        </a>

        <button
          onClick={logout}
          className="mt-3 w-full rounded-lg border border-red-500 p-3 font-bold text-red-600"
        >
          Logout
        </button>
      </div>
    </main>
  );
}
