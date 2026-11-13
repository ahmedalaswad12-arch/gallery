export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <rect x="2" y="2" width="17" height="17" rx="2" fill="#1e1c1a" />
      <rect x="21" y="2" width="17" height="17" rx="2" fill="#a5824f" />
      <rect x="2" y="21" width="17" height="17" rx="2" fill="#a5824f" opacity=".55" />
      <rect x="21" y="21" width="17" height="17" rx="2" fill="#1e1c1a" opacity=".85" />
      <path d="M24 24 L35 35 M24 30 L29 35" stroke="#f8f6f2" strokeWidth="1.2" opacity=".6" />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="leading-tight">
        <span className={`block font-display text-lg font-bold ${light ? "text-ivory" : "text-ink"}`}>سيراميك غاليري</span>
        <span className={`block text-[10px] font-semibold tracking-[0.3em] ${light ? "text-stone" : "text-taupe"}`}>CERAMIC GALLERY</span>
      </span>
    </span>
  );
}
