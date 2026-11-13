"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3">
      {items.map((i) => {
        const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} className={`shrink-0 rounded-xl px-3 py-2 text-sm ${active ? "bg-ink text-ivory" : "text-graphite hover:bg-sand"}`}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
