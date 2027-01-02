
"use client";

import BottomNav from "@/app/components/BottomNav";

import BackButton from "@/app/components/BackButton";

import { useEffect, useState } from "react";

type Product = {
  type: string;
  id: string;
  name: string;
  category: string;
  price: string;
  mrp: string;
  discount: string;
  image: string;
  description: string;
  stock: string;
  unit?: string;
  active: string;
  trending: string;
  sort: string;
  link: string;
};

export default function CartPage() {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("apna-dukan-cart");
      if (saved) setCart(JSON.parse(saved));
    } catch {
      localStorage.removeItem("apna-dukan-cart");
    }

    async function loadProducts() {
      try {
        const response = await fetch("/api/catalog", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Products load nahi ho paaye.");
        }

        const data = await response.json();
        setProducts(data.products || []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "कुछ गलत हो गया।"
        );
      } finally {
        setLoading(false);
      }
    }

    loadProducts();
  }, []);

  function updateCart(updated: Record<string, number>) {
    setCart(updated);
    localStorage.setItem(
      "apna-dukan-cart",
      JSON.stringify(updated)
    );
  }

  function quantityStep(unit?: string) {
    const normalized = String(unit || "piece").toLowerCase();
    if (normalized === "kg" || normalized === "litre") return 0.25;
    if (normalized === "gram" || normalized === "ml") return 50;
    return 1;
  }

  function setManualQuantity(id: string, raw: string) { const product=products.find(p=>p.id===id); if(!product)return; if(raw.trim()===""){const updated={...cart};delete updated[id];updateCart(updated);return;} const quantity=Number(raw); const maxQuantity=["gram","ml"].includes(String(product.unit||"").toLowerCase())?99999:99; if(!Number.isFinite(quantity)||quantity<0||quantity>Math.min(maxQuantity,Number(product.stock||0)))return; const updated={...cart}; if(quantity===0)delete updated[id];else updated[id]=Number(quantity.toFixed(3)); updateCart(updated); }

  function changeQuantity(id: string, direction: number) {
    const product = products.find((p) => p.id === id);
    if (!product) return;

    const quantity = Number(((cart[id] || 0) + direction * quantityStep(product.unit)).toFixed(3));
    const stock = Number(product.stock || 0);

    if (quantity > stock) {
      alert("माफ कीजिए, इतना Stock उपलब्ध नहीं है।");
      return;
    }

    const updated = { ...cart };

    if (quantity <= 0) {
      delete updated[id];
    } else {
      updated[id] = quantity;
    }

    updateCart(updated);
  }

  function clearCart() {
    if (!confirm("क्या आप पूरा Cart खाली करना चाहते हैं?")) {
      return;
    }

    updateCart({});
  }

  const items = products.filter(
    (product) =>
      (cart[product.id] || 0) > 0
  );

  const total = items.reduce(
    (sum, product) =>
      sum +
      Number(product.price || 0) *
      cart[product.id],
    0
  );

  const mrpTotal = items.reduce(
    (sum, product) =>
      sum +
      Number(product.mrp || product.price || 0) *
      cart[product.id],
    0
  );

  const savings = mrpTotal - total;

  const cartCount = Object.values(cart).reduce(
    (sum, quantity) => sum + quantity,
    0
  );

  const money = (value: number) =>
    "₹" + value.toLocaleString("en-IN");

  return (
    <main className="min-h-screen bg-gray-50 p-3 pb-40 sm:p-5 sm:pb-40">
      <BackButton fallback="/" />
      <div className="mx-auto max-w-4xl">

        {/* HEADER */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img
              src="/logo.webp"
              alt="Apna Dukan"
              className="h-10 w-10 object-contain"
            />
            <div>
              <h1 className="text-2xl font-black text-green-700">
                My Cart
              </h1>
              <p className="text-xs text-gray-500">
                {cartCount} सामान
              </p>
            </div>
          </div>

          <a
            href="/"
            className="rounded-lg border border-green-700 px-3 py-2 text-sm font-bold text-green-700"
          >
            ← Shopping
          </a>
        </div>

        {/* CART CONTENT */}
        <div className="mt-6 rounded-2xl bg-white p-4 shadow-sm sm:p-6">

          {loading ? (
            <div className="py-16 text-center">
              <p className="text-4xl">🛒</p>
              <p className="mt-3 font-semibold">
                आपका Cart लोड हो रहा है...
              </p>
            </div>
          ) : error ? (
            <div className="py-10 text-center text-red-600">
              {error}
              <button
                onClick={() => window.location.reload()}
                className="mt-3 block w-full font-bold"
              >
                Retry
              </button>
            </div>
          ) : items.length === 0 ? (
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
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-black">
                  आपके सामान ({cartCount})
                </h2>

                <button
                  onClick={clearCart}
                  className="text-sm font-bold text-red-600"
                >
                  Cart खाली करें
                </button>
              </div>

              {/* PRODUCTS */}
              {items.map((product) => {
                const quantity = cart[product.id];
                const price = Number(product.price || 0);
                const mrp = Number(product.mrp || price);
                const stock = Number(product.stock || 0);

                return (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-3 border-b py-4"
                  >
                    <div className="flex min-w-0 items-center gap-3">

                      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-green-50">
                        {product.image ? (
                          <img
                            src={product.image}
                            alt={product.name}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span className="text-3xl">🛍️</span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <h3 className="font-bold">
                          {product.name}
                        </h3>

                        <p className="text-xs text-gray-500">
                          {product.category}
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="font-black text-green-700">
                            {money(price)}
                          </span>

                          {mrp > price && (
                            <span className="text-xs text-gray-400 line-through">
                              {money(mrp)}
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-xs text-gray-500">
                          Quantity: {quantity} {product.unit || "piece"} · Subtotal: {money(price * quantity)}
                        </p>
                      </div>
                    </div>

                    {/* QUANTITY */}
                    <div className="flex shrink-0 items-center gap-3 rounded-lg bg-green-700 px-3 py-2 text-white">
                      <button
                        onClick={() =>
                          changeQuantity(product.id, -1)
                        }
                        className="font-bold"
                      >
                        −
                      </button>

                      <input aria-label={"Manual quantity for "+product.name} type="number" min="0" max={stock} step="0.001" value={quantity} onChange={e=>setManualQuantity(product.id,e.target.value)} className="w-20 rounded bg-white px-1 py-1 text-center text-sm font-bold text-green-800"/><span className="text-xs font-bold">{product.unit||"piece"}</span>

                      <button
                        onClick={() =>
                          changeQuantity(product.id, 1)
                        }
                        disabled={quantity >= stock}
                        className="font-bold disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* BILL */}
              <div className="mt-6 rounded-xl bg-gray-50 p-4">
                <h2 className="mb-4 text-lg font-black">
                  Bill Details
                </h2>

                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span>MRP Total</span>
                    <span>{money(mrpTotal)}</span>
                  </div>

                  <div className="flex justify-between text-green-700">
                    <span>आपकी बचत</span>
                    <span>- {money(savings)}</span>
                  </div>

                  <div className="flex justify-between">
                    <span>Delivery Charges</span>
                    <span className="text-gray-500">
                      Checkout पर निर्धारित होंगे
                    </span>
                  </div>

                  <div className="flex justify-between border-t pt-3 text-lg font-black">
                    <span>Total Amount</span>
                    <span className="text-green-700">
                      {money(total)}
                    </span>
                  </div>
                </div>
              </div>

              {/* CHECKOUT */}
              <a
                href="/checkout"
                className="fixed bottom-[calc(68px+env(safe-area-inset-bottom))] left-3 right-3 z-40 mx-auto block max-w-4xl rounded-xl bg-green-700 p-4 text-center font-black text-white shadow-xl hover:bg-green-800 md:static md:mt-5 md:max-w-none md:shadow-none"
              >
                आगे बढ़ें – {money(total)} →
              </a>

              <p className="mt-3 text-center text-xs text-gray-500">
                आपका Cart सुरक्षित रूप से सेव है।
              </p>
            </>
          )}
        </div>

        <div className="mt-6 text-center">
          <a
            href="/"
            className="font-bold text-green-700"
          >
            ← और खरीदारी करें
          </a>
        </div>

      </div>
    <BottomNav />
      </main>
  );
}
