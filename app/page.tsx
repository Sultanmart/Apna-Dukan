
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const categories = [
  { name: "सब्जियां", emoji: "🥦" },
  { name: "फल", emoji: "🍎" },
  { name: "दूध और डेयरी", emoji: "🥛" },
  { name: "किराना", emoji: "🛒" },
  { name: "स्नैक्स", emoji: "🍿" },
  { name: "पेय पदार्थ", emoji: "🥤" },
  { name: "पर्सनल केयर", emoji: "🧴" },
  { name: "घर की जरूरतें", emoji: "🧹" },
];

const products = [
  { id: 1, name: "ताजा आलू", unit: "1 kg", price: 30, emoji: "🥔" },
  { id: 2, name: "ताजा टमाटर", unit: "1 kg", price: 40, emoji: "🍅" },
  { id: 3, name: "दूध", unit: "500 ml", price: 30, emoji: "🥛" },
  { id: 4, name: "केला", unit: "1 dozen", price: 60, emoji: "🍌" },
  { id: 5, name: "प्याज", unit: "1 kg", price: 35, emoji: "🧅" },
  { id: 6, name: "सेब", unit: "1 kg", price: 120, emoji: "🍎" },
  { id: 7, name: "ब्रेड", unit: "1 packet", price: 40, emoji: "🍞" },
  { id: 8, name: "कोल्ड ड्रिंक", unit: "750 ml", price: 45, emoji: "🥤" },
];

export default function Home() {
  const [cart, setCart] = useState<{ [key: number]: number }>({});
  const [search, setSearch] = useState("");
  const [language, setLanguage] = useState("hi");
  const [user, setUser] = useState<any>(null);
  const [userName, setUserName] = useState("Customer");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("apna-dukan-cart");

    if (saved) {
      try {
        setCart(JSON.parse(saved));
      } catch {
        localStorage.removeItem("apna-dukan-cart");
      }
    }

    setReady(true);

    async function checkLogin() {
      const { data } = await supabase.auth.getUser();

      setUser(data.user || null);
      setUserName(
        data.user?.user_metadata?.full_name || "Customer"
      );
    }

    checkLogin();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user || null);
        setUserName(
          session?.user?.user_metadata?.full_name || "Customer"
        );
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  function saveCart(updated: { [key: number]: number }) {
    setCart(updated);
    localStorage.setItem("apna-dukan-cart", JSON.stringify(updated));
  }

  function addToCart(id: number) {
    saveCart({
      ...cart,
      [id]: (cart[id] || 0) + 1,
    });
  }

  function removeFromCart(id: number) {
    const updated = { ...cart };
    const quantity = (updated[id] || 0) - 1;

    if (quantity <= 0) {
      delete updated[id];
    } else {
      updated[id] = quantity;
    }

    saveCart(updated);
  }

  const cartCount = Object.values(cart).reduce(
    (a, b) => a + b,
    0
  );

  const total = products.reduce(
    (sum, product) =>
      sum + product.price * (cart[product.id] || 0),
    0
  );

  const filteredProducts = products.filter((product) =>
    product.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900">
      <header className="sticky top-0 z-20 bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-2xl font-black text-green-700">
              <img
                src="/logo.webp"
                alt="Apna Dukan"
                className="mr-2 inline-block h-9 w-9 object-contain"
              />
              Apna Dukan
            </h1>
            <p className="text-xs text-gray-500">
              हर घर की जरूरत, अब आसान!
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                setLanguage(language === "hi" ? "en" : "hi")
              }
              className="rounded-full border px-3 py-2 text-sm font-semibold"
            >
              {language === "hi" ? "English" : "हिन्दी"}
            </button>

            {user ? (
              <a
                href="/profile"
                className="rounded-lg bg-green-700 px-3 py-2 text-sm font-bold text-white"
              >
                👤 {userName}
              </a>
            ) : (
              <a
                href="/login"
                className="rounded-lg border border-green-700 px-3 py-2 text-sm font-bold text-green-700"
              >
                Login / Register
              </a>
            )}

            <a
              href="/cart"
              className="rounded-xl bg-green-700 px-3 py-2 text-sm font-bold text-white"
            >
              🛒 {ready ? cartCount : 0}
            </a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pt-5">
        <p className="text-sm font-semibold text-gray-500">
          आपकी डिलीवरी लोकेशन
        </p>
        <p className="mt-1 font-bold">📍 अपना पता चुनें</p>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            language === "hi"
              ? "सामान खोजें..."
              : "Search products..."
          }
          className="mt-4 w-full rounded-xl border border-gray-200 bg-white px-4 py-3 outline-none focus:border-green-600"
        />
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-5">
        <div className="rounded-2xl bg-gradient-to-r from-green-800 to-green-600 p-6 text-white">
          <p className="text-sm font-semibold text-yellow-300">
            WELCOME TO APNA DUKAN
          </p>
          <h2 className="mt-2 text-3xl font-black">
            अब खरीदारी होगी आसान!
          </h2>
          <p className="mt-2 text-sm">
            रोजमर्रा का सामान, आपके घर तक।
          </p>
          <p className="mt-4 inline-block rounded-lg bg-yellow-400 px-4 py-2 font-bold text-green-950">
            आज ही खरीदारी शुरू करें
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-7">
        <h2 className="mb-4 text-xl font-extrabold">
          श्रेणियां / Categories
        </h2>

        <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
          {categories.map((category) => (
            <button
              key={category.name}
              className="flex flex-col items-center gap-2 rounded-xl bg-white p-3 shadow-sm"
            >
              <span className="text-3xl">{category.emoji}</span>
              <span className="text-center text-xs font-semibold">
                {category.name}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-7">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-extrabold">लोकप्रिय सामान</h2>
          <span className="text-sm font-semibold text-green-700">
            Popular Products
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {filteredProducts.map((product) => (
            <div
              key={product.id}
              className="rounded-xl bg-white p-3 shadow-sm"
            >
              <div className="flex h-28 items-center justify-center rounded-lg bg-green-50 text-6xl">
                {product.emoji}
              </div>

              <h3 className="mt-3 font-bold">{product.name}</h3>
              <p className="text-sm text-gray-500">{product.unit}</p>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="font-extrabold">
                  ₹{product.price}
                </span>

                {cart[product.id] ? (
                  <div className="flex items-center gap-2 rounded-lg bg-green-700 px-2 py-1 text-white">
                    <button onClick={() => removeFromCart(product.id)}>
                      -
                    </button>
                    <span>{cart[product.id]}</span>
                    <button onClick={() => addToCart(product.id)}>
                      +
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => addToCart(product.id)}
                    className="rounded-lg border border-green-700 px-3 py-1 font-bold text-green-700"
                  >
                    ADD +
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {filteredProducts.length === 0 && (
          <p className="py-8 text-center text-gray-500">
            कोई सामान नहीं मिला।
          </p>
        )}
      </section>

      {cartCount > 0 && (
        <div className="sticky bottom-3 z-20 mx-auto max-w-6xl px-4">
          <div className="flex items-center justify-between rounded-xl bg-green-800 p-4 text-white shadow-xl">
            <div>
              <p className="font-bold">{cartCount} सामान</p>
              <p className="text-sm">कुल: ₹{total}</p>
            </div>

            <a
              href="/cart"
              className="rounded-lg bg-yellow-400 px-5 py-3 font-extrabold text-green-950"
            >
              आगे बढ़ें →
            </a>
          </div>
        </div>
      )}

      <footer className="mt-8 bg-gray-900 px-4 py-7 text-center text-white">
        <h2 className="text-xl font-black">Apna Dukan</h2>
        <p className="mt-2 text-sm text-gray-300">
          हर घर की जरूरत, अब आसान!
        </p>
        <p className="mt-4 text-xs text-gray-400">
          © 2026 Apna Dukan. All rights reserved.
        </p>
      </footer>
    </main>
  );
}
