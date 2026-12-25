/** Browser-side API call. Resolves to data, or throws an Error worth showing. */
export async function api<T = unknown>(path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<T> {
  let res: Response;
  const raw = body === undefined || body instanceof FormData;
  try {
    res = await fetch(path, { method, headers: raw ? undefined : { "Content-Type": "application/json" }, body: raw ? (body as FormData | undefined) : JSON.stringify(body) });
  } catch {
    throw new Error("You're offline. Changes need a connection.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Something went wrong. Try again.");
  return data as T;
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
