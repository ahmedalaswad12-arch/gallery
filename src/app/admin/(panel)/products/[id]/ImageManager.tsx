"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UploadCloud, Trash2, Star } from "lucide-react";
import { deleteImage, setImageKind, makePrimary } from "../../../actions/products";
import { IMAGE_KINDS } from "@/lib/labels";

type Img = { id: string; kind: string; thumb: string; original: string; w: number; h: number };

export function ImageManager({ productId, images }: { productId: string; images: Img[] }) {
  const router = useRouter();
  const [kind, setKind] = useState("CATALOG");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [drag, setDrag] = useState(false);
  const [, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  async function upload(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (!list.length) return;
    setBusy(true);
    setErr("");
    const fd = new FormData();
    fd.set("kind", kind);
    list.forEach((f) => fd.append("files", f));
    const r = await fetch(`/api/admin/products/${productId}/images`, { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setErr(j.error ?? "فشل الرفع");
    setBusy(false);
    router.refresh();
  }

  const hasTexture = images.some((i) => i.kind === "TEXTURE");
  return (
    <section className="card space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">صور الصنف</h2>
        {!hasTexture && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">لا توجد صورة خامة — ستُستخدم صورة الكتالوج في المحاكاة (دقة أقل)</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(IMAGE_KINDS).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={`chip ${kind === k ? "chip-active" : ""}`}>{l}</button>
        ))}
      </div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
        onClick={() => input.current?.click()}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center text-sm transition ${drag ? "border-bronze bg-sand" : "border-stone hover:border-taupe"}`}
      >
        <UploadCloud className="h-8 w-8 text-bronze" />
        <p>{busy ? "جارٍ الرفع والمعالجة…" : `اسحب الصور هنا أو اضغط للاختيار — ستُضاف كـ «${IMAGE_KINDS[kind]}»`}</p>
        <p className="text-xs text-taupe">
          {kind === "TEXTURE" ? "صورة الخامة: وجه بلاطة واحدة مقصوص بدقة، مستقيم بلا منظور وبلا فواصل، بأعلى دقة متاحة." : "تُحفظ الصورة الأصلية كما هي دون أي تعديل، وتُنشأ نسخ معاينة منفصلة."}
        </p>
        <input ref={input} type="file" multiple accept="image/*" className="hidden" onChange={(e) => e.target.files && upload(e.target.files)} />
      </div>
      {err && <p className="text-sm text-red-700">{err}</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {images.map((im, i) => (
          <div key={im.id} className="overflow-hidden rounded-xl border border-stone bg-white">
            <a href={im.original} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={im.thumb} alt="" className="aspect-square w-full object-cover" />
            </a>
            <div className="space-y-1.5 p-2">
              <select value={im.kind} onChange={(e) => start(async () => { await setImageKind(im.id, e.target.value as never); router.refresh(); })} className="input !px-2 !py-1 text-xs">
                {Object.entries(IMAGE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              <div className="flex items-center justify-between text-[10px] text-taupe">
                <span dir="ltr">{im.w}×{im.h}</span>
                <span className="flex gap-1">
                  {i > 0 && <button title="اجعلها الرئيسية" onClick={() => start(async () => { await makePrimary(im.id); router.refresh(); })}><Star className="h-4 w-4" /></button>}
                  <button title="حذف" onClick={() => confirm("حذف الصورة؟") && start(async () => { await deleteImage(im.id); router.refresh(); })}><Trash2 className="h-4 w-4 text-red-600" /></button>
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
