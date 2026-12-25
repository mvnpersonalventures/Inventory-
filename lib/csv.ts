type Value = string | number | boolean | null | undefined;

function field(v: Value): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  // Spreadsheets run text that starts like a formula.
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The first characters tell Excel the file is UTF-8. */
export const csv = (header: string[], rows: Value[][]) => "\uFEFF" + [header, ...rows].map((r) => r.map(field).join(",")).join("\r\n") + "\r\n";
