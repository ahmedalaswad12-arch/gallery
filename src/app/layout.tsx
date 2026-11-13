import type { Metadata, Viewport } from "next";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-sans-arabic/700.css";
import "@fontsource/noto-kufi-arabic/600.css";
import "@fontsource/noto-kufi-arabic/700.css";
import "./globals.css";
import { LOCALE } from "@/i18n";

export const metadata: Metadata = {
  title: { default: "سيراميك غاليري | Ceramic Gallery", template: "%s | سيراميك غاليري" },
  description: "معرض سيراميك غاليري للبورسلان والسيراميك — جرّب البلاط على صورة منزلك، صمّم دورة المياه بالذكاء الاصطناعي، واحسب كمياتك بدقة.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f8f6f2" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={LOCALE.lang} dir={LOCALE.dir}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
