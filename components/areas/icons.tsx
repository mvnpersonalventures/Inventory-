import {
  Archive, Bath, Bed, Box, Car, Home, Refrigerator, Sofa, Trees, UtensilsCrossed, Wrench, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  box: { icon: Box, label: "Room" },
  "utensils-crossed": { icon: UtensilsCrossed, label: "Kitchen or dining" },
  sofa: { icon: Sofa, label: "Living space" },
  bed: { icon: Bed, label: "Bedroom" },
  bath: { icon: Bath, label: "Bathroom" },
  car: { icon: Car, label: "Garage" },
  wrench: { icon: Wrench, label: "Utility" },
  home: { icon: Home, label: "Attic" },
  tree: { icon: Trees, label: "Outdoors" },
  archive: { icon: Archive, label: "Pantry or shelves" },
  refrigerator: { icon: Refrigerator, label: "Fridge or freezer" },
};

export const AREA_ICON_OPTIONS = Object.entries(ICONS).map(([value, { label }]) => ({ value, label }));

export function AreaIcon({ name, size = 20 }: { name: string; size?: number }) {
  const { icon: Icon } = ICONS[name] ?? ICONS.box!;
  return <Icon size={size} aria-hidden />;
}
