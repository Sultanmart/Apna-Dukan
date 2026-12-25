
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string;
  name: string;
  category: string;
  price: string;
  mrp: string;
  image: string;
  stock: string;
  active: string;
};

export default function CheckoutPage() {
  const [user, setUser] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");

  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    async function initialize() {
      try {
        const { data: authData } =
          await supabase.auth.getUser();

        if (!authData.user) {
          window.location.href = "/login";
          return;
        }

        setUser(authData.user);

        const metadata = authData.user.user_metadata || {};

        setName(
          metadata.full_name ||
          metadata.name ||
          ""
        );

        setPhone(
          metadata.phone ||
          metadata.phone_number ||
          ""
        );

        const saved = localStorage.getItem("apna-dukan-cart");

        if (saved) {
          setCart(JSON.parse(saved));
        }

        const response = await fetch("/api/catalog", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Products load nahi hue.");
        }

        const data = await response.json();

        setProducts(
          (data.products || []).filter(
            (p: Product) =>
              String(p.active).toLowerCase() === "true"
          )
        );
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

    initialize();
  }, []);

  const items = products
    .filter((p) => (cart[p.id] || 0) > 0)
    .map((p) => ({
      product_id: p.id,
      name: p.name,
      image: p.image,
      price: Number(p.price),
      mrp: Number(p.mrp || p.price),
      quantity: cart[p.id],
      subtotal: Number(p.price) * cart[p.id],
    }));

  const subtotal = items.reduce(
    (sum, item) => sum + item.subtotal,
    0
  );

  const deliveryCharge = 0;
  const total = subtotal + deliveryCharge;

  const money = (amount: number) =>
    "₹" + amount.toLocaleString("en-IN");

  async function placeOrder() {
    if (!user) {
      window.location.href = "/login";
      return;
    }

    if (!name.trim() || !phone.trim() ||
        !address.trim() || !city.trim() ||
        !pincode.trim()) {
      setError("कृपया सभी जानकारी भरें।");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError("सही 10 अंकों का मोबाइल नंबर डालें।");
      return;
    }

    if (!/^\d{6}$/.test(pincode.trim())) {
      setError("सही 6 अंकों का PIN Code डालें।");
      return;
    }

    if (items.length === 0) {
      setError("आपका Cart खाली है।");
      return;
    }

    setPlacing(true);
    setError("");

    try {
      // Check latest stock before ordering
      const response = await fetch("/api/catalog", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Stock check नहीं हो पाया।");
      }

      const latestData = await response.json();
      const latestProducts: Product[] =
        latestData.products || [];

      for (const item of items) {
        const latest = latestProducts.find(
          (p) => p.id === item.product_id
        );

        if (
          !latest ||
          String(latest.active).toLowerCase() !== "true" ||
          Number(latest.stock) < item.quantity
        ) {
          throw new Error(
            `${item.name} का पर्याप्त Stock उपलब्ध नहीं है।`
          );
        }

        if (Number(latest.price) !== item.price) {
          throw new Error(
            `${item.name} की कीमत बदल गई है। कृपया Cart दोबारा चेक करें।`
          );
        }
      }

      // Save order in Supabase
      const { data, error: orderError } = await supabase
        .from("orders")
        .insert({
          user_id: user.id,
          customer_name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
          items: items,
          subtotal: subtotal,
          delivery_charge: deliveryCharge,
          total: total,
          payment_method: "COD",
          payment_status: "Pending",
          order_status: "Placed",
        })
        .select("id")
        .single();

      if (orderError) throw orderError;

      localStorage.removeItem("apna-dukan-cart");
      setCart({});

      setSuccess(data.id);
    } catch (err: any) {
      setError(
        err.message || "Order place नहीं हो पाया।"
      );
    } finally {
      setPlacing(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 p-10 text-center">
        <p className="text-xl font-bold">
          Checkout लोड हो रहा है...
        </p>
      </main>
    );
  }

  if (success) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50 p-5">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-lg">
          <div className="text-6xl">🎉</div>

          <h1 className="mt-4 text-2xl font-black text-green-700">
            Order Successfully Placed!
          </h1>

          <p className="mt-3 text-gray-600">
            आपका Order सफलतापूर्वक दर्ज हो गया है।
          </p>

          <p className="mt-4 break-all rounded-lg bg-gray-100 p-3 text-sm">
            Order ID: {success}
          </p>

          <p className="mt-4 font-bold">
            Payment: Cash on Delivery
          </p>

          <a
            href="/profile"
            className="mt-6 block rounded-xl bg-green-700 p-4 font-bold text-white"
          >
            My Account देखें
          </a>

          <a
            href="/"
            className="mt-4 block font-bold text-green-700"
          >
            Shopping जारी रखें
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 p-4">
      <div className="mx-auto max-w-4xl">

        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-black text-green-700">
            📦 Checkout
          </h1>

          <a href="/cart" className="font-bold text-green-700">
            ← Cart
          </a>
        </div>

        {error && (
          <div className="mt-5 rounded-xl bg-red-100 p-4 text-sm font-semibold text-red-700">
            {error}
          </div>
        )}

        {/* CUSTOMER DETAILS */}
        <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="mb-5 text-xl font-black">
            Customer Details
          </h2>

          <div className="space-y-4">

            <div>
              <label className="mb-2 block text-sm font-bold">
                पूरा नाम
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="अपना नाम लिखें"
                className="w-full rounded-xl border p-3 outline-none focus:border-green-600"
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold">
                मोबाइल नंबर
              </label>
              <input
                type="tel"
                maxLength={10}
                value={phone}
                onChange={(e) =>
                  setPhone(e.target.value.replace(/\D/g, ""))
                }
                placeholder="10 अंकों का मोबाइल नंबर"
                className="w-full rounded-xl border p-3 outline-none focus:border-green-600"
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold">
                पूरा Delivery Address
              </label>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House No., मोहल्ला, गली आदि"
                rows={3}
                className="w-full rounded-xl border p-3 outline-none focus:border-green-600"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-bold">
                  City
                </label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="शहर"
                  className="w-full rounded-xl border p-3 outline-none focus:border-green-600"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold">
                  PIN Code
                </label>
                <input
                  value={pincode}
                  maxLength={6}
                  onChange={(e) =>
                    setPincode(e.target.value.replace(/\D/g, ""))
                  }
                  placeholder="6 अंकों का PIN"
                  className="w-full rounded-xl border p-3 outline-none focus:border-green-600"
                  required
                />
              </div>
            </div>

          </div>
        </section>

        {/* ORDER SUMMARY */}
        <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-xl font-black">
            Order Summary
          </h2>

          {items.length === 0 ? (
            <div className="py-8 text-center">
              <p>आपका Cart खाली है।</p>
              <a href="/" className="mt-3 inline-block font-bold text-green-700">
                Shopping शुरू करें
              </a>
            </div>
          ) : (
            <>
              {items.map((item) => (
                <div
                  key={item.product_id}
                  className="flex justify-between gap-3 border-b py-3"
                >
                  <div className="flex items-center gap-3">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-14 w-14 rounded-lg bg-green-50 object-contain"
                      />
                    ) : (
                      <span className="text-3xl">🛍️</span>
                    )}

                    <div>
                      <p className="font-bold">{item.name}</p>
                      <p className="text-sm text-gray-500">
                        Qty: {item.quantity}
                      </p>
                    </div>
                  </div>

                  <p className="font-bold">
                    {money(item.subtotal)}
                  </p>
                </div>
              ))}

              <div className="mt-5 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{money(subtotal)}</span>
                </div>

                <div className="flex justify-between">
                  <span>Delivery Charges</span>
                  <span className="text-green-700">
                    FREE
                  </span>
                </div>

                <div className="flex justify-between border-t pt-3 text-lg font-black">
                  <span>Total Amount</span>
                  <span className="text-green-700">
                    {money(total)}
                  </span>
                </div>
              </div>
            </>
          )}
        </section>

        {/* PAYMENT */}
        <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="text-xl font-black">
            Payment Method
          </h2>

          <div className="mt-4 rounded-xl border-2 border-green-700 bg-green-50 p-4">
            <p className="font-bold">
              💵 Cash on Delivery (COD)
            </p>
            <p className="mt-1 text-sm text-gray-600">
              सामान मिलने पर भुगतान करें।
            </p>
          </div>
        </section>

        {/* PLACE ORDER */}
        <button
          onClick={placeOrder}
          disabled={placing || items.length === 0}
          className="mt-6 w-full rounded-xl bg-green-700 p-4 text-lg font-black text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {placing
            ? "Order Place हो रहा है..."
            : `Place Order – ${money(total)}`}
        </button>

        <p className="mt-3 text-center text-xs text-gray-500">
          Apna Dukan में खरीदारी करने के लिए धन्यवाद!
        </p>

      </div>
    </main>
  );
}
