"use client";
export function PrintButton() {
  return (
    <div className="no-print flex justify-end gap-2">
      <button onClick={() => window.print()} className="btn-primary btn-sm">طباعة / حفظ PDF</button>
    </div>
  );
}
