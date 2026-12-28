"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, ShoppingCart, UserRound, ClipboardList } from "lucide-react";
const links = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/#categories", label: "Categories", Icon: LayoutGrid },
  { href: "/cart", label: "Cart", Icon: ShoppingCart },
  { href: "/profile", label: "Orders", Icon: ClipboardList },
  { href: "/profile", label: "Account", Icon: UserRound },
];
export default function BottomNav() {
  const pathname = usePathname();
  return <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-5px_24px_rgba(0,0,0,.08)] backdrop-blur md:hidden">
    <div className="mx-auto grid max-w-xl grid-cols-5">
      {links.map(({href,label,Icon},index) => {
        const active = index === 0 ? pathname === "/" : pathname === href.split("#")[0];
        return <Link key={label} href={href} className={`flex min-h-[62px] flex-col items-center justify-center gap-1 text-[10px] font-semibold ${active ? "text-green-800" : "text-gray-500"}`}><Icon size={21} strokeWidth={active ? 2.6 : 1.8}/><span>{label}</span></Link>;
      })}
    </div>
  </nav>;
}