import nodemailer from "nodemailer";
import { prisma } from "./db";
import { getSettings } from "./settings";
import { storage } from "./storage";
import { ORDER_STATUS, PROJECT_TYPES, REQUEST_TYPES } from "./labels";

type OrderFull = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;
async function loadOrder(id: string) {
  return prisma.order.findUnique({ where: { id }, include: { items: true } });
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function orderEmailHtml(o: OrderFull, siteUrl: string) {
  const rows = o.items
    .map(
      (i) => `<tr><td>${esc(i.productName)}</td><td>${esc(i.brandName)}</td><td dir="ltr">${esc(i.sku)}</td><td>${esc(i.sizeLabel)}</td><td>${i.usage === "floor" ? "أرضية" : "جدار"}</td>
<td>${i.baseSqm}</td><td>${i.wasteSqm}</td><td><b>${i.totalSqm}</b></td><td>${i.tiles ?? "—"}</td><td>${i.boxes ?? "—"}</td><td>${esc(i.notes)}</td></tr>`,
    )
    .join("");
  return `<div dir="rtl" style="font-family:Tahoma,Arial;font-size:14px;color:#1e1c1a">
<h2>طلب جديد #${o.number} — ${REQUEST_TYPES[o.requestType] ?? o.requestType}</h2>
<p><b>العميل:</b> ${esc(o.customerName)}<br><b>الجوال:</b> <span dir="ltr">${esc(o.phone)}</span><br><b>المدينة:</b> ${esc(o.city)}<br>
<b>موقع المشروع:</b> ${esc(o.projectLocation) || "—"}<br><b>نوع المشروع:</b> ${PROJECT_TYPES[o.projectType] ?? o.projectType}<br>
<b>الحالة:</b> ${ORDER_STATUS[o.status]}<br><b>نسبة الهدر المعتمدة:</b> ${o.wastePercent}%</p>
<table border="1" cellpadding="6" style="border-collapse:collapse;font-size:12px"><tr style="background:#efe9df"><th>الصنف</th><th>الشركة</th><th>الكود</th><th>المقاس</th><th>الاستخدام</th><th>المساحة م²</th><th>الهدر م²</th><th>الإجمالي م²</th><th>البلاطات</th><th>الكراتين</th><th>ملاحظات</th></tr>${rows}</table>
<p><b>ملاحظات العميل:</b> ${esc(o.notes) || "—"}</p>
<p>التصاميم المرفقة: ${o.designIds.length} · الصور الأصلية: ${o.shareOriginalPhotos ? "وافق العميل على إرسالها" : "لم يوافق العميل"}</p>
<p><a href="${siteUrl}/admin/orders/${o.id}">فتح الطلب في لوحة المبيعات (يتطلب تسجيل الدخول)</a></p></div>`;
}

export async function notifyNewOrder(orderId: string) {
  const o = await loadOrder(orderId);
  if (!o) return;
  const s = await getSettings();
  const site = process.env.SITE_URL || "http://localhost:3000";
  const subject = `طلب جديد #${o.number} من ${o.customerName} (${o.city})`;
  const html = orderEmailHtml(o, site);
  const targets = s.salesEmails.length ? s.salesEmails : [];
  if (process.env.SMTP_HOST && targets.length) {
    try {
      const t = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      });
      await t.sendMail({ from: process.env.SMTP_FROM, to: targets.join(","), subject, html });
      await prisma.notification.create({ data: { channel: "email", target: targets.join(","), subject, status: "sent", orderId } });
    } catch (e) {
      await prisma.notification.create({ data: { channel: "email", target: targets.join(","), subject, status: "failed", error: (e as Error).message, orderId } });
    }
  } else {
    // بدون SMTP: نحفظ نسخة من الإشعار ليظهر في لوحة المبيعات ونسجله
    await storage().put(`private/outbox/order-${o.number}.html`, Buffer.from(html), "text/html");
    await prisma.notification.create({ data: { channel: "email", target: targets.join(",") || "(لم تُضبط عناوين المبيعات)", subject, status: "logged", error: "SMTP غير مهيأ — راجع الإعدادات", orderId } });
    console.log(`[notify] ${subject} — SMTP not configured, saved to outbox`);
  }
  await notifyWhatsApp(o.number, subject);
}

/** تكامل WhatsApp Business Cloud API — جاهز للتفعيل مستقبلًا عبر متغيرات البيئة */
async function notifyWhatsApp(orderNumber: number, text: string) {
  if (process.env.WHATSAPP_ENABLED !== "true") return;
  const s = await getSettings();
  const to = s.showroomWhatsapp.replace(/\D/g, "");
  if (!to || !process.env.WHATSAPP_PHONE_NUMBER_ID || !process.env.WHATSAPP_ACCESS_TOKEN) return;
  try {
    const r = await fetch(`https://graph.facebook.com/v19.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: text } }),
    });
    await prisma.notification.create({ data: { channel: "whatsapp", target: to, subject: `#${orderNumber}`, status: r.ok ? "sent" : "failed", error: r.ok ? null : await r.text() } });
  } catch (e) {
    await prisma.notification.create({ data: { channel: "whatsapp", target: to, subject: `#${orderNumber}`, status: "failed", error: (e as Error).message } });
  }
}
