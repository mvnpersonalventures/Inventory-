"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="card text-center space-y-3">
      <h2 className="text-xl font-bold">Something went wrong</h2>
      <p className="text-muted text-sm">Your data is safe. Try again, or check your connection.</p>
      <button className="btn-primary" onClick={() => reset()}>Retry</button>
    </div>
  );
}
