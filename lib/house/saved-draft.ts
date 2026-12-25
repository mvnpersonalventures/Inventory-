/**
 * A reading takes minutes and costs money, so it survives a closed app or a
 * phone call. Kept on this device only, and only ids: the photos themselves
 * stay in private storage, which erases unclaimed ones after a day.
 */
const PREFIX = "house-draft:";
const KEEP_MS = 20 * 3_600_000;

export type SavedDraft<Result, Review> = {
  at: number;
  photos: { id: string; kind: "room" | "plan" }[];
  sqft: string;
  result: Result;
  review?: Review;
};

export function loadDraft<R, V>(key: string): SavedDraft<R, V> | null {
  try {
    const draft = JSON.parse(localStorage.getItem(PREFIX + key) ?? "null") as SavedDraft<R, V> | null;
    if (draft && Date.now() - draft.at < KEEP_MS && Array.isArray(draft.photos) && draft.result) return draft;
    localStorage.removeItem(PREFIX + key);
  } catch { /* private browsing, or an old format */ }
  return null;
}

export function saveDraft<R, V>(key: string, draft: SavedDraft<R, V> | null) {
  try {
    if (draft) localStorage.setItem(PREFIX + key, JSON.stringify(draft));
    else localStorage.removeItem(PREFIX + key);
  } catch { /* storage full or blocked: the build still works, it just can't resume */ }
}
