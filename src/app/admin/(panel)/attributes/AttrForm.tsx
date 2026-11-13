"use client";
import { useActionState } from "react";
import { saveAttr } from "../../actions/catalog";

export function AttrForm({ kind }: { kind: "category" | "size" | "finish" | "color" }) {
  const [state, action, pending] = useActionState(saveAttr.bind(null, kind), null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      {kind === "size" ? (
        <>
          <input name="widthCm" placeholder="العرض سم" className="input !w-28" inputMode="decimal" />
          <span>×</span>
          <input name="lengthCm" placeholder="الطول سم" className="input !w-28" inputMode="decimal" />
        </>
      ) : (
        <>
          <input name="name" placeholder="الاسم" className="input !w-36" />
          <input name="nameEn" placeholder="English" className="input !w-28" dir="ltr" />
        </>
      )}
      {kind === "finish" && (
        <select name="sheen" className="input !w-32">
          <option value="matte">مطفي</option>
          <option value="satin">نصف لامع</option>
          <option value="glossy">لامع</option>
        </select>
      )}
      {kind === "color" && <input type="color" name="hex" defaultValue="#cccccc" className="h-10 w-12 rounded-lg border border-stone" />}
      <button className="btn-primary btn-sm !py-2.5" disabled={pending}>إضافة</button>
      {state?.error && <span className="text-xs text-red-700">{state.error}</span>}
    </form>
  );
}
