"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Home, LayoutGrid, ShoppingCart, UserRound, ClipboardList } from "lucide-react";

const links = [
  { href: "/", label: "Home", key: "home", Icon: Home },
  { href: "/#categories", label: "Categories", key: "categories", Icon: LayoutGrid },
  { href: "/cart", label: "Cart", key: "cart", Icon: ShoppingCart },
  { href: "/orders", label: "Orders", key: "orders", Icon: ClipboardList },
  { href: "/profile", label: "Account", key: "account", Icon: UserRound },
];

export default function BottomNav() {
  const pathname = usePathname();
  const [hash, setHash] = useState("");

  useEffect(() => {
    const syncHash = () => setHash(window.location.hash);
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  return (
    <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-5px_24px_rgba(0,0,0,.08)] backdrop-blur md:hidden">
      <div className="mx-auto grid max-w-xl grid-cols-5">
        {links.map(({ href, label, key, Icon }) => {
          const active =
            key === "home" ? pathname === "/" && hash !== "#categories" :
            key === "categories" ? pathname === "/" && hash === "#categories" :
            key === "cart" ? pathname === "/cart" :
            key === "orders" ? pathname === "/orders" :
            pathname === "/profile";
          return (
            <Link key={key} href={href} onClick={() => { if (key === "categories") setHash("#categories"); }} className={`flex min-h-[62px] flex-col items-center justify-center gap-1 text-[10px] font-semibold ${active ? "text-green-800" : "text-gray-500"}`}>
              <Icon size={21} strokeWidth={active ? 2.6 : 1.8} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
