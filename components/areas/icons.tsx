import {
  Refrigerator,
  UtensilsCrossed,
  Car,
  Wrench,
  Home,
  Box,
  Archive,
  type LucideIcon,
} from "lucide-react";

const MAP: Record<string, LucideIcon> = {
  refrigerator: Refrigerator,
  "utensils-crossed": UtensilsCrossed,
  car: Car,
  wrench: Wrench,
  home: Home,
  box: Box,
  archive: Archive,
};

export function iconFor(name: string): LucideIcon {
  return MAP[name] ?? Box;
}

export const AREA_ICON_OPTIONS = Object.keys(MAP);
