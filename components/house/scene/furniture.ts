/**
 * Furniture drawn from simple shapes, sized in feet. Every piece is centred on
 * the floor at the origin with its front towards +z.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ThingKind } from "@/lib/house/space";

const DEFAULT: Partial<Record<ThingKind, string>> = {
  bed: "#8d949c", kids_bed: "#c99a62", crib: "#f4f2ec", sofa: "#7d8b92", armchair: "#cfc4b2", chair: "#a67c52", stool: "#a67c52", ottoman: "#b9a78f",
  table: "#a67c52", round_table: "#7a4a35", desk: "#b98d5f", dresser: "#8a6446", nightstand: "#a67c52", wardrobe: "#f1eee7", shelves: "#c9a26f", cabinet: "#efece5",
  counter: "#ece8df", wall_cabinet: "#efece5", island: "#dfe3e3", vanity: "#5f7a72", curtain: "#5d6f69", radiator: "#f3f1ec", fireplace: "#c7bfb3", tv: "#1d1f21",
  lamp: "#e9dcc0", wall_light: "#e8c98f", rug: "#e8e0d0", mirror: "#b08d57", picture: "#d9c7a8", plant: "#5f8a55", basket: "#c6a06b", closet: "#f1eee7",
  stairs_up: "#cdbfa9", stairs_down: "#b9b4a8", refrigerator: "#c9cdd0", range: "#b9bdc0", dishwasher: "#c3c7ca", microwave: "#55595c", washer: "#eef0f1", dryer: "#eef0f1",
  water_heater: "#dfe2e3", furnace: "#a9aeb1", bathtub: "#ffffff", toilet: "#ffffff", sink: "#ffffff", shower: "#dfeaec", other: "#c3b9a8",
};
const WHITE = "#fbfaf7", WOOD = "#a67c52", METAL = "#b8bcc0", DARK = "#33373a";

type Look = "flat" | "soft" | "shiny" | "glass" | "glow" | "mirror";
const materials = new Map<string, THREE.Material>();
/** Shared by the whole house and never disposed: there are only a few dozen. */
export function paint(color: string, look: Look = "flat"): THREE.Material {
  const key = `${color}:${look}`;
  let m = materials.get(key);
  if (!m) {
    m = look === "glass" ? new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide })
      : look === "glow" ? new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.9 })
      : new THREE.MeshStandardMaterial({ color, roughness: { flat: 0.75, soft: 0.95, shiny: 0.3, mirror: 0.12 }[look], metalness: look === "mirror" ? 0.35 : 0 });
    materials.set(key, m);
  }
  return m;
}
export function shade(hex: string, by: number): string {
  const c = new THREE.Color(hex), hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl, THREE.SRGBColorSpace);
  return `#${c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + by)), THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace)}`;
}

/** Collects shapes and joins those that share a material, so a room stays cheap to draw. */
class Kit {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.translate(x, y, z);
    for (const name of Object.keys(flat.attributes)) if (!["position", "normal", "uv"].includes(name)) flat.deleteAttribute(name);
    flat.clearGroups();
    this.parts.set(m, [...(this.parts.get(m) ?? []), flat]);
    return this;
  }
  /** A box by its size, standing with its base at `y`. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, look: Look = "flat", round = 0) {
    [w, h, d] = [w, h, d].map((v) => Math.max(0.02, v)) as [number, number, number];
    const r = Math.min(round, w / 2.1, h / 2.1, d / 2.1);
    return this.add(r > 0.02 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), paint(color, look), x, y + h / 2, z);
  }
  tube(top: number, bottom: number, h: number, x: number, y: number, z: number, color: string, look: Look = "flat", sides = 24) {
    return this.add(new THREE.CylinderGeometry(Math.max(0.01, top), Math.max(0.01, bottom), Math.max(0.02, h), sides), paint(color, look), x, y + h / 2, z);
  }
  ball(r: number, x: number, y: number, z: number, color: string, look: Look = "flat", sy = 1, sx = 1, sz = 1) {
    return this.add(new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz), paint(color, look), x, y, z);
  }
  legs(w: number, d: number, h: number, color: string, t = 0.16) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(t, h, t, sx * (w / 2 - t), 0, sz * (d / 2 - t), color);
    return this;
  }
  done(): THREE.Group {
    const group = new THREE.Group();
    for (const [m, list] of this.parts) {
      const mesh = new THREE.Mesh(list.length > 1 ? mergeGeometries(list) : list[0]!, m);
      mesh.castShadow = !m.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

/** Drawer or door fronts on the +z face. */
function fronts(k: Kit, w: number, h: number, d: number, y: number, cols: number, rows: number, color: string, knob = "#e9e4d8") {
  const cw = w / cols, rh = h / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + cw * (i + 0.5), by = y + rh * j + 0.05;
    k.box(cw - 0.1, rh - 0.1, 0.07, x, by, d / 2 + 0.02, color, "flat", 0.03);
    if (rows > 1) for (const s of cw > 1.6 ? [-1, 1] : [0]) k.ball(0.06, x + s * cw * 0.27, by + rh / 2, d / 2 + 0.1, knob, "shiny");
    else k.ball(0.07, x + (i % 2 ? -1 : 1) * (cw / 2 - 0.2), by + rh * 0.55, d / 2 + 0.1, knob, "shiny");
  }
}

const seat = (k: Kit, w: number, d: number, h: number, c: string, seats: number) => {
  const arm = Math.min(0.65, w * 0.17), back = Math.min(0.8, d * 0.28), top = Math.min(1.5, h * 0.5), inner = w - arm * 2;
  k.box(w - 0.1, top - 0.45, d - 0.1, 0, 0.25, 0, shade(c, -0.04), "soft", 0.1);
  k.box(w, h - 0.2, back, 0, 0.2, -d / 2 + back / 2, c, "soft", 0.22);
  for (const s of [-1, 1]) k.box(arm, Math.min(h * 0.72, top + 0.75), d - 0.05, s * (w / 2 - arm / 2), 0.2, 0, c, "soft", 0.2);
  for (let i = 0; i < seats; i++) {
    const cw = inner / seats, x = -inner / 2 + cw * (i + 0.5);
    k.box(cw - 0.04, 0.5, d - back - 0.05, x, top - 0.25, back / 2, shade(c, 0.05), "soft", 0.16);
    k.box(cw - 0.1, h - top - 0.1, 0.45, x, top + 0.2, -d / 2 + back + 0.15, shade(c, 0.03), "soft", 0.2);
  }
  k.legs(w - 0.3, d - 0.3, 0.25, DARK);
};

const sheets = (k: Kit, w: number, d: number, top: number, color: string, pillows: number) => {
  k.box(w - 0.1, 0.75, d - 0.3, 0, top - 0.75, 0.05, WHITE, "soft", 0.15);
  k.box(w + 0.12, 0.62, d * 0.66, 0, top - 0.55, d * 0.17, color, "soft", 0.18);
  k.box(w + 0.14, 0.18, d * 0.12, 0, top - 0.02, -d * 0.12, shade(color, 0.12), "soft", 0.08);
  const pw = (w - 0.3) / pillows;
  for (let i = 0; i < pillows; i++) k.box(pw - 0.15, 0.45, 1.25, -w / 2 + 0.15 + pw * (i + 0.5), top - 0.04, -d / 2 + 0.95, WHITE, "soft", 0.2);
};

const bars = (k: Kit, w: number, h: number, d: number, y: number, color: string) => {
  const t = 0.12;
  for (const z of [-1, 1]) for (const yy of [y, y + h - t]) k.box(w, t, t, 0, yy, z * (d / 2 - t / 2), color);
  for (const x of [-1, 1]) for (const yy of [y, y + h - t]) k.box(t, t, d, x * (w / 2 - t / 2), yy, 0, color);
  for (let i = 1, n = Math.round(w / 0.35); i < n; i++) for (const z of [-1, 1]) k.box(0.06, h, 0.06, -w / 2 + (w * i) / n, y, z * (d / 2 - t / 2), color);
  for (let i = 1, n = Math.round(d / 0.35); i < n; i++) for (const x of [-1, 1]) k.box(0.06, h, 0.06, x * (w / 2 - t / 2), y, -d / 2 + (d * i) / n, color);
};

const cook = (k: Kit, w: number, h: number, d: number, c: string) => {
  k.box(w, h, d, 0, 0, 0, c, "shiny", 0.05).box(w, 0.06, d, 0, h, 0, DARK, "shiny");
  k.box(w - 0.4, h * 0.42, 0.05, 0, h * 0.25, d / 2 + 0.02, "#22282b", "shiny", 0.02).box(w - 0.5, 0.08, 0.12, 0, h * 0.72, d / 2 + 0.1, METAL, "shiny");
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.tube(0.32, 0.32, 0.04, x * w * 0.24, h + 0.06, z * d * 0.22, "#4b5054");
  for (let i = 0; i < 4; i++) k.tube(0.07, 0.07, 0.1, (i - 1.5) * w * 0.2, h * 0.86, d / 2 + 0.03, METAL, "shiny");
};

/** `w` runs along the front, `d` front to back. */
export function furniture(kind: ThingKind, w: number, d: number, h: number, colorIn: string | null): THREE.Group {
  const c = colorIn ?? DEFAULT[kind] ?? "#c3b9a8";
  const k = new Kit();
  switch (kind) {
    case "bed": {
      const top = Math.min(2, h);
      k.box(w, h, 0.3, 0, 0, -d / 2 + 0.15, "#ece7dc", "soft", 0.1).box(w - 0.1, 0.6, d - 0.3, 0, 0.45, 0.1, "#d8d0c1", "soft", 0.05).legs(w - 0.2, d - 0.4, 0.45, WOOD);
      sheets(k, w, d - 0.3, top, c, w > 3.6 ? 2 : 1);
      break;
    }
    case "kids_bed":
      for (const z of [-1, 1]) {
        k.box(w, 0.14, 0.16, 0, h - 0.14, z * (d / 2 - 0.08), c, "flat", 0.06).box(w, 0.12, 0.12, 0, 0.7, z * (d / 2 - 0.08), c);
        for (let i = 0, n = 7; i <= n; i++) k.tube(0.05, 0.05, h - 0.75, -w / 2 + 0.1 + ((w - 0.2) * i) / n, 0.7, z * (d / 2 - 0.08), c, "flat", 8);
      }
      k.legs(w, d, 0.8, c).box(w - 0.1, 0.25, d - 0.2, 0, 0.6, 0, c);
      sheets(k, w - 0.25, d - 0.35, 1.5, colorIn ? "#e8e1d6" : "#cfd8dc", 1);
      break;
    case "crib":
      k.legs(w, d, h, c).box(w - 0.2, 0.4, d - 0.2, 0, 0.95, 0, "#f6efe6", "soft", 0.08);
      bars(k, w, h - 0.8, d, 0.8, c);
      break;
    case "sofa": seat(k, w, d, h, c, Math.max(2, Math.round((w - 1.3) / 2.2))); break;
    case "armchair": seat(k, w, d, h, c, 1); break;
    case "chair":
      k.legs(w, d, 1.45, c).box(w, 0.14, d, 0, 1.45, 0, c, "flat", 0.05).box(w, h - 1.9, 0.12, 0, 1.9, -d / 2 + 0.08, c, "flat", 0.05);
      for (const s of [-1, 1]) k.box(0.12, h - 1.5, 0.12, s * (w / 2 - 0.08), 1.5, -d / 2 + 0.08, c);
      break;
    case "stool": k.legs(w, d, h - 0.15, c, 0.12).box(w, 0.15, d, 0, h - 0.15, 0, c, "flat", 0.05); break;
    case "ottoman": k.tube(Math.min(w, d) / 2, Math.min(w, d) / 2 - 0.05, h - 0.15, 0, 0, 0, c, "soft", 32).ball(Math.min(w, d) / 2, 0, h - 0.15, 0, shade(c, 0.05), "soft", 0.16); break;
    case "table": case "desk":
      k.box(w, 0.14, d, 0, h - 0.14, 0, c, "flat", 0.05).legs(w - 0.1, d - 0.1, h - 0.14, c, 0.2);
      if (kind === "desk") { k.box(w * 0.3, 0.5, d - 0.3, w * 0.32, h - 0.65, 0, shade(c, -0.04)).ball(0.06, w * 0.32, h - 0.4, d / 2 - 0.1, METAL, "shiny"); }
      break;
    case "round_table": k.tube(Math.min(w, d) / 2, Math.min(w, d) / 2, 0.12, 0, h - 0.12, 0, c, "shiny", 36).tube(0.1, 0.14, h - 0.2, 0, 0.1, 0, c).tube(0.12, Math.min(w, d) * 0.33, 0.18, 0, 0, 0, c); break;
    case "dresser": case "nightstand":
      k.box(w, h - 0.35, d, 0, 0.3, 0, c, "flat", 0.03).box(w + 0.1, 0.1, d + 0.08, 0, h - 0.1, 0, shade(c, 0.05), "flat", 0.03).legs(w - 0.1, d - 0.1, 0.3, shade(c, -0.08));
      fronts(k, w - 0.1, h - 0.5, d, 0.35, w > 3.4 ? 2 : 1, kind === "dresser" ? 3 : 2, shade(c, 0.03));
      break;
    case "closet": {
      // Open at the top and the front, so it reads as a space behind the wall.
      const t = 0.18, hues = ["#7f97a8", "#d8cfc0", "#b0685a", "#5f7568", "#e6e1d6", "#8b7f9b"];
      k.box(w, 0.1, d, 0, -0.1, 0, "#b9b2a5").box(w, h, t, 0, 0, -d / 2 + t / 2, c);
      for (const s of [-1, 1]) k.box(t, h, d, s * (w / 2 - t / 2), 0, 0, c);
      const rail = Math.min(5.4, h - 0.5), deep = Math.min(1.7, d - 0.3), z = -d / 2 + t + deep / 2;
      k.box(w - t * 2, 0.08, 0.08, 0, rail, z, METAL);
      for (let x = -w / 2 + 0.5, i = 0; x < w / 2 - 0.4; x += 0.28, i++) if (i % 6 !== 5) k.box(0.16, Math.min(3, rail - 0.6) - (i % 3) * 0.3, deep * 0.75, x, rail - Math.min(3, rail - 0.6) + (i % 3) * 0.3, z, hues[(i * 5) % 6]!, "soft", 0.05);
      break;
    }
    case "wardrobe": k.box(w, h, d, 0, 0, 0, c, "flat", 0.02); fronts(k, w, h - 0.3, d, 0.2, Math.max(1, Math.round(w / 1.8)), 1, shade(c, 0.02), DARK); break;
    case "shelves": {
      const n = Math.max(2, Math.round(h / 1.2)), t = 0.09;
      k.box(w, h, 0.06, 0, 0, -d / 2 + 0.03, shade(c, -0.06));
      for (const s of [-1, 1]) k.box(t, h, d, s * (w / 2 - t / 2), 0, 0, c);
      for (let i = 0; i <= n; i++) k.box(w, t, d, 0, ((h - t) * i) / n, 0, c);
      const hues = ["#c96f5a", "#5d86a0", "#d9b25c", "#6f9474", "#8b7aa0", "#e2d7c3"];
      for (let i = 0; i < n; i++) for (let x = -w / 2 + 0.2, j = i * 5; x < w / 2 - 0.35; j++) {
        const bw = 0.12 + ((j * 7) % 5) * 0.03, bh = Math.min((h / n) * 0.78, 0.6 + ((j * 3) % 4) * 0.08);
        if (j % 7 !== 6) k.box(bw, bh, d * 0.6, x + bw / 2, ((h - t) * i) / n + t, 0, hues[j % hues.length]!);
        x += bw + (j % 7 === 6 ? 0.3 : 0.015);
      }
      break;
    }
    case "cabinet": case "counter": case "island": {
      const top = 0.12;
      k.box(w, h - top - 0.25, d - 0.05, 0, 0.25, -0.02, c).box(w - 0.1, 0.25, d - 0.4, 0, 0, -0.1, DARK);
      k.box(w + 0.05, top, d + 0.08, 0, h - top, 0, kind === "cabinet" ? shade(c, 0.04) : "#e4e0d8", kind === "cabinet" ? "flat" : "shiny", 0.02);
      fronts(k, w, h - top - 0.35, d - 0.05, 0.3, Math.max(1, Math.round(w / 1.6)), 1, shade(c, 0.03), METAL);
      break;
    }
    case "wall_cabinet": k.box(w, h, d, 0, 0, 0, c); fronts(k, w, h, d, 0, Math.max(1, Math.round(w / 1.5)), 1, shade(c, 0.03), METAL); break;
    case "toilet": {
      const z = -d / 2;
      k.box(w * 0.95, 1.25, 0.65, 0, 1.25, z + 0.33, c, "shiny", 0.1).box(w, 0.1, 0.72, 0, 2.5, z + 0.35, c, "shiny", 0.04);
      k.tube(0.45, 0.35, 1.2, 0, 0, z + 1.35, c, "shiny").add(new THREE.CylinderGeometry(0.62, 0.45, 0.45, 28).scale(1, 1, 1.3), paint(c, "shiny"), 0, 1.15, z + 1.5);
      k.add(new THREE.CylinderGeometry(0.64, 0.64, 0.08, 28).scale(1, 1, 1.3), paint(shade(c, -0.03), "shiny"), 0, 1.42, z + 1.5);
      break;
    }
    case "sink": k.tube(0.22, 0.32, h - 0.4, 0, 0, -0.1, c, "shiny").box(w, 0.42, d, 0, h - 0.42, 0, c, "shiny", 0.14).box(w * 0.7, 0.03, d * 0.55, 0, h - 0.01, 0.08, "#d3dbde", "shiny", 0.02).box(0.09, 0.4, 0.09, 0, h, -d / 2 + 0.2, METAL, "shiny"); break;
    case "vanity":
      k.box(w - 0.1, h - 0.3, d - 0.1, 0, 0.1, 0, c); fronts(k, w - 0.1, h - 0.45, d - 0.1, 0.15, Math.max(1, Math.round(w / 1.5)), 1, shade(c, 0.04), METAL);
      k.box(w, 0.2, d, 0, h - 0.2, 0, WHITE, "shiny", 0.05).add(new THREE.CylinderGeometry(0.6, 0.5, 0.04, 28).scale(Math.min(1.2, w / 2.2), 1, Math.min(0.85, d / 2.2)), paint("#dbe2e4", "shiny"), 0, h + 0.01, 0.05);
      k.box(0.09, 0.45, 0.09, 0, h, -d / 2 + 0.2, METAL, "shiny").box(0.08, 0.07, 0.4, 0, h + 0.4, -d / 2 + 0.38, METAL, "shiny");
      break;
    case "bathtub": {
      const t = 0.28, [long, short] = [Math.max(w, d), Math.min(w, d)], turn = d > w;
      const b = (bw: number, bh: number, bd: number, x: number, y: number, z: number, col: string) => (turn ? k.box(bd, bh, bw, z, y, x, col, "shiny", 0.08) : k.box(bw, bh, bd, x, y, z, col, "shiny", 0.08));
      b(long, 0.35, short, 0, 0, 0, c);
      for (const s of [-1, 1]) { b(long, h, t, 0, 0, s * (short / 2 - t / 2), c); b(t * 1.4, h, short, s * (long / 2 - t * 0.7), 0, 0, c); }
      b(long - 0.7, 0.03, short - 0.5, 0, 0.36, 0, "#e4eef0");
      break;
    }
    case "shower": {
      k.box(w, 0.25, d, 0, 0, 0, WHITE, "shiny", 0.04).box(w, h - 0.25, 0.05, 0, 0.25, d / 2, "#bfd8de", "glass").box(0.05, h - 0.25, d, w / 2, 0.25, 0, "#bfd8de", "glass");
      k.tube(0.05, 0.05, h - 2.5, 0, 2.2, -d / 2 + 0.15, METAL, "shiny").tube(0.3, 0.3, 0.06, 0, h - 0.35, -d / 2 + 0.5, METAL, "shiny");
      break;
    }
    case "curtain": {
      const [long, turn] = [Math.max(w, d), d > w];
      const n = Math.max(6, Math.round(long * 7)), pts = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(-long / 2 + (long * i) / n, Math.sin(i * 1.7) * 0.09));
      const s = new THREE.Shape([...pts.map((p) => new THREE.Vector2(p.x, p.y + 0.04)), ...[...pts].reverse().map((p) => new THREE.Vector2(p.x, p.y - 0.04))]);
      const g = new THREE.ExtrudeGeometry(s, { depth: h - 0.15, bevelEnabled: false }).rotateX(-Math.PI / 2);
      if (turn) g.rotateY(Math.PI / 2);
      k.add(g, paint(c, "soft"));
      const rod = new THREE.CylinderGeometry(0.05, 0.05, long + 0.4, 10).rotateZ(Math.PI / 2);
      if (turn) rod.rotateY(Math.PI / 2);
      k.add(rod, paint(DARK), 0, h - 0.1, 0);
      break;
    }
    case "radiator":
      k.box(w, h, d, 0, 0, 0, c, "flat", 0.04).box(w + 0.12, 0.08, d + 0.08, 0, h, 0, shade(c, 0.03), "flat", 0.02).box(w - 0.5, h - 0.7, 0.03, 0, 0.35, d / 2 + 0.01, shade(c, -0.14));
      for (let i = 1, n = Math.round(w * 4); i < n; i++) k.box(0.05, h - 0.7, 0.05, -w / 2 + 0.25 + ((w - 0.5) * i) / n, 0.35, d / 2 + 0.03, c);
      break;
    case "fireplace":
      for (const s of [-1, 1]) k.box(w * 0.2, h - 0.3, d, s * w * 0.4, 0, 0, c);
      k.box(w * 0.6, h * 0.35, d, 0, h * 0.65 - 0.3, 0, c).box(w + 0.4, 0.3, d + 0.3, 0, h - 0.3, 0.05, WHITE, "flat", 0.03).box(w * 0.6, h * 0.65, 0.1, 0, 0, -d / 2 + 0.05, "#2b2725");
      break;
    case "tv": k.box(w, h, 0.15, 0, 0, 0, "#17191b", "shiny", 0.03).box(w - 0.12, h - 0.12, 0.02, 0, 0.06, 0.08, "#2d3f49", "mirror"); break;
    case "lamp": {
      const r = Math.min(0.75, Math.max(0.4, Math.max(w, d) / 2)), sh = Math.min(0.9, h * 0.35);
      k.tube(r * 0.65, r * 0.65, 0.08, 0, 0, 0, "#6b5a41").tube(0.04, 0.04, h - sh * 0.5, 0, 0.05, 0, "#8a744f").add(new THREE.CylinderGeometry(r * 0.55, r, sh, 28, 1, true), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, side: THREE.DoubleSide }), 0, h - sh / 2, 0);
      break;
    }
    case "wall_light": k.box(0.3, 0.5, 0.1, 0, 0.1, -d / 2 + 0.05, "#a08050").tube(0.18, 0.35, 0.45, 0, h * 0.4, 0, c, "glow"); break;
    case "rug": k.box(w, 0.06, d, 0, 0, 0, c, "soft").box(w - 0.7, 0.065, d - 0.7, 0, 0, 0, shade(c, -0.05), "soft").box(w - 1, 0.07, d - 1, 0, 0, 0, c, "soft"); break;
    case "mirror": k.box(w, h, 0.14, 0, 0, -d / 2 + 0.07, c, "flat", 0.05).box(w - 0.22, h - 0.22, 0.03, 0, 0.11, -d / 2 + 0.15, "#cfdde2", "mirror"); break;
    case "picture": k.box(w, h, 0.1, 0, 0, -d / 2 + 0.05, WHITE).box(w - 0.3, h - 0.3, 0.03, 0, 0.15, -d / 2 + 0.11, c); break;
    case "plant": {
      const r = Math.min(w, d) / 2, pot = Math.min(1.1, h * 0.35);
      k.tube(r * 0.6, r * 0.45, pot, 0, 0, 0, "#c98f6c");
      for (let i = 0; i < 9; i++) { const a = i * 2.4, y = pot + (h - pot) * (0.25 + (i / 9) * 0.6); k.ball(r * 0.55, Math.cos(a) * r * 0.45, y, Math.sin(a) * r * 0.45, shade(c, ((i % 3) - 1) * 0.05), "soft", 0.8); }
      break;
    }
    case "basket": {
      const r = Math.min(w, d) / 2;
      if (Math.max(w, d) > Math.min(w, d) * 1.4) k.box(w, h, d, 0, 0, 0, c, "soft", 0.12).box(w + 0.06, 0.15, d + 0.06, 0, h * 0.8, 0, shade(c, -0.08), "soft", 0.05);
      else k.tube(r, r * 0.88, h, 0, 0, 0, c, "soft", 24).tube(r + 0.03, r + 0.03, 0.12, 0, h * 0.82, 0, shade(c, -0.08), "soft", 24);
      break;
    }
    case "refrigerator":
      k.box(w, h, d, 0, 0, 0, c, "shiny", 0.06);
      for (const s of [-1, 1]) k.box(w / 2 - 0.04, h * 0.62, 0.08, s * w * 0.25, h * 0.36, d / 2 + 0.03, shade(c, 0.04), "shiny", 0.03).box(0.08, h * 0.35, 0.1, s * 0.15, h * 0.48, d / 2 + 0.13, METAL, "shiny");
      k.box(w - 0.04, h * 0.31, 0.08, 0, 0.12, d / 2 + 0.03, shade(c, 0.04), "shiny", 0.03).box(w * 0.7, 0.08, 0.1, 0, h * 0.3, d / 2 + 0.13, METAL, "shiny");
      break;
    case "range": cook(k, w, h, d, c); break;
    case "dishwasher": k.box(w, h, d, 0, 0, 0, c, "shiny", 0.04).box(w - 0.3, 0.09, 0.12, 0, h * 0.82, d / 2 + 0.08, METAL, "shiny"); break;
    case "microwave": k.box(w, h, d, 0, 0, 0, c, "shiny", 0.04).box(w * 0.68, h - 0.25, 0.03, -w * 0.13, 0.12, d / 2 + 0.01, "#1f2426", "shiny"); break;
    case "washer": case "dryer":
      k.box(w, h, d, 0, 0, 0, c, "shiny", 0.08).add(new THREE.CylinderGeometry(w * 0.33, w * 0.33, 0.08, 32).rotateX(Math.PI / 2), paint(METAL, "shiny"), 0, h * 0.45, d / 2 + 0.03);
      k.add(new THREE.CylinderGeometry(w * 0.26, w * 0.26, 0.1, 32).rotateX(Math.PI / 2), paint("#3a4a52", "shiny"), 0, h * 0.45, d / 2 + 0.04).box(w - 0.2, 0.3, 0.04, 0, h - 0.42, d / 2 + 0.02, shade(c, -0.12));
      break;
    case "water_heater": k.tube(Math.min(w, d) / 2, Math.min(w, d) / 2, h - 0.3, 0, 0.15, 0, c, "shiny", 32).tube(0.09, 0.09, 1, -0.3, h - 0.2, 0, "#b87333", "shiny").tube(0.09, 0.09, 1, 0.3, h - 0.2, 0, "#b87333", "shiny").box(0.5, 0.5, 0.2, 0, 0.6, Math.min(w, d) / 2, DARK); break;
    case "furnace": k.box(w, h, d, 0, 0, 0, c, "flat", 0.03).box(w - 0.3, h * 0.35, 0.04, 0, h * 0.5, d / 2 + 0.01, shade(c, -0.08)).box(w * 0.6, 1.2, d * 0.6, 0, h, 0, METAL, "shiny"); break;
    case "stairs_up": case "stairs_down": {
      // Walked towards +z. `h` cuts a flight off where the walls are cut.
      const n = Math.max(4, Math.min(14, Math.round(d / 0.8))), run = d / n, rise = 0.62, up = kind === "stairs_up";
      for (let i = 0; i < n; i++) {
        const top = up ? Math.min(h, (i + 1) * rise) : -(i + 1) * rise, z = -d / 2 + run * (i + 0.5), base = up ? 0 : -n * rise - 0.1;
        k.box(w, top - base, run, 0, base, z, shade(c, -0.03)).box(w, 0.08, run + 0.08, 0, top - 0.04, z - 0.04, shade(c, 0.05));
      }
      if (!up) for (const s of [-1, 1]) {
        const long = Math.hypot(d, n * rise), rail = new THREE.BoxGeometry(0.12, 0.16, long).rotateX(Math.atan2(n * rise, d));
        k.add(rail, paint("#8a6446"), s * (w / 2 - 0.12), 2.7 - (n * rise) / 2, 0);
        for (let i = 0; i < n; i += 2) k.box(0.08, 2.7, 0.08, s * (w / 2 - 0.12), -(i + 1) * rise, -d / 2 + run * (i + 0.5), WHITE);
      }
      break;
    }
    default: k.box(w, h, d, 0, 0, 0, c, "flat", 0.08);
  }
  return k.done();
}
