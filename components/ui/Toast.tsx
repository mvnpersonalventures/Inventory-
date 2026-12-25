"use client";

import { useEffect, useState } from "react";

type Action = { label: string; run: () => void };
type Note = { text: string; action?: Action; id: number };
let show: ((n: Note) => void) | null = null;

/** A short message above the tab bar. It outlives the row that caused it. */
export function toast(text: string, action?: Action) {
  show?.({ text, action, id: Date.now() });
}

export function Toaster() {
  const [note, setNote] = useState<Note | null>(null);
  useEffect(() => {
    show = setNote;
    return () => { show = null; };
  }, []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.action ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [note]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4" style={{ bottom: "calc(5.5rem + env(safe-area-inset-bottom))" }}>
      {note && (
        <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-fg py-1 pl-4 pr-2 text-bg shadow-lg">
          <span className="flex-1 py-2.5 text-sm">{note.text}</span>
          {note.action && <button type="button" className="min-h-11 px-3 font-semibold underline underline-offset-4" onClick={() => { note.action!.run(); setNote(null); }}>{note.action.label}</button>}
        </div>
      )}
    </div>
  );
}
