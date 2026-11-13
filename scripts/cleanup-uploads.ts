/* eslint-disable no-console */
// حذف صور العملاء والتصاميم الأقدم من مدة الاحتفاظ (ما لم تكن مرفقة بطلب) — شغّله يوميًا عبر cron:
//   npm run cleanup:uploads
import { prisma } from "../src/lib/db";
import { storage } from "../src/lib/storage";
import { getSettings } from "../src/lib/settings";

(async () => {
  const s = await getSettings();
  const cutoff = new Date(Date.now() - s.uploadRetentionDays * 86400_000);
  const inOrders = new Set((await prisma.order.findMany({ select: { designIds: true } })).flatMap((o) => o.designIds));
  const designs = await prisma.design.findMany({ where: { createdAt: { lt: cutoff } } });
  let d = 0, u = 0;
  for (const x of designs) {
    if (inOrders.has(x.id)) continue;
    if (x.resultPath) await storage().remove(x.resultPath).catch(() => {});
    await prisma.design.delete({ where: { id: x.id } });
    d++;
  }
  const uploads = await prisma.upload.findMany({ where: { createdAt: { lt: cutoff } }, include: { designs: { select: { id: true } } } });
  for (const x of uploads) {
    if (x.designs.some((ds) => inOrders.has(ds.id))) continue;
    await storage().remove(x.path).catch(() => {});
    await prisma.upload.delete({ where: { id: x.id } });
    u++;
  }
  await prisma.aiUsage.deleteMany({ where: { day: { lt: new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10) } } });
  console.log(`حُذفت ${u} صورة و${d} تصميمًا أقدم من ${s.uploadRetentionDays} يومًا`);
  await prisma.$disconnect();
})();
