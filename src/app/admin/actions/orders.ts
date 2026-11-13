"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import type { OrderStatus } from "@prisma/client";
import { ORDER_STATUS } from "@/lib/labels";

export async function updateOrder(orderId: string, _: unknown, fd: FormData) {
  const s = await requireStaff();
  const status = String(fd.get("status") ?? "") as OrderStatus;
  const text = String(fd.get("text") ?? "").trim();
  const assigneeId = String(fd.get("assigneeId") ?? "");
  const o = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
  const changed = status && status in ORDER_STATUS && status !== o.status;
  await prisma.order.update({
    where: { id: orderId },
    data: { ...(changed ? { status } : {}), assigneeId: assigneeId === "" ? null : assigneeId === "keep" ? o.assigneeId : assigneeId },
  });
  if (changed || text) await prisma.orderNote.create({ data: { orderId, userId: s.uid, status: changed ? status : null, text: text || null } });
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
  return { ok: "تم الحفظ" };
}
