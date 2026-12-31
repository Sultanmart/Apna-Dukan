
"use client";

import BottomNav from "@/app/components/BottomNav";

import BackButton from "@/app/components/BackButton";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function ProfilePage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    async function loadProfile() {
      const { data } = await supabase.auth.getUser();

      if (!data.user) {
        window.location.href = "/login";
        return;
      }

      setEmail(data.user.email || "");
      setName(data.user.user_metadata?.full_name || "");
      setPhone(data.user.user_metadata?.phone || "");
      setAddress(data.user.user_metadata?.address || "");
      setLoading(false);
    }

    loadProfile();
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    const { error } = await supabase.auth.updateUser({
      data: {
        full_name: name,
        phone: phone,
        address: address,
      },
    });

    if (error) {
      setMessage(error.message);
    } else {
      setMessage("Profile successfully update ho gaya!");
    }

    setSaving(false);
  }

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  if (loading) {
    return <main className="p-10 text-center">Loading...</main>;
  }

  return (
    <main className="min-h-screen bg-gray-50 p-5 pb-24">
      <BackButton fallback="/" />
      <div className="mx-auto max-w-lg rounded-2xl bg-white p-6 shadow-lg">
        <img
          src="/logo.webp"
          alt="Apna Dukan"
          className="mx-auto h-20 w-20 object-contain"
        />

        <h1 className="my-4 text-center text-2xl font-black text-green-700">
          My Profile
        </h1>

        {editing ? <>
        <form onSubmit={saveProfile} className="space-y-4">
          <div>
            <label className="font-semibold">Full Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border p-3"
              placeholder="Apna naam likhein"
            />
          </div>

          <div>
            <label className="font-semibold">Email Address</label>
            <input
              value={email}
              disabled
              className="mt-1 w-full rounded-lg border bg-gray-100 p-3"
            />
            <p className="mt-1 text-xs text-gray-500">
              Email badalne ke liye alag verification process hoga.
            </p>
          </div>

          <div>
            <label className="font-semibold">Mobile Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Mobile number"
              className="mt-1 w-full rounded-lg border p-3"
            />
          </div>

          <div>
            <label className="font-semibold">Delivery Address</label>
            <textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House no, street, city, pincode"
              className="mt-1 w-full rounded-lg border p-3"
              rows={4}
            />
          </div>

          <button
            disabled={saving}
            className="w-full rounded-lg bg-green-700 p-3 font-bold text-white disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>
        <button type="button" onClick={() => { setEditing(false); setMessage(""); }} className="mt-3 w-full rounded-lg border p-3 font-bold text-gray-700">Back to Profile</button>
      </> : <div className="space-y-3">
        <div className="rounded-xl bg-green-50 p-4 text-center"><p className="text-lg font-black text-green-800">{name || "Customer"}</p><p className="text-sm text-gray-600">{phone || email}</p></div>
        <button type="button" onClick={() => setEditing(true)} className="w-full rounded-lg bg-green-700 p-3 font-bold text-white">Edit Profile</button>
        <a href="/orders" className="block rounded-lg border p-3 text-center font-bold text-green-800">My Orders / Order Tracking</a>
        <a href="/" className="block rounded-lg border p-3 text-center font-bold">Continue Shopping</a>
        <button onClick={logout} className="w-full rounded-lg border border-red-500 p-3 font-bold text-red-600">Logout</button>
      </div>}
      {message && <p className="mt-4 rounded-lg bg-green-50 p-3 text-center text-green-800">{message}</p>}
      </div>
    <BottomNav />
      </main>
  );
}
