
"use client";

import { useEffect, useState } from "react";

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

export default function CartPage() {
  const [cart, setCart] = useState<{ [key: number]: number }>({});

  useEffect(() => {
    const saved = localStorage.getItem("apna-dukan-cart");
    if (saved) setCart(JSON.parse(saved));
  }, []);

  function updateCart(updated: { [key: number]: number }) {
    setCart(updated);
    localStorage.setItem("apna-dukan-cart", JSON.stringify(updated));
  }

  function changeQuantity(id: number, amount: number) {
    const quantity = (cart[id] || 0) + amount;
    const updated = { ...cart };

    if (quantity <= 0) {
      delete updated[id];
    } else {
      updated[id] = quantity;
    }

    updateCart(updated);
  }

  const items = products.filter((p) => (cart[p.id] || 0) > 0);

  const total = items.reduce(
    (sum, p) => sum + p.price * cart[p.id],
    0
  );

  return (
    <main className="min-h-screen bg-gray-50 p-4">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-black text-green-700">
            🛒 My Cart
          </h1>
          <a href="/" className="font-bold text-green-700">
            ← Shopping
          </a>
        </div>

        <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
          {items.length === 0 ? (
            <div className="py-12 text-center">
              <div className="text-6xl">🛒</div>
              <h2 className="mt-4 text-xl font-bold">
                आपका Cart खाली है
              </h2>
              <p className="mt-2 text-gray-500">
                खरीदारी शुरू करने के लिए सामान जोड़ें।
              </p>
              <a
                href="/"
                className="mt-5 inline-block rounded-lg bg-green-700 px-6 py-3 font-bold text-white"
              >
                Shopping शुरू करें
              </a>
            </div>
          ) : (
            <>
              {items.map((product) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between gap-3 border-b py-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-green-50 text-4xl">
                      {product.emoji}
                    </div>
                    <div>
                      <h3 className="font-bold">{product.name}</h3>
                      <p className="text-sm text-gray-500">
                        {product.unit}
                      </p>
                      <p className="font-bold text-green-700">
                        ₹{product.price * cart[product.id]}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-lg bg-green-700 px-3 py-2 text-white">
                    <button onClick={() => changeQuantity(product.id, -1)}>
                      -
                    </button>
                    <span>{cart[product.id]}</span>
                    <button onClick={() => changeQuantity(product.id, 1)}>
                      +
                    </button>
                  </div>
                </div>
              ))}

              <div className="mt-6 rounded-xl bg-gray-50 p-4">
                <div className="flex justify-between text-lg font-bold">
                  <span>Total Amount</span>
                  <span>₹{total}</span>
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  Delivery charges और अंतिम बिल Checkout पर दिखेंगे।
                </p>
              </div>

              <button
                onClick={() => alert("Checkout अगला चरण है।")}
                className="mt-5 w-full rounded-xl bg-green-700 p-4 font-bold text-white"
              >
                आगे बढ़ें – ₹{total}
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
