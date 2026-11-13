import { prisma } from "./db";
import { fileUrl } from "./storage";
import { productInclude, toDTO } from "./products";

/** بيانات الطلب الكاملة مع التصاميم والصور الأصلية (إن وافق العميل) */
export async function loadOrderView(id: string) {
  const o = await prisma.order.findUnique({
    where: { id },
    include: { items: { include: { product: { include: productInclude } } }, history: { include: { user: true }, orderBy: { createdAt: "desc" } }, assignee: true },
  });
  if (!o) return null;
  const designs = await prisma.design.findMany({ where: { id: { in: o.designIds } }, include: { upload: true } });
  const pids = [...new Set(designs.flatMap((d) => (d.materials as { productId: string }[]).map((m) => m.productId)))];
  const prods = await prisma.product.findMany({ where: { id: { in: pids } }, include: productInclude });
  const pm = new Map(prods.map((p) => [p.id, toDTO(p)]));
  return {
    order: o,
    items: o.items.map((i) => ({ ...i, thumb: i.product ? toDTO(i.product).thumb : "", unitPrice: i.unitPrice != null ? Number(i.unitPrice) : null })),
    designs: designs.map((d) => ({
      id: d.id,
      mode: d.mode,
      style: d.style,
      provider: d.provider,
      image: fileUrl(d.resultPath),
      original: o.shareOriginalPhotos && d.upload ? fileUrl(d.upload.path) : null,
      materials: (d.materials as { productId: string; role?: string; roleLabel?: string; areaSqm?: number }[]).map((m) => ({ ...m, product: pm.get(m.productId) })),
    })),
  };
}
