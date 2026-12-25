import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function minutesLabel(m: number | null): string | null {
  if (m === null) return null;
  if (m < 60) return `${m} min`;
  const h = Math.round((m / 60) * 10) / 10;
  return `${h} hr${h === 1 ? "" : "s"}`;
}

export function moneyLabel(v: number | null): string | null {
  if (v === null) return null;
  return v === 0 ? "Free" : `$${Math.round(v).toLocaleString("en-US")}`;
}
