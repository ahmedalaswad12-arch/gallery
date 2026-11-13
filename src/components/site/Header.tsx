"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, ShoppingBag, X } from "lucide-react";
import { Logo } from "../Logo";
import { useCart } from "@/lib/cart";
import { t } from "@/i18n";

const links = [
  ["/products", t.nav.products],
  ["/visualizer", t.nav.visualizer],
  ["/bathroom", t.nav.bathroom],
  ["/designer", t.nav.designer],
  ["/calculator", t.nav.calculator],
] as const;

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const { items } = useCart();
  return (
    <header className="no-print sticky top-0 z-40 border-b border-stone/60 bg-ivory/90 backdrop-blur">
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Link href="/" aria-label="الرئيسية">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-1 lg:flex">
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className={`rounded-full px-3.5 py-2 text-sm transition hover:bg-sand ${path.startsWith(href) ? "bg-sand font-semibold" : "text-graphite"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/cart" className="btn-primary btn-sm relative !py-2">
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">{t.nav.cart}</span>
            {items.length > 0 && (
              <span className="absolute -top-1.5 -start-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-bronze px-1 text-[10px] text-white">
                {items.length}
              </span>
            )}
          </Link>
          <button className="btn-ghost btn-sm !p-2 lg:hidden" onClick={() => setOpen(!open)} aria-label="القائمة">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-stone/60 bg-ivory lg:hidden">
          <div className="container-x grid gap-1 py-3">
            {links.map(([href, label]) => (
              <Link key={href} href={href} onClick={() => setOpen(false)} className="rounded-xl px-3 py-3 text-sm hover:bg-sand">
                {label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
