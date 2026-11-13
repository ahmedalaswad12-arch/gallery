"use client";
import { useActionState, useRef } from "react";
import { runImport } from "../../actions/import";

export function ImportForm() {
  const [state, action, pending] = useActionState(runImport, null);
  const commitRef = useRef<HTMLInputElement>(null);
  const r = state?.results ?? [];
  const errors = r.filter((x) => x.action === "error").length;
  return (
    <form action={action} className="space-y-4">
      <input ref={commitRef} type="hidden" name="commit" defaultValue="0" />
      <input type="file" name="file" accept=".xlsx" required className="input" />
      <div className="flex gap-2">
        <button className="btn-ghost" disabled={pending} onClick={() => commitRef.current && (commitRef.current.value = "0")}>معاينة</button>
        <button className="btn-primary" disabled={pending} onClick={() => commitRef.current && (commitRef.current.value = "1")}>استيراد فعلي</button>
      </div>
      {pending && <p className="text-sm text-taupe">جارٍ المعالجة…</p>}
      {state?.error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {r.length > 0 && (
        <div className="space-y-2">
          <p className={`rounded-xl p-3 text-sm ${state?.committed ? "bg-emerald-50 text-emerald-800" : "bg-sand"}`}>
            {state?.committed ? "تم الاستيراد: " : "نتيجة المعاينة: "}
            {r.filter((x) => x.action === "create").length} جديد · {r.filter((x) => x.action === "update").length} تحديث · {errors} خطأ
            {state?.committed && errors > 0 && " (الصفوف الخاطئة لم تُحفظ)"}
          </p>
          <div className="max-h-80 overflow-auto rounded-xl border border-stone">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-stone/60">
                {r.map((x) => (
                  <tr key={x.row} className={x.action === "error" ? "bg-red-50" : ""}>
                    <td className="px-2 py-1.5">صف {x.row}</td>
                    <td className="px-2 py-1.5 font-mono" dir="ltr">{x.sku}</td>
                    <td className="px-2 py-1.5">{x.name}</td>
                    <td className="px-2 py-1.5">{x.action === "create" ? "جديد" : x.action === "update" ? "تحديث" : x.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </form>
  );
}
