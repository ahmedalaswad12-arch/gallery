import ExcelJS from "exceljs";
import { prisma } from "./db";
import { ORDER_STATUS, PROJECT_TYPES, REQUEST_TYPES } from "./labels";

export async function ordersWorkbook(ids?: string[]) {
  const orders = await prisma.order.findMany({ where: ids ? { id: { in: ids } } : {}, include: { items: true, assignee: true }, orderBy: { createdAt: "desc" }, take: 2000 });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("الطلبات", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "رقم الطلب", key: "n", width: 10 }, { header: "التاريخ", key: "d", width: 18 }, { header: "الحالة", key: "s", width: 20 },
    { header: "العميل", key: "c", width: 20 }, { header: "الجوال", key: "p", width: 15 }, { header: "المدينة", key: "city", width: 12 },
    { header: "موقع المشروع", key: "loc", width: 20 }, { header: "نوع المشروع", key: "pt", width: 12 }, { header: "نوع الطلب", key: "rt", width: 10 },
    { header: "الموظف المسؤول", key: "as", width: 16 }, { header: "عدد الأصناف", key: "cnt", width: 10 }, { header: "إجمالي م²", key: "sqm", width: 10 }, { header: "ملاحظات", key: "notes", width: 30 },
  ];
  const items = wb.addWorksheet("الأصناف", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  items.columns = [
    { header: "رقم الطلب", key: "n", width: 10 }, { header: "الصنف", key: "name", width: 28 }, { header: "الشركة", key: "b", width: 18 }, { header: "الكود", key: "sku", width: 14 },
    { header: "المقاس", key: "size", width: 10 }, { header: "الاستخدام", key: "u", width: 10 }, { header: "المساحة م²", key: "base", width: 11 }, { header: "الهدر م²", key: "waste", width: 10 },
    { header: "الإجمالي م²", key: "total", width: 11 }, { header: "البلاطات", key: "tiles", width: 10 }, { header: "الكراتين", key: "boxes", width: 10 }, { header: "سعر م²", key: "price", width: 10 }, { header: "ملاحظات", key: "notes", width: 30 },
  ];
  for (const o of orders) {
    ws.addRow({ n: o.number, d: o.createdAt.toISOString().slice(0, 16).replace("T", " "), s: ORDER_STATUS[o.status], c: o.customerName, p: o.phone, city: o.city, loc: o.projectLocation, pt: PROJECT_TYPES[o.projectType], rt: REQUEST_TYPES[o.requestType], as: o.assignee?.name ?? "", cnt: o.items.length, sqm: Math.round(o.items.reduce((a, i) => a + i.totalSqm, 0) * 100) / 100, notes: o.notes });
    for (const i of o.items) items.addRow({ n: o.number, name: i.productName, b: i.brandName, sku: i.sku, size: i.sizeLabel, u: i.usage === "floor" ? "أرضية" : "جدار", base: i.baseSqm, waste: i.wasteSqm, total: i.totalSqm, tiles: i.tiles, boxes: i.boxes, price: i.unitPrice != null ? Number(i.unitPrice) : null, notes: i.notes });
  }
  for (const s of [ws, items]) {
    s.getRow(1).font = { bold: true };
    s.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFE9DF" } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
