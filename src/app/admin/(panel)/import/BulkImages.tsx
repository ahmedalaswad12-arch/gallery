"use client";
import { useState } from "react";

export function BulkImages({ brands }: { brands: { id: string; name: string }[] }) {
  const [brandId, setBrandId] = useState("");
  const [log, setLog] = useState<{ file: string; ok: boolean; message: string }[]>([]);
  const [busy, setBusy] = useState(false);
  async function go(files: FileList) {
    setBusy(true);
    setLog([]);
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.set("file", f);
      if (brandId) fd.set("brandId", brandId);
      const r = await fetch("/api/admin/import/images", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({ ok: false, message: "خطأ" }));
      setLog((l) => [...l, { file: f.name, ok: !!j.ok, message: j.message ?? j.error }]);
    }
    setBusy(false);
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <select className="input" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
          <option value="">كل الشركات (عند عدم تكرار رقم الصنف)</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <input type="file" multiple accept="image/*" className="input" disabled={busy} onChange={(e) => e.target.files && go(e.target.files)} />
      </div>
      {busy && <p className="text-sm text-taupe">جارٍ الرفع ({log.length})…</p>}
      {log.length > 0 && (
        <ul className="max-h-72 space-y-1 overflow-auto text-xs">
          {log.map((l, i) => <li key={i} className={l.ok ? "text-emerald-700" : "text-red-700"}>{l.ok ? "✓" : "✗"} {l.file} — {l.message}</li>)}
        </ul>
      )}
    </div>
  );
}
