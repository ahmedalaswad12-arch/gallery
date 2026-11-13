import Link from "next/link";
import { MapPin, Phone, Clock, Mail } from "lucide-react";
import { Logo } from "../Logo";
import { getSettings } from "@/lib/settings";

export async function Footer() {
  const s = await getSettings();
  return (
    <footer id="contact" className="no-print mt-24 bg-ink text-stone">
      <div className="container-x grid gap-10 py-14 md:grid-cols-3">
        <div className="space-y-4">
          <Logo light />
          <p className="text-sm leading-7 text-stone/80">
            معرض متخصص في البورسلان والسيراميك الفاخر. جرّب الأصناف على صور منزلك قبل الشراء، واحصل على عرض سعر متكامل من فريقنا.
          </p>
        </div>
        <div className="space-y-3 text-sm">
          <h3 className="mb-2 font-display text-base text-ivory">زورونا في المعرض</h3>
          <p className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-bronze" /> {s.showroomAddress}</p>
          {s.showroomPhone && <p className="flex gap-2"><Phone className="h-4 w-4 text-bronze" /> <a href={`tel:${s.showroomPhone}`} dir="ltr">{s.showroomPhone}</a></p>}
          {s.showroomEmail && <p className="flex gap-2"><Mail className="h-4 w-4 text-bronze" /> {s.showroomEmail}</p>}
          <p className="flex gap-2"><Clock className="h-4 w-4 text-bronze" /> {s.showroomHours}</p>
          {s.showroomMapUrl && <a className="inline-block text-bronze underline" href={s.showroomMapUrl} target="_blank" rel="noreferrer">الموقع على الخريطة</a>}
        </div>
        <div className="space-y-2 text-sm">
          <h3 className="mb-2 font-display text-base text-ivory">روابط</h3>
          <Link className="block hover:text-ivory" href="/products">كتالوج المنتجات</Link>
          <Link className="block hover:text-ivory" href="/visualizer">جرّب البورسلان على أرضيتك</Link>
          <Link className="block hover:text-ivory" href="/designer">مصمم دورات المياه</Link>
          <Link className="block hover:text-ivory" href="/calculator">حاسبة الكميات</Link>
          <Link className="block hover:text-ivory" href="/privacy">سياسة الخصوصية ومعالجة الصور</Link>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-stone/60">© {new Date().getFullYear()} سيراميك غاليري — Ceramic Gallery</div>
    </footer>
  );
}
