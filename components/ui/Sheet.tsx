"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** Bottom sheet. Native <dialog> gives focus trapping, Escape and the back layer. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      aria-label={title}
      className="!m-0 !mt-auto w-full max-w-2xl max-h-[88dvh] sm:!mx-auto sm:!mb-auto rounded-t-3xl sm:rounded-3xl bg-bg text-fg p-0 backdrop:bg-black/50"
    >
      <div className="p-5 space-y-4" style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg">{title}</h2>
          <button type="button" onClick={() => ref.current?.close()} className="p-2.5 -m-2.5 text-muted" aria-label="Close"><X size={22} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
