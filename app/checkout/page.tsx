
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  mrp: number;
  image: string;
  description: string;
  stock: number;
  active: boolean;
};

type CartItem = Product & {
  quantity: number;
  subtotal: number;
};

const CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vR2LBtzpxxUGLxc8PVhPMY1pnsA9ZwdCsTT4PvV-PQYliAeB9WjCNiYPAmqRE81T8qsrFzYrqy_gCQZ/pub?gid=0&single=true&output=csv";

const UPI_ID = "9559868648@ptaxis";
const WHATSAPP_NUMBER = "919559868648";
const STORE_NAME = "Apna Dukan";
const QR_IMAGE = (upiLink: string) => `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=12&data=${encodeURIComponent(upiLink)}`;
const DELIVERY_CHARGE = 0;

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      row.push(cell.trim());
      cell = "";
    } else if (
      (char === "\n" || char === "\r") &&
      !quoted
    ) {
      if (char === "\r" && text[i + 1] === "\n") i++;

      row.push(cell.trim());

      if (row.some((v) => v !== "")) rows.push(row);

      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  row.push(cell.trim());

  if (row.some((v) => v !== "")) rows.push(row);

  return rows;
}

function getMapsLink(lat: number, lng: number) {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export default function CheckoutPage() {
  const [user, setUser] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");

  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);

  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);

  const [paymentMethod, setPaymentMethod] =
    useState<"UPI" | "COD">("UPI");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [savedOrder, setSavedOrder] = useState<any>(null);

  useEffect(() => {
    async function initialize() {
      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !authData.user) {
          window.location.href = "/login";
          return;
        }

        const currentUser = authData.user;
        setUser(currentUser);

        const metadata = currentUser.user_metadata || {};

        setName(
          metadata.full_name ||
          metadata.name ||
          ""
        );

        setPhone(
          metadata.phone ||
          currentUser.phone ||
          ""
        );

        const savedCart = localStorage.getItem(
          "apna-dukan-cart"
        );

        if (savedCart) {
          try {
            setCart(JSON.parse(savedCart));
          } catch {
            setCart({});
          }
        }

        const response = await fetch(CSV_URL, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Google Sheet लोड नहीं हुई।");
        }

        const csvText = await response.text();
        const rows = parseCSV(csvText);

        if (rows.length < 2) {
          throw new Error("Product सूची खाली है।");
        }

        const headers = rows[0].map((h) =>
          h.trim().toLowerCase()
        );

        const getValue = (
          row: string[],
          key: string
        ) => {
          const index = headers.indexOf(key);
          return index >= 0 ? row[index] || "" : "";
        };

        const loadedProducts: Product[] = rows
          .slice(1)
          .filter((row) =>
            getValue(row, "type").toLowerCase() === "product"
          )
          .map((row) => ({
            id: getValue(row, "id"),
            name: getValue(row, "name"),
            category: getValue(row, "category"),
            price: Number(getValue(row, "price")) || 0,
            mrp: Number(getValue(row, "mrp")) || 0,
            image: getValue(row, "image"),
            description: getValue(row, "description"),
            stock: Number(getValue(row, "stock")) || 0,
            active:
              getValue(row, "active").toUpperCase() === "TRUE",
          }))
          .filter((p) => p.id && p.name && p.active);

        setProducts(loadedProducts);
      } catch (err: any) {
        setError(err.message || "कुछ गलत हो गया।");
      } finally {
        setLoading(false);
      }
    }

    initialize();
  }, []);

  const items: CartItem[] = useMemo(() => {
    return products
      .filter((p) => (cart[p.id] || 0) > 0)
      .map((p) => ({
        ...p,
        quantity: cart[p.id],
        subtotal: p.price * cart[p.id],
      }));
  }, [products, cart]);

  const subtotal = items.reduce(
    (sum, item) => sum + item.subtotal,
    0
  );

  const mrpTotal = items.reduce(
    (sum, item) => sum + item.mrp * item.quantity,
    0
  );

  const discount = Math.max(0, mrpTotal - subtotal);

  const total = subtotal + DELIVERY_CHARGE;

  function changeQuantity(id: string, amount: number) {
    const updated = { ...cart };
    const newQuantity = (updated[id] || 0) + amount;

    if (newQuantity <= 0) {
      delete updated[id];
    } else {
      const product = products.find((p) => p.id === id);

      if (product && newQuantity > product.stock) {
        setError(
          `${product.name} का पर्याप्त Stock उपलब्ध नहीं है।`
        );
        return;
      }

      updated[id] = newQuantity;
    }

    setCart(updated);

    localStorage.setItem(
      "apna-dukan-cart",
      JSON.stringify(updated)
    );

    setError("");
  }

  async function getCurrentLocation() {
    setError("");

    if (!navigator.geolocation) {
      setError("आपका Browser GPS सपोर्ट नहीं करता।");
      return;
    }

    setLocating(true);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        setLatitude(lat);
        setLongitude(lng);

        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=hi`
          );

          if (response.ok) {
            const data = await response.json();
            const a = data.address || {};

            setAddress(
              data.display_name || address
            );

            setCity(
              a.city ||
              a.town ||
              a.village ||
              a.county ||
              city
            );

            setPincode(
              a.postcode || pincode
            );
          }
        } catch {
          // GPS coordinates are still saved.
        }

        setLocating(false);
      },
      (err) => {
        setLocating(false);

        if (err.code === 1) {
          setError(
            "Location Permission दें। Browser में Location Allow करें।"
          );
        } else {
          setError(
            "Location नहीं मिल सकी। दोबारा कोशिश करें।"
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0,
      }
    );
  }

  async function placeOrder() {
    setError("");
    setSuccess("");

    if (!user) {
      setError("पहले Login करें।");
      return;
    }

    if (!items.length) {
      setError("आपका Cart खाली है।");
      return;
    }

    if (!name.trim() || !phone.trim() ||
        !address.trim() || !city.trim() ||
        !pincode.trim()) {
      setError("सभी Customer Details भरना जरूरी है।");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError("सही 10 अंकों का Mobile Number डालें।");
      return;
    }

    if (!/^\d{6}$/.test(pincode.trim())) {
      setError("सही 6 अंकों का PIN Code डालें।");
      return;
    }

    for (const item of items) {
      if (item.quantity > item.stock) {
        setError(`${item.name} का Stock कम है।`);
        return;
      }
    }

    setPlacing(true);

    try {
      const orderItems = items.map((item) => ({
        product_id: item.id,
        name: item.name,
        category: item.category,
        image: item.image,
        price: item.price,
        mrp: item.mrp,
        quantity: item.quantity,
        subtotal: item.subtotal,
      }));

      const mapsLink =
        latitude !== null && longitude !== null
          ? getMapsLink(latitude, longitude)
          : "";

      const orderData = {
        user_id: user.id,
        customer_name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
        latitude,
        longitude,
        maps_link: mapsLink,
        items: orderItems,
        subtotal: subtotal,
        delivery_charge: DELIVERY_CHARGE,
        total_amount: total,
        total: total,
        payment_method: paymentMethod,
        payment_status: "pending",
        status: "pending",
        order_status: "pending",
      };

      const { data, error: orderError } = await supabase
        .from("orders")
        .insert(orderData)
        .select("id")
        .single();

      if (orderError) {
        throw orderError;
      }

      setSavedOrder({
        id: data.id,
        items: orderItems,
        total,
        paymentMethod,
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
        pincode: pincode.trim(),
        mapsLink,
      });

      localStorage.removeItem("apna-dukan-cart");
      setCart({});

      setSuccess(
        "आपका Order सफलतापूर्वक दर्ज हो गया है!"
      );
    } catch (err: any) {
      console.error("Order Error:", err);
      setError(
        err.message || "Order दर्ज नहीं हो सका। दोबारा कोशिश करें।"
      );
    } finally {
      setPlacing(false);
    }
  }

  function sendWhatsAppReceipt() {
    if (!savedOrder) return;

    const message = `
*${STORE_NAME} - ORDER RECEIPT*

Bill No: ${billNumber}\nOrder ID: ${savedOrder.id}

Customer: ${savedOrder.name}
Mobile: ${savedOrder.phone}

Address: ${savedOrder.address}
City: ${savedOrder.city}
PIN: ${savedOrder.pincode}

*ORDER DETAILS*
${savedOrder.items
  .map(
    (item: any) =>
      `${item.name} x ${item.quantity} = ₹${item.subtotal}`
  )
  .join("\n")}

Total Amount: ₹${savedOrder.total}

Payment: ${savedOrder.paymentMethod}
Payment Status: Pending

${savedOrder.mapsLink
  ? "Location: " + savedOrder.mapsLink
  : ""}

Thank you for shopping with Apna Dukan!
    `.trim();

    window.open(
      `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`,
      "_blank"
    );
  }

  const billNumber = savedOrder ? `AD-${String(savedOrder.id).replace(/-/g, "").slice(0, 10).toUpperCase()}` : "";
  const upiLink = savedOrder
    ? `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(STORE_NAME)}&am=${Number(savedOrder.total).toFixed(2)}&cu=INR&tn=${encodeURIComponent("Bill " + billNumber)}`
    : "";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="text-4xl">🛒</div>
          <p className="mt-3 font-bold text-green-700">
            Checkout Loading...
          </p>
        </div>
      </main>
    );
  }

  if (savedOrder) {
    return (
      <main className="min-h-screen bg-gray-50 p-4">
        <div className="mx-auto max-w-xl rounded-2xl bg-white p-6 shadow-sm">
          <div className="text-center">
            <div className="text-6xl">🎉</div>
            <h1 className="mt-4 text-2xl font-black text-green-700">
              Order सफलतापूर्वक दर्ज!
            </h1>
            <p className="mt-2 text-gray-500">
              धन्यवाद! Apna Dukan से खरीदारी करने के लिए।
            </p>
          </div>

          <div className="mt-6 rounded-xl bg-green-50 p-4">
            <p className="text-sm text-gray-500">
              आपका Order ID
            </p>
            <p className="break-all font-bold">
              {savedOrder.id}
            </p>

            <div className="mt-4 flex justify-between font-bold">
              <span>Total Amount</span>
              <span>₹{savedOrder.total}</span>
            </div>

            <p className="mt-2 text-sm">
              Payment Status: Pending
            </p>
          </div>

          {savedOrder.paymentMethod === "UPI" && (
            <div className="mt-5 rounded-xl border p-4">
              <h2 className="font-bold text-lg">
                UPI Payment करें
              </h2>
              <p className="mt-2 text-sm text-gray-500">
                UPI ID: {UPI_ID}
              </p>
              <p className="mt-2 text-2xl font-black text-green-700">
                ₹{savedOrder.total}
              </p>

              <a
                href={upiLink}
                className="mt-4 block rounded-xl bg-green-700 p-4 text-center font-bold text-white"
              >
                Pay Now with UPI
              </a>

              <p className="mt-2 text-xs text-gray-500">
                Payment करने के बाद WhatsApp पर Receipt भेजें।
                Payment अभी स्वतः Verify नहीं हुआ है।
              </p>
            </div>
          )}

          <button
            onClick={sendWhatsAppReceipt}
            className="mt-5 w-full rounded-xl bg-green-600 p-4 font-bold text-white"
          >
            UPI करने के बाद रसीद WhatsApp पर शेयर करें
          </button>

          <a
            href="/"
            className="mt-3 block rounded-xl border p-4 text-center font-bold text-green-700"
          >
            वापस Shopping करें
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 p-4 pb-10">
      <div className="mx-auto max-w-3xl">

        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-black text-green-700">
            🛒 Apna Dukan
          </h1>
          <a href="/cart" className="font-bold text-green-700">
            ← Cart
          </a>
        </header>

        <h2 className="mt-6 text-xl font-black">
          Checkout / ऑर्डर पूरा करें
        </h2>

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mt-4 rounded-xl bg-green-50 p-4 text-green-700">
            {success}
          </div>
        )}

        {/* CUSTOMER DETAILS */}

        <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-extrabold">
            👤 Customer Details
          </h2>

          <label className="mt-4 block text-sm font-semibold">
            पूरा नाम
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="अपना नाम लिखें"
            className="mt-2 w-full rounded-xl border p-3 outline-none focus:border-green-600"
          />

          <label className="mt-4 block text-sm font-semibold">
            मोबाइल नंबर
          </label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10 अंकों का मोबाइल नंबर"
            type="tel"
            maxLength={10}
            className="mt-2 w-full rounded-xl border p-3 outline-none focus:border-green-600"
          />
        </section>

        {/* ADDRESS */}

        <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-extrabold">
            📍 Delivery Address
          </h2>

          <button
            type="button"
            onClick={getCurrentLocation}
            disabled={locating}
            className="mt-4 w-full rounded-xl bg-green-700 p-4 font-bold text-white disabled:opacity-60"
          >
            {locating
              ? "Location प्राप्त हो रही है..."
              : "📍 Use Current Live Location"}
          </button>

          {latitude !== null && longitude !== null && (
            <div className="mt-3 rounded-xl bg-green-50 p-3 text-sm text-green-800">
              <p className="font-bold">
                ✓ Current GPS Location प्राप्त हो गई
              </p>
              <p className="mt-1">
                Latitude: {latitude}
              </p>
              <p>
                Longitude: {longitude}
              </p>
              <a
                href={getMapsLink(latitude, longitude)}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block font-bold underline"
              >
                Google Maps पर देखें
              </a>
            </div>
          )}

          <label className="mt-4 block text-sm font-semibold">
            पूरा पता / House No.
          </label>
          <textarea
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="मकान नंबर, गली, मोहल्ला..."
            rows={3}
            className="mt-2 w-full rounded-xl border p-3 outline-none focus:border-green-600"
          />

          <label className="mt-4 block text-sm font-semibold">
            City / शहर
          </label>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="शहर का नाम"
            className="mt-2 w-full rounded-xl border p-3 outline-none focus:border-green-600"
          />

          <label className="mt-4 block text-sm font-semibold">
            PIN Code
          </label>
          <input
            value={pincode}
            onChange={(e) => setPincode(e.target.value)}
            placeholder="6 अंकों का PIN Code"
            maxLength={6}
            className="mt-2 w-full rounded-xl border p-3 outline-none focus:border-green-600"
          />

          <p className="mt-3 text-xs text-gray-500">
            GPS से मिला पता भी आप अपनी जरूरत के अनुसार बदल सकते हैं।
          </p>
        </section>

        {/* ORDER SUMMARY */}

        <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-extrabold">
            🧾 Order Summary
          </h2>

          {items.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-gray-500">
                आपका Cart खाली है।
              </p>
              <a
                href="/"
                className="mt-4 inline-block rounded-lg bg-green-700 px-5 py-3 font-bold text-white"
              >
                Shopping करें
              </a>
            </div>
          ) : (
            <>
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 border-b py-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">
                      {item.name}
                    </p>
                    <p className="text-sm text-gray-500">
                      ₹{item.price} × {item.quantity}
                    </p>
                    <p className="font-bold text-green-700">
                      ₹{item.subtotal}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 rounded-lg bg-green-700 px-3 py-2 text-white">
                    <button
                      onClick={() => changeQuantity(item.id, -1)}
                    >
                      -
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      onClick={() => changeQuantity(item.id, 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}

              <div className="mt-5 space-y-3">
                <div className="flex justify-between">
                  <span>MRP Total</span>
                  <span>₹{mrpTotal}</span>
                </div>

                <div className="flex justify-between text-green-700">
                  <span>आपकी बचत / Discount</span>
                  <span>- ₹{discount}</span>
                </div>

                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>₹{subtotal}</span>
                </div>

                <div className="flex justify-between">
                  <span>Delivery Charges</span>
                  <span>
                    {DELIVERY_CHARGE === 0
                      ? "FREE"
                      : `₹${DELIVERY_CHARGE}`}
                  </span>
                </div>

                <div className="flex justify-between border-t pt-4 text-xl font-black">
                  <span>Total Amount</span>
                  <span className="text-green-700">
                    ₹{total}
                  </span>
                </div>
              </div>
            </>
          )}
        </section>

        {/* PAYMENT */}

        <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-extrabold">
            💳 Payment Method
          </h2>

          <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-xl border p-4">
            <input
              type="radio"
              checked={paymentMethod === "UPI"}
              onChange={() => setPaymentMethod("UPI")}
              name="payment"
            />
            <div>
              <p className="font-bold">
                UPI Payment
              </p>
              <p className="text-sm text-gray-500">
                Google Pay / PhonePe / Paytm
              </p>
            </div>
          </label>

          <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-xl border p-4">
            <input
              type="radio"
              checked={paymentMethod === "COD"}
              onChange={() => setPaymentMethod("COD")}
              name="payment"
            />
            <div>
              <p className="font-bold">
                Cash on Delivery
              </p>
              <p className="text-sm text-gray-500">
                सामान मिलने पर भुगतान करें
              </p>
            </div>
          </label>
        </section>

        {/* PLACE ORDER */}

        <button
          onClick={placeOrder}
          disabled={placing || items.length === 0}
          className="mt-6 w-full rounded-xl bg-green-700 p-5 text-lg font-black text-white shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
        >
          {placing
            ? "Order दर्ज हो रहा है..."
            : `Confirm Order – ₹${total}`}
        </button>

        <p className="mt-3 text-center text-xs text-gray-500">
          आपका Order सुरक्षित रूप से दर्ज किया जाएगा।
        </p>

      </div>
    </main>
  );
}
