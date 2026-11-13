"use client";
import { useActionState } from "react";
import { updateOrder } from "../../../actions/orders";
import { ORDER_STATUS } from "@/lib/labels";

export function OrderUpdateForm({ orderId, status, assigneeId, staff }: { orderId: string; status: string; assigneeId: string; staff: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(updateOrder.bind(null, orderId), null);
  return (
    <form action={action} className="space-y-3">
      <h2 className="font-semibold">متابعة الطلب</h2>
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(ORDER_STATUS).map(([k, v]) => (
          <label key={k} className="chip cursor-pointer has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-ivory">
            <input type="radio" name="status" value={k} defaultChecked={status === k} className="hidden" /> {v}
          </label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
        <select name="assigneeId" defaultValue={assigneeId} className="input">
          <option value="">بدون مسؤول</option>
          {staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <input name="text" className="input" placeholder="ملاحظة متابعة (مثال: تم الاتصال وإرسال عرض السعر عبر واتساب)" />
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary btn-sm" disabled={pending}>حفظ</button>
        {state?.ok && <span className="text-xs text-emerald-700">{state.ok}</span>}
      </div>
    </form>
  );
}
