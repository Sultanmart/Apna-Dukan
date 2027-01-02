"use client";

import BackButton from "@/app/components/BackButton";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string; name: string; category?: string; price: number | string;
  mrp?: number | string; image?: string; description?: string;
  stock: number | string; unit?: string; active: boolean | string;
};
type CartItem = Product & { quantity: number; subtotal: number };
type GiftPromotion = { enabled?: boolean; min_order?: number; max_gift_value?: number; selected_gift?: string; gifts?: string[] };

const UPI_ID = "9559868648@ptaxis";
const WHATSAPP_NUMBER = "919559868648"; // India country code +91 + 9559868648
const STORE_NAME = "Apna Dukan";
const DELIVERY_CHARGE = 0;

const money = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const mapsUrl = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;
const upiUrl = (amount: number, note: string) =>
  `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(STORE_NAME)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
const qrUrl = (amount: number, note: string) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(upiUrl(amount, note))}`;

export default function CheckoutPage() {
  const [user, setUser] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [promotion, setPromotion] = useState<GiftPromotion | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"UPI" | "COD">("UPI");
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");
  const [savedOrder, setSavedOrder] = useState<any>(null);

  useEffect(() => {
    let alive = true;
    async function initialize() {
      try {
        const [{ data: authData, error: authError }, response] = await Promise.all([
          supabase.auth.getUser(),
          fetch("/api/catalog", { cache: "no-store" }),
        ]);
        if (authError || !authData.user) {
          window.location.href = "/login";
          return;
        }
        if (!response.ok) throw new Error("Product सूची लोड नहीं हुई।");
        const data = await response.json();
        const loaded: Product[] = (data.products || []).filter((p: Product) =>
          ["true", "1", "yes"].includes(String(p.active).toLowerCase())
        );
        let saved: Record<string, number> = {};
        try {
          const raw = localStorage.getItem("apna-dukan-cart");
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              saved = Object.fromEntries(
                Object.entries(parsed as Record<string, unknown>)
                  .map(([k, v]): [string, number] => [
                    String(k),
                    Math.min(99999, Math.max(0, Number(Number(v || 0).toFixed(3)))),
                  ])
                  .filter(([, quantity]) => quantity > 0)
              );
            }
          }
        } catch { localStorage.removeItem("apna-dukan-cart"); }
        if (!alive) return;
        setUser(authData.user);
        setName(authData.user.user_metadata?.full_name || authData.user.user_metadata?.name || "");
        setPhone(authData.user.user_metadata?.phone || authData.user.phone || "");
        setProducts(loaded);
        setPromotion(data.promotion || null);
        setCart(saved);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Checkout लोड नहीं हुआ।");
      } finally {
        if (alive) setLoading(false);
      }
    }
    initialize();
    return () => { alive = false; };
  }, []);

  const items: CartItem[] = useMemo(() => products
    .filter(p => Number(cart[String(p.id)] || 0) > 0)
    .map(p => ({ ...p, quantity: Number(cart[String(p.id)]), subtotal: Number(p.price) * Number(cart[String(p.id)]) })),
  [products, cart]);
  const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
  const mrpTotal = items.reduce((s, i) => s + Number(i.mrp || i.price) * i.quantity, 0);
  const total = subtotal + DELIVERY_CHARGE;
  const discount = Math.max(0, mrpTotal - subtotal);

  function quantityStep(unit?: string) {
    const normalized = String(unit || "piece").toLowerCase();
    if (normalized === "kg" || normalized === "litre") return 0.25;
    if (normalized === "gram" || normalized === "ml") return 50;
    return 1;
  }

  function setManualQuantity(id: string, raw: string) { const product=products.find(p=>String(p.id)===String(id)); if(!product)return; if(raw.trim()===""){const next={...cart};delete next[id];setCart(next);localStorage.setItem("apna-dukan-cart",JSON.stringify(next));return;} const quantity=Number(raw); const maxQuantity=["gram","ml"].includes(String(product.unit||"").toLowerCase())?99999:99; if(!Number.isFinite(quantity)||quantity<0||quantity>Math.min(maxQuantity,Number(product.stock)))return; const next={...cart}; if(quantity===0)delete next[id];else next[id]=Number(quantity.toFixed(3));setCart(next);localStorage.setItem("apna-dukan-cart",JSON.stringify(next)); }

  function changeQuantity(id: string, direction: number) {
    const product = products.find(p => String(p.id) === String(id));
    const next = Number(((Number(cart[id]) || 0) + direction * quantityStep(product?.unit)).toFixed(3));
    const maxQuantity = product && ["gram","ml"].includes(String(product.unit || "").toLowerCase()) ? 99999 : 99;
    if (next > maxQuantity) {
      setError("एक सामान की अधिकतम मात्रा 99 है।");
      return;
    }
    if (next > 0 && (!product || next > Number(product.stock))) {
      setError(`${product?.name || "इस सामान"} का पर्याप्त स्टॉक नहीं है।`);
      return;
    }
    const updated = { ...cart };
    if (next <= 0) delete updated[id]; else updated[id] = next;
    setCart(updated);
    localStorage.setItem("apna-dukan-cart", JSON.stringify(updated));
    setError("");
  }

  function getCurrentLocation() {
    setError("");
    if (!navigator.geolocation) { setError("इस Browser में GPS उपलब्ध नहीं है।"); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async pos => {
      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      setLatitude(lat); setLongitude(lng);
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=hi`);
        if (r.ok) {
          const d = await r.json(), a = d.address || {};
          setAddress(d.display_name || "");
          setCity(a.city || a.town || a.village || a.county || "");
          setPincode(a.postcode || "");
        }
      } catch { /* Coordinates are still retained. */ }
      setLocating(false);
    }, e => {
      setLocating(false);
      setError(e.code === 1 ? "Browser में Location permission Allow करें।" : "Location नहीं मिल सकी, दोबारा कोशिश करें।");
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }

  async function placeOrder() {
    setError("");
    if (placing) return;
    if (!user) { window.location.href = "/login"; return; }
    if (!items.length) { setError("Cart में कोई सामान नहीं है। पहले Shopping करके सामान जोड़ें।"); return; }
    if (!name.trim() || !phone.trim() || !address.trim() || !city.trim() || !pincode.trim()) {
      setError("नाम, मोबाइल, पूरा पता, शहर और PIN Code भरें।"); return;
    }
    if (!/^[6-9]\d{9}$/.test(phone.trim())) { setError("सही 10 अंकों का मोबाइल नंबर डालें।"); return; }
    if (!/^\d{6}$/.test(pincode.trim())) { setError("सही 6 अंकों का PIN Code डालें।"); return; }

    setPlacing(true);
    try {
      const stockResponse = await fetch("/api/catalog", { cache: "no-store" });
      if (!stockResponse.ok) throw new Error("Stock जाँच नहीं हो पाई।");
      const latest = await stockResponse.json();
      for (const item of items) {
        const p = (latest.products || []).find((x: Product) => String(x.id) === String(item.id));
        if (!p || !["true", "1", "yes"].includes(String(p.active).toLowerCase()) || Number(p.stock) < item.quantity)
          throw new Error(`${item.name} का पर्याप्त स्टॉक उपलब्ध नहीं है।`);
        if (Number(p.price) !== Number(item.price)) throw new Error(`${item.name} की कीमत बदल गई है। Cart दोबारा चेक करें।`);
      }
      const billItems = items.map(i => ({
        product_id: i.id, name: i.name, category: i.category || "",
        image: i.image || "", price: Number(i.price), mrp: Number(i.mrp || i.price),
        quantity: i.quantity, unit: i.unit || "piece", subtotal: i.subtotal,
      }));
      const mapsLink = latitude !== null && longitude !== null ? mapsUrl(latitude, longitude) : "";
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) throw new Error("Login session समाप्त हो गई है। दोबारा Login करें।");
      const orderResponse = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          customer_name: name.trim(), phone: phone.trim(), address: address.trim(),
          city: city.trim(), pincode: pincode.trim(), latitude, longitude,
          maps_link: mapsLink, items: billItems, payment_method: paymentMethod,
        }),
      });
      const orderData = await orderResponse.json();
      if (!orderResponse.ok) throw new Error(orderData.error || "Order दर्ज नहीं हो सका।");
      const data = { id: orderData.order.id };

      const order = {
        id: data.id, bill: "AD-" + String(data.id).replace(/-/g, "").slice(0, 10).toUpperCase(),
        items: billItems, total, paymentMethod, name: name.trim(), phone: phone.trim(),
        address: address.trim(), city: city.trim(), pincode: pincode.trim(), mapsLink, freeGift: orderData.order.free_gift || null,
      };
      setSavedOrder(order);
      localStorage.removeItem("apna-dukan-cart");
      setCart({});
    } catch (e: any) {
      setError(e?.message || "Order दर्ज नहीं हो सका।");
    } finally { setPlacing(false); }
  }

  function shareWhatsApp() {
    if (!savedOrder) return;
    const message = [
      `*${STORE_NAME} - BILL / ORDER RECEIPT*`,
      `Bill No: ${savedOrder.bill}`,
      `Order ID: ${savedOrder.id}`,
      `Customer: ${savedOrder.name}`,
      `Mobile: ${savedOrder.phone}`,
      `Address: ${savedOrder.address}, ${savedOrder.city} - ${savedOrder.pincode}`,
      "*ITEM DETAILS*",
      ...savedOrder.items.map((i: any) => `${i.name} x ${i.quantity} = ₹${i.subtotal}`),
      `Total: ₹${savedOrder.total}`,
      savedOrder.freeGift ? `FREE GIFT: ${savedOrder.freeGift.name} (₹${savedOrder.freeGift.value})` : "",
      `Payment: ${savedOrder.paymentMethod} (Pending confirmation)`,
      savedOrder.mapsLink ? `Location: ${savedOrder.mapsLink}` : "",
      "Thank you for shopping with Apna Dukan!",
    ].filter(Boolean).join("\n");
    window.location.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  }

  if (loading) return <main className="min-h-screen grid place-items-center bg-gray-50"><p className="font-bold text-green-700">Checkout लोड हो रहा है...</p></main>;

  if (savedOrder) return (
    <main className="min-h-screen bg-gray-50 p-4"><div className="mx-auto max-w-xl rounded-2xl bg-white p-6 shadow">
      <div className="text-center"><div className="text-5xl">🎉</div><h1 className="mt-3 text-2xl font-black text-green-700">Order दर्ज हो गया!</h1><p className="mt-2 text-sm text-gray-500">Payment की पुष्टि Admin या Delivery Boy करेगा।</p></div>
      {savedOrder.freeGift && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-center"><p className="text-2xl">🎁</p><p className="font-black text-amber-900">आपका FREE GIFT</p><p className="mt-1 text-lg font-bold">{savedOrder.freeGift.name}</p><p className="text-xs text-amber-800">Value {money(savedOrder.freeGift.value)} · आपकी तरफ से बिल्कुल FREE</p></div>}
      <div className="mt-5 rounded-xl bg-green-50 p-4"><p className="text-xs text-gray-500">Bill Number</p><p className="text-xl font-black">{savedOrder.bill}</p><p className="mt-2 break-all text-xs text-gray-500">Order ID: {savedOrder.id}</p><div className="mt-3 flex justify-between text-lg font-black"><span>Total</span><span>{money(savedOrder.total)}</span></div><p className="mt-1 text-sm">Payment Status: Pending</p></div>
      {savedOrder.paymentMethod === "UPI" && <section className="mt-5 rounded-xl border p-4 text-center"><h2 className="text-lg font-black">UPI से भुगतान करें</h2><p className="mt-1 text-sm">UPI ID: {UPI_ID}</p><p className="my-3 text-2xl font-black text-green-700">{money(savedOrder.total)}</p><img src={qrUrl(savedOrder.total, "Apna Dukan " + savedOrder.bill)} alt="UPI Payment QR" className="mx-auto h-64 w-64 max-w-full" /><a href={upiUrl(savedOrder.total, "Apna Dukan " + savedOrder.bill)} className="mt-3 block rounded-xl bg-green-700 p-4 font-bold text-white">UPI App खोलें और Pay करें</a><p className="mt-2 text-xs text-gray-500">QR स्कैन करें या UPI App खोलें। भुगतान के बाद नीचे WhatsApp पर बिल खुद शेयर करें। Payment अपने-आप verify नहीं होगा।</p></section>}
      <button onClick={shareWhatsApp} className="mt-5 w-full rounded-xl bg-green-600 p-4 font-bold text-white">WhatsApp पर Bill Share करें</button>
      <a href="/" className="mt-3 block rounded-xl border p-4 text-center font-bold text-green-700">Shopping जारी रखें</a>
    </div></main>
  );

  return <main className="min-h-screen bg-gray-50 p-4 pb-10"><div className="mx-auto max-w-3xl">
    <BackButton fallback="/cart" label="Cart पर वापस जाएँ" />
    <header className="flex items-center justify-between"><h1 className="text-2xl font-black text-green-700">🛒 Apna Dukan — Checkout</h1><a href="/cart" className="font-bold text-green-700">← Cart</a></header>
    {error && <div className="mt-4 rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{error}</div>}
    <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm"><h2 className="text-lg font-black">👤 Customer Details</h2>
      <label className="mt-4 block text-sm font-semibold">पूरा नाम</label><input value={name} onChange={e=>setName(e.target.value)} className="mt-2 w-full rounded-xl border p-3" placeholder="अपना नाम"/>
      <label className="mt-4 block text-sm font-semibold">मोबाइल नंबर</label><input value={phone} onChange={e=>setPhone(e.target.value.replace(/\D/g,"").slice(0,10))} maxLength={10} type="tel" className="mt-2 w-full rounded-xl border p-3" placeholder="10 अंकों का मोबाइल"/>
    </section>
    <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm"><h2 className="text-lg font-black">📍 Delivery Address</h2>
      <button type="button" onClick={getCurrentLocation} disabled={locating} className="mt-4 w-full rounded-xl bg-green-700 p-3 font-bold text-white disabled:opacity-50">{locating ? "Location मिल रही है..." : "📍 Use Current Location"}</button>
      {latitude !== null && longitude !== null && <p className="mt-2 text-sm text-green-700">Location मिल गई — <a className="underline" target="_blank" rel="noreferrer" href={mapsUrl(latitude,longitude)}>Map देखें</a></p>}
      <label className="mt-4 block text-sm font-semibold">पूरा पता / House No.</label><textarea value={address} onChange={e=>setAddress(e.target.value)} rows={3} className="mt-2 w-full rounded-xl border p-3" placeholder="मकान नंबर, गली, मोहल्ला"/>
      <label className="mt-4 block text-sm font-semibold">City</label><input value={city} onChange={e=>setCity(e.target.value)} className="mt-2 w-full rounded-xl border p-3" placeholder="शहर"/>
      <label className="mt-4 block text-sm font-semibold">PIN Code</label><input value={pincode} onChange={e=>setPincode(e.target.value.replace(/\D/g,"").slice(0,6))} maxLength={6} className="mt-2 w-full rounded-xl border p-3" placeholder="6 अंकों का PIN"/>
    </section>
    <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm"><h2 className="text-lg font-black">🧾 Order Summary ({items.reduce((s,i)=>s+i.quantity,0)} items)</h2>
      {!items.length ? <div className="py-8 text-center"><p className="font-semibold text-red-600">Cart में सामान नहीं मिला।</p><p className="mt-1 text-sm text-gray-500">कृपया Shopping पेज पर सामान Add करें।</p><a href="/cart" className="mt-3 inline-block rounded-lg bg-green-700 px-5 py-3 font-bold text-white">Cart खोलें</a></div> :
      <>{items.map(i=><div key={i.id} className="flex items-center justify-between gap-3 border-b py-3"><div className="flex min-w-0 items-center gap-3">{i.image ? <img src={i.image} alt={i.name} className="h-14 w-14 rounded-lg object-contain"/> : <span className="text-3xl">🛍️</span>}<div><p className="font-bold">{i.name}</p><p className="text-sm text-gray-500">{money(Number(i.price))} × {i.quantity} {i.unit || "piece"} = {money(i.subtotal)}</p></div></div><div className="flex items-center gap-3 rounded-lg bg-green-700 px-3 py-2 text-white"><button type="button" aria-label="Quantity decrease" onClick={()=>changeQuantity(String(i.id),-1)} className="px-1 font-black">−</button><input aria-label={"Manual quantity for "+i.name} type="number" min="0" max={Number(i.stock)} step="0.001" value={i.quantity} onChange={e=>setManualQuantity(String(i.id),e.target.value)} className="w-20 rounded bg-white px-1 py-1 text-center text-sm font-bold text-green-800"/><span className="text-xs font-bold">{i.unit||"piece"}</span><button type="button" aria-label="Quantity increase" disabled={i.quantity + quantityStep(i.unit) > Math.min(["gram","ml"].includes(String(i.unit||"").toLowerCase())?99999:99, Number(i.stock)) + 0.000001} onClick={()=>changeQuantity(String(i.id),1)} className="px-1 font-black disabled:opacity-40">+</button></div></div>)}
      <div className="mt-4 space-y-2 text-sm"><div className="flex justify-between"><span>MRP Total</span><span>{money(mrpTotal)}</span></div><div className="flex justify-between text-green-700"><span>Discount</span><span>− {money(discount)}</span></div><div className="flex justify-between"><span>Subtotal</span><span>{money(subtotal)}</span></div><div className="flex justify-between"><span>Delivery</span><span>FREE</span></div><div className="flex justify-between border-t pt-3 text-xl font-black"><span>Total Amount</span><span className="text-green-700">{money(total)}</span></div>
      {promotion?.enabled && promotion.selected_gift && <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm"><p className="font-bold text-amber-900">🎁 {subtotal >= Number(promotion.min_order ?? 500) ? `आपको ${String(promotion.selected_gift).split("|")[0].trim()} FREE मिलेगा!` : `${money(Math.max(0, Number(promotion.min_order ?? 500)-subtotal))} और जोड़ें और ${String(promotion.selected_gift).split("|")[0].trim()} FREE पाएं`}</p><p className="mt-1 text-xs text-amber-800">₹{Number(promotion.min_order ?? 500)} के order पर Admin द्वारा चुना गया {String(promotion.selected_gift).split("|")[0].trim()} बिल्कुल FREE मिलेगा।</p></div>}</div></>}
    </section>
    <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm"><h2 className="text-lg font-black">💳 Payment Method</h2>
      <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-xl border p-4"><input type="radio" name="payment" checked={paymentMethod==="UPI"} onChange={()=>setPaymentMethod("UPI")}/><span><b>UPI Payment</b><small className="block text-gray-500">Google Pay / PhonePe / Paytm</small></span></label>
      {paymentMethod==="UPI" && <div className="mt-3 rounded-xl bg-green-50 p-4 text-center"><p className="font-bold">UPI ID: {UPI_ID}</p><p className="mt-1 text-2xl font-black text-green-700">{money(total)}</p>{total>0 && <img src={qrUrl(total,"Apna Dukan Order Payment")} alt="UPI QR" className="mx-auto mt-3 h-52 w-52 max-w-full"/>}<a href={upiUrl(total,"Apna Dukan Order Payment")} className="mt-3 block rounded-xl bg-green-700 p-3 font-bold text-white">UPI App खोलें</a><p className="mt-2 text-xs text-gray-600">Order Confirm करने के बाद भी QR और Pay विकल्प मिलेगा। भुगतान की पुष्टि Admin या Delivery Boy करेगा।</p></div>}
      <label className="mt-3 flex cursor-pointer items-center gap-3 rounded-xl border p-4"><input type="radio" name="payment" checked={paymentMethod==="COD"} onChange={()=>setPaymentMethod("COD")}/><span><b>Cash on Delivery</b><small className="block text-gray-500">सामान मिलने पर भुगतान करें</small></span></label>
    </section>
    <button type="button" onClick={placeOrder} disabled={placing || items.length===0} className="mt-6 w-full rounded-xl bg-green-700 p-5 text-lg font-black text-white shadow disabled:cursor-not-allowed disabled:opacity-50">{placing ? "Order दर्ज हो रहा है..." : `Confirm Order — ${money(total)}`}</button>
    <p className="mt-3 text-center text-xs text-gray-500">UPI भुगतान की स्थिति Admin या Delivery Boy द्वारा अपडेट होगी।</p>
  </div></main>;
}
