
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import BottomNav from "./components/BottomNav";
import InstallApp from "./components/InstallApp";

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
  name_hi?: string; name_en?: string; name_hinglish?: string;
  category_hi?: string; category_en?: string; category_hinglish?: string;
};

type CatalogItem = {
  type: string;
  id: string;
  name: string;
  description?: string;
  image?: string;
  active?: string;
  sort?: string;
  link?: string;
  name_hi?: string; name_en?: string; name_hinglish?: string;
};

const emojiMap: Record<string, string> = {
  "सब्जियां": "🥦",
  "फल": "🍎",
  "दूध और डेयरी": "🥛",
  "किराना": "🛒",
  "बेकरी": "🍞",
  "मसाले": "🌶️",
  "चाय और कॉफी": "☕",
  "स्नैक्स": "🍿",
  "पेय पदार्थ": "🥤",
  "होम केयर": "🧹",
  "पर्सनल केयर": "🧴",
};

const money = (value: number) =>
  "₹" + value.toLocaleString("en-IN");

const isTrue = (value?: string) =>
  ["true", "yes", "1"].includes(
    String(value || "").toLowerCase()
  );

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CatalogItem[]>([]);
  const [banners, setBanners] = useState<CatalogItem[]>([]);
  const [promotion, setPromotion] = useState<any>({ enabled: true, min_order: 500, max_gift_value: 10 });

  const [cart, setCart] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [language, setLanguage] = useState("hi");
  const [sortOrder, setSortOrder] = useState("recommended");
  const [availableOnly, setAvailableOnly] = useState(false);

  const [user, setUser] = useState<any>(null);
  const [userName, setUserName] = useState("Customer");
  const [showProfileEdit, setShowProfileEdit] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bannerIndex, setBannerIndex] = useState(0);

  useEffect(() => { const savedLanguage=localStorage.getItem("apna-dukan-language"); if(savedLanguage==="hi"||savedLanguage==="en"||savedLanguage==="hinglish") setLanguage(savedLanguage); }, []);
  const localized = (item:any, field:string, fallback:string) => item?.[field+"_"+language] || fallback;
  const labels = ({hi:{search:"सामान खोजें...",categories:"श्रेणियाँ",all:"सभी सामान",offer:"मुफ्त उपहार पाएं",cart:"आगे बढ़ें",out:"स्टॉक खत्म",add:"जोड़ें +"},en:{search:"Search products...",categories:"Categories",all:"All products",offer:"Get a free gift",cart:"Continue",out:"Out of stock",add:"ADD +"},hinglish:{search:"Samaan search karein...",categories:"Categories",all:"Saara samaan",offer:"Free gift paayein",cart:"Aage badhein",out:"Stock khatam",add:"ADD +"}} as any)[language];

  // Load saved cart
  useEffect(() => {
    try {
      const saved = localStorage.getItem("apna-dukan-cart");
      if (saved) setCart(JSON.parse(saved));
    } catch {
      localStorage.removeItem("apna-dukan-cart");
    }
  }, []);

  // Load Google Sheet Catalog
  useEffect(() => {
    let cancelled = false;

    async function loadCatalog() {
      try {
        setLoading(true);
        setError("");

        // Public catalog changes are admin-controlled; cache briefly to reduce repeat database reads.
        const response = await fetch("/api/catalog");

        if (!response.ok) {
          throw new Error("Products load nahi ho paaye.");
        }

        const data = await response.json();

        if (cancelled) return;

        setProducts(
          (data.products || []).filter(
            (p: Product) => isTrue(p.active)
          )
        );

        setCategories(
          (data.categories || []).filter(
            (c: CatalogItem) => isTrue(c.active)
          )
        );

        setBanners(
          (data.banners || []).filter(
            (b: CatalogItem) => isTrue(b.active)
          )
        );
        setPromotion(data.promotion && typeof data.promotion === "object" ? data.promotion : { enabled: true, min_order: 500, max_gift_value: 10 });
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Catalog load nahi hua."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadCatalog();

    return () => {
      cancelled = true;
    };
  }, []);

  // Supabase Login Status
  useEffect(() => {
    let mounted = true;

    async function checkLogin() {
      const { data } = await supabase.auth.getUser();

      if (!mounted) return;

      setUser(data.user || null);
      setUserName(
        data.user?.user_metadata?.full_name ||
        data.user?.user_metadata?.name ||
        data.user?.email ||
        "Customer"
      );
    }

    checkLogin();

    const { data: listener } =
      supabase.auth.onAuthStateChange(
        (_event, session) => {
          if (!mounted) return;

          const currentUser = session?.user || null;

          setUser(currentUser);
          setUserName(
            currentUser?.user_metadata?.full_name ||
            currentUser?.user_metadata?.name ||
            currentUser?.email ||
            "Customer"
          );
        }
      );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Automatic Banner Slider
  useEffect(() => {
    if (banners.length < 2) return;

    const timer = setInterval(() => {
      setBannerIndex((old) => (old + 1) % banners.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [banners.length]);

  // Cart Functions
  function saveCart(updated: Record<string, number>) {
    setCart(updated);
    localStorage.setItem(
      "apna-dukan-cart",
      JSON.stringify(updated)
    );
  }

  function addToCart(product: Product) {
    const available = Number(product.stock || 0);
    const current = cart[product.id] || 0;

    if (current >= available) {
      alert("माफ कीजिए, इतना Stock उपलब्ध नहीं है।");
      return;
    }

    saveCart({
      ...cart,
      [product.id]: current + 1,
    });
  }

  function removeFromCart(id: string) {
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

  const cartTotal = products.reduce(
    (sum, product) =>
      sum +
      Number(product.price || 0) *
      (cart[product.id] || 0),
    0
  );

  // Search and Category Filter
  const filteredProducts = useMemo(() => {
    const result = products.filter((product) => {
      const matchesSearch =
        product.name.toLowerCase().includes(search.toLowerCase()) ||
        product.category.toLowerCase().includes(search.toLowerCase());
      const matchesCategory = !selectedCategory || product.category === selectedCategory;
      const matchesStock = !availableOnly || Number(product.stock || 0) > 0;
      return matchesSearch && matchesCategory && matchesStock;
    });
    return [...result].sort((a, b) => {
      if (sortOrder === "price-low") return Number(a.price || 0) - Number(b.price || 0);
      if (sortOrder === "price-high") return Number(b.price || 0) - Number(a.price || 0);
      if (sortOrder === "name") return a.name.localeCompare(b.name, "en");
      if (sortOrder === "discount") return Number(b.discount || 0) - Number(a.discount || 0);
      return Number(a.sort || 999) - Number(b.sort || 999);
    });
  }, [products, search, selectedCategory, availableOnly, sortOrder]);

  const trendingProducts = products.filter(
    (product) => isTrue(product.trending)
  );

  function renderProductCard(product: Product) {
    const quantity = cart[product.id] || 0;
    const price = Number(product.price || 0);
    const mrp = Number(product.mrp || 0);
    const stock = Number(product.stock || 0);
    const discount = Number(product.discount || 0);

    return (
      <div className="relative overflow-hidden rounded-xl border border-gray-100 bg-white p-2 sm:rounded-2xl sm:p-3 shadow-sm transition hover:shadow-md">

        {discount > 0 && (
          <span className="absolute left-2 top-2 z-10 rounded-md bg-green-600 px-2 py-1 text-xs font-bold text-white">
            {discount}% OFF
          </span>
        )}

        <div className="flex h-24 items-center justify-center overflow-hidden rounded-lg bg-green-50 sm:h-36 sm:rounded-xl">
          {product.image ? (
            <img
              src={product.image}
              alt={product.name}
              className="h-full w-full object-contain"
              loading="lazy"
              decoding="async"
            />
          ) : (
            <span className="text-6xl">🛍️</span>
          )}
        </div>

        <h3 className="mt-2 line-clamp-2 min-h-10 text-sm font-bold sm:mt-3 sm:min-h-12 sm:text-base">
          {localized(product, "name", product.name)}
        </h3>

        <p className="text-xs text-gray-500">
          {localized(product, "category", product.category)}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-base font-black sm:text-lg">
            {money(price)}
          </span>

          {mrp > price && (
            <span className="text-sm text-gray-400 line-through">
              {money(mrp)}
            </span>
          )}
        </div>

        <p className={`mt-1 text-xs font-semibold ${
          stock > 0 ? "text-green-700" : "text-red-600"
        }`}>
          {stock > 0
            ? `Stock: ${stock} ${product.unit || "piece"} available`
            : labels.out}
        </p>

        <div className="mt-3">
          {stock <= 0 ? (
            <button
              disabled
              className="w-full rounded-lg bg-gray-200 py-2 font-bold text-gray-500"
            >
              उपलब्ध नहीं
            </button>
          ) : quantity > 0 ? (
            <div className="flex items-center justify-between rounded-lg bg-green-700 px-3 py-2 text-white">
              <button onClick={() => removeFromCart(product.id)}>
                −
              </button>

              <span className="font-bold">{quantity}</span>

              <button onClick={() => addToCart(product)}>
                +
              </button>
            </div>
          ) : (
            <button
              onClick={() => addToCart(product)}
              className="w-full rounded-lg border border-green-700 py-2 font-bold text-green-700 hover:bg-green-700 hover:text-white"
            >
              {labels.add}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 pb-44 text-gray-900 md:pb-0">

      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b bg-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:px-5">

          <a href="/" className="flex items-center gap-2">
            <img
              src="/logo.webp"
              alt="Apna Dukan"
              className="h-10 w-10 object-contain"
            />

            <div>
              <h1 className="text-xl font-black text-green-700 sm:text-2xl">
                Apna Dukan
              </h1>
              <p className="text-xs text-gray-500">
                हर घर की जरूरत, अब आसान!
              </p>
            </div>
          </a>

          <div className="flex items-center gap-2">

            <select aria-label="Choose language" value={language} onChange={(e) => { setLanguage(e.target.value); localStorage.setItem("apna-dukan-language",e.target.value); }} className="max-w-28 rounded-lg border bg-white px-2 py-2 text-xs font-bold"><option value="hi">हिन्दी</option><option value="en">English</option><option value="hinglish">Hinglish</option></select>

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowProfileEdit(value => !value)}
                  className="max-w-32 truncate rounded-lg bg-green-700 px-3 py-2 text-xs font-bold text-white sm:max-w-none sm:text-sm"
                  aria-expanded={showProfileEdit}
                >
                  👤 {userName} ▾
                </button>
                {showProfileEdit && (
                  <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-gray-100 bg-white p-2 text-gray-800 shadow-xl">
                    <p className="border-b px-3 py-2 text-xs font-bold uppercase tracking-wide text-gray-400">
                      My Account
                    </p>
                    <a href="/profile" onClick={() => setShowProfileEdit(false)} className="block rounded-lg px-3 py-3 text-sm font-semibold hover:bg-green-50 hover:text-green-800">
                      ✏️ Edit Profile
                    </a>
                    <a href="/orders" onClick={() => setShowProfileEdit(false)} className="block rounded-lg px-3 py-3 text-sm font-semibold hover:bg-green-50 hover:text-green-800">
                      📦 My Orders
                    </a>
                    <a href="/cart" onClick={() => setShowProfileEdit(false)} className="block rounded-lg px-3 py-3 text-sm font-semibold hover:bg-green-50 hover:text-green-800">
                      🛒 My Cart
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        setShowProfileEdit(false);
                        await supabase.auth.signOut();
                        window.location.href = "/login";
                      }}
                      className="block w-full rounded-lg px-3 py-3 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
                    >
                      ↪ Logout
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <a
                href="/login"
                className="rounded-lg border border-green-700 px-2 py-2 text-xs font-bold text-green-700 sm:px-3 sm:text-sm"
              >
                Login
              </a>
            )}

            <a
              href="/cart"
              className="rounded-lg bg-green-700 px-3 py-2 text-sm font-bold text-white"
            >
              🛒 {cartCount}
            </a>

          </div>
        </div>
      </header>

      <InstallApp />
      <div className="mx-auto max-w-7xl px-3 sm:px-5">

        {/* LOCATION AND SEARCH */}
        <section className="pt-5">
          <a href="/profile" className="text-sm font-semibold text-gray-600">
            📍 Delivery location
          </a>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              "🔍 " + labels.search
            }
            className="mt-4 w-full rounded-xl border bg-white px-4 py-3 outline-none focus:border-green-600"
          />
        </section>

        {/* BANNER SLIDER */}
        <section className="mt-5">
          {banners.length > 0 ? (
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-green-900 to-green-600 text-white">

              {banners[bannerIndex]?.image && (
                <img
                  src={banners[bannerIndex].image}
                  alt="Banner"
                  fetchPriority="high"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}

              <div className="relative z-10 min-h-48 bg-gradient-to-r from-green-950/90 to-green-800/50 p-6 sm:p-10">
                <p className="text-sm font-bold text-yellow-300">
                  WELCOME TO APNA DUKAN
                </p>

                <h2 className="mt-3 text-3xl font-black sm:text-4xl">
                  {banners[bannerIndex]?.name}
                </h2>

                <p className="mt-2 max-w-lg text-sm">
                  {banners[bannerIndex]?.description ||
                    "Daily essentials, delivered to your door."}
                </p>

                <a
                  href={banners[bannerIndex]?.link || "#products"}
                  className="mt-5 inline-block rounded-lg bg-yellow-400 px-5 py-3 font-bold text-green-950"
                >
                  Start Shopping →
                </a>
              </div>

              {banners.length > 1 && (
                <div className="absolute bottom-3 right-4 z-20 flex gap-2">
                  {banners.map((banner, index) => (
                    <button
                      key={banner.id}
                      onClick={() => setBannerIndex(index)}
                      className={`h-2.5 w-2.5 rounded-full ${
                        bannerIndex === index
                          ? "bg-yellow-400"
                          : "bg-white/60"
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl bg-gradient-to-r from-green-900 to-green-600 p-7 text-white">
              <p className="font-bold text-yellow-300">
                WELCOME TO APNA DUKAN
              </p>
              <h2 className="mt-3 text-3xl font-black">
                Shopping made easy!
              </h2>
              <p className="mt-2">
                रोजमर्रा का सामान, आपके घर तक।
              </p>
            </div>
          )}
        </section>

        {/* CATEGORIES */}
        <section id="categories" className="pt-8 scroll-mt-24">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-black">
              {labels.categories}
            </h2>

            <button
              onClick={() => setSelectedCategory("")}
              className="text-sm font-bold text-green-700"
            >
              View all
            </button>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-3">
            {categories.map((category) => (
              <button
                key={category.id}
                onClick={() =>
                  setSelectedCategory(
                    selectedCategory === category.name
                      ? ""
                      : category.name
                  )
                }
                className={`flex min-w-24 flex-col items-center gap-2 rounded-xl border p-3 ${
                  selectedCategory === category.name
                    ? "border-green-700 bg-green-50"
                    : "border-gray-100 bg-white"
                }`}
              >
                {category.image ? (
                  <img
                    src={category.image}
                    alt={category.name}
                    className="h-10 w-10 object-contain"
                  />
                ) : (
                  <span className="text-3xl">
                    {emojiMap[category.name] || "🛍️"}
                  </span>
                )}

                <span className="text-center text-xs font-bold">
                  {localized(category, "name", category.name)}
                </span>
              </button>
            ))}
          </div>
        </section>

        {promotion?.enabled && <section className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950 shadow-sm"><p className="font-black text-lg">🎁 {labels.offer}</p><p className="mt-1 text-sm">{language==="hi"?"₹"+(promotion.min_order??500)+" का ऑर्डर करें और ₹"+(promotion.max_gift_value??10)+" तक का रैंडम गिफ्ट पाएं":language==="en"?"Order for ₹"+(promotion.min_order??500)+" or more and get a random gift worth up to ₹"+(promotion.max_gift_value??10):"₹"+(promotion.min_order??500)+" ka order karein aur ₹"+(promotion.max_gift_value??10)+" tak ka random gift paayein"}</p></section>}

        {/* TRENDING PRODUCTS */}
        {!search && !selectedCategory && trendingProducts.length > 0 && (
          <section className="pt-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-black">
                🔥 Trending Products
              </h2>
              <span className="text-xs font-semibold text-green-700">
                लोकप्रिय सामान
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {trendingProducts.map((product) => renderProductCard(product))}
            </div>
          </section>
        )}

        {/* ALL PRODUCTS */}
        <section id="products" className="py-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-black">
              {selectedCategory || labels.all}
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs font-semibold">
                <input type="checkbox" checked={availableOnly} onChange={e=>setAvailableOnly(e.target.checked)} />
                In stock only
              </label>
              <select value={sortOrder} onChange={e=>setSortOrder(e.target.value)} aria-label="Sort products" className="max-w-40 rounded-lg border bg-white px-3 py-2 text-xs font-semibold">
                <option value="recommended">Recommended</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="discount">Biggest Discount</option>
                <option value="name">Name A-Z</option>
              </select>
              <span className="text-xs font-semibold text-green-700">{filteredProducts.length} Products</span>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5" aria-label="Loading products">
              {Array.from({ length: 10 }, (_, index) => (
                <div key={index} className="animate-pulse rounded-2xl border border-gray-100 bg-white p-3">
                  <div className="h-36 rounded-xl bg-gray-100" />
                  <div className="mt-3 h-4 w-4/5 rounded bg-gray-100" />
                  <div className="mt-2 h-3 w-2/5 rounded bg-gray-100" />
                  <div className="mt-4 h-9 rounded-lg bg-green-50" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl bg-red-50 p-5 text-center text-red-700">
              {error}
              <button
                onClick={() => window.location.reload()}
                className="mt-3 block w-full font-bold"
              >
                दोबारा कोशिश करें
              </button>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {filteredProducts.map((product) => renderProductCard(product))}
            </div>
          ) : (
            <div className="py-12 text-center text-gray-500">
              <p className="text-4xl">🔍</p>
              <p className="mt-3 font-bold">
                No products found.
              </p>
              <button
                onClick={() => {
                  setSearch("");
                  setSelectedCategory("");
                }}
                className="mt-3 font-bold text-green-700"
              >
                सभी सामान देखें
              </button>
            </div>
          )}
        </section>

      </div>

      {/* CART SUMMARY */}
      {cartCount > 0 && (
        <div className="fixed bottom-[calc(68px+env(safe-area-inset-bottom))] left-0 right-0 z-40 mx-auto max-w-7xl px-3 sm:px-5 md:static md:bottom-auto">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-green-800 p-4 text-white shadow-xl">

            <div>
              <p className="font-black">
                {cartCount} सामान
              </p>
              <p className="text-sm">
                कुल: {money(cartTotal)}
              </p>
            </div>

            <a
              href="/cart"
              className="rounded-xl bg-yellow-400 px-5 py-3 font-black text-green-950"
            >
              {labels.cart} →
            </a>

          </div>
        </div>
      )}

      <BottomNav />

      {/* FOOTER */}
      <footer className="mt-8 bg-gray-950 px-4 py-9 text-center text-white">
        <img
          src="/logo.webp"
          alt="Apna Dukan"
          className="mx-auto mb-3 h-14 w-14 object-contain"
        />

        <h2 className="text-2xl font-black">
          Apna Dukan
        </h2>

        <p className="mt-2 text-sm text-gray-300">
          हर घर की जरूरत, अब आसान!
        </p>

        <div className="mt-5 flex justify-center gap-5 text-sm">
          <a href="/profile">My Account</a>
          <a href="/cart">My Cart</a>
          <a href="/login">Login</a>
        </div>

        <p className="mt-6 text-xs text-gray-500">
          © 2026 Apna Dukan. All rights reserved.
        </p>
      </footer>

    </main>
  );
}
