"use client";
import { useState } from "react";
import { IMAGE_KINDS } from "@/lib/labels";

export function ProductGallery({ images, name }: { images: { kind: string; preview: string; thumb: string }[]; name: string }) {
  const [i, setI] = useState(0);
  const cur = images[i];
  return (
    <div className="space-y-3">
      <div className="relative aspect-square overflow-hidden rounded-3xl bg-sand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {cur && <img src={cur.preview} alt={name} className="h-full w-full object-cover" />}
        {cur && <span className="absolute bottom-3 start-3 rounded-full bg-white/90 px-3 py-1 text-xs">{IMAGE_KINDS[cur.kind]}</span>}
      </div>
      <div className="flex gap-2 overflow-x-auto">
        {images.map((im, n) => (
          <button key={n} onClick={() => setI(n)} className={`h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 ${n === i ? "border-bronze" : "border-transparent"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.thumb} alt="" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
}
