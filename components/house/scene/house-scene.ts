/**
 * The house in 3D. One foot is one unit; x and z follow the floor plan, y is up.
 * Draws only when something changes, so it costs no battery while you read.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { furniture, paint, shade } from "@/components/house/scene/furniture";
import type { ViewRoom } from "@/components/house/HouseView";
import { corners, holes, OUTSIDE, openings, things, walls, type Pt, type Thing, type ThingKind, type Wall } from "@/lib/house/space";

export type SceneOptions = { floor: number | "all"; focus: string | null; mode: "look" | "work"; picked: number | null; dark: boolean };
export type Tap = { room: string; thing: number | null };
export type Dimension = { key: string; at: [number, number, number]; feet: number; show: boolean };
export type Anchor = { id: string; at: [number, number, number]; room: ViewRoom };

const CUT = 4.2; // walls are sliced here so you can look in
const THICK = 0.22;
const STATUS = { ok: null, due: "#f0c674", late: "#e58b7b" };
const HANGS: ReadonlySet<ThingKind> = new Set(["mirror", "picture", "wall_light", "curtain", "tv", "wall_cabinet"]);
const TURN = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 };
/** Appliances people record that have a place on the floor. */
const APPLIANCE: Record<string, [ThingKind, number, number, number]> = {
  refrigerator: ["refrigerator", 3, 2.6, 5.8], range: ["range", 2.5, 2.2, 3], dishwasher: ["dishwasher", 2, 2, 2.8], microwave: ["microwave", 2, 1.3, 1.2], washer: ["washer", 2.3, 2.3, 3.2],
  dryer: ["dryer", 2.3, 2.3, 3.2], water_heater: ["water_heater", 2, 2, 5], water_heater_tankless: ["water_heater", 1.5, 1, 2.5], furnace: ["furnace", 2, 2.4, 5], boiler: ["furnace", 2, 2, 4],
  heat_pump: ["furnace", 2.6, 2.6, 3], air_conditioner: ["furnace", 2.6, 2.6, 3], sump_pump: ["basket", 1.4, 1.4, 1.2], water_softener: ["water_heater", 1.3, 1.3, 4], water_filter: ["water_heater", 0.8, 0.8, 2.5], other: ["other", 1.8, 1.8, 2.5],
};

// ------------------------------------------------------------------ surfaces

const textures = new Map<string, THREE.Texture>();
function surface(material: string | null | undefined, color: string): THREE.Material {
  const type = material === "hardwood" || material === "laminate" || material === "vinyl" ? "wood" : material === "tile" || material === "stone" ? "tile" : material === "carpet" ? "carpet" : null;
  if (!type || typeof document === "undefined") return paint(color, "soft");
  const key = `${type}:${color}`;
  let map = textures.get(key);
  if (!map) {
    const size = 512, c = document.createElement("canvas"), g = c.getContext("2d")!;
    c.width = c.height = size;
    g.fillStyle = color;
    g.fillRect(0, 0, size, size);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    if (type === "wood") {
      const rows = 16, h = size / rows;
      for (let i = 0; i < rows; i++) for (let x = -rnd() * 200; x < size;) {
        const w = 170 + rnd() * 190;
        g.fillStyle = shade(color, (rnd() - 0.5) * 0.09);
        g.fillRect(x, i * h, w, h);
        g.fillStyle = "rgba(0,0,0,.22)";
        g.fillRect(x, i * h, 1.5, h);
        g.fillRect(x, i * h, w, 1.2);
        g.strokeStyle = "rgba(0,0,0,.05)";
        for (let k = 0; k < 3; k++) { const y = i * h + rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + rnd() * 4 - 2); g.stroke(); }
        x += w;
      }
    } else if (type === "tile") {
      const n = 8, s = size / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = shade(color, (rnd() - 0.5) * 0.03); g.fillRect(i * s, j * s, s, s); }
      g.strokeStyle = shade(color, -0.13);
      g.lineWidth = 3;
      for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, size); g.moveTo(0, i * s); g.lineTo(size, i * s); g.stroke(); }
    } else for (let i = 0; i < 26000; i++) { g.fillStyle = shade(color, (rnd() - 0.5) * 0.12); g.fillRect(rnd() * size, rnd() * size, 2, 2); }
    map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    map.repeat.setScalar(1 / 8); // one image covers eight feet
    textures.set(key, map);
  }
  return new THREE.MeshStandardMaterial({ map, roughness: type === "tile" ? 0.5 : 0.85 });
}

// ------------------------------------------------------------------ one room

type Side = { a: THREE.Vector3; inward: THREE.Vector3; full: THREE.Object3D; stub: THREE.Object3D; hung: THREE.Object3D[] };
type Built = { room: ViewRoom; group: THREE.Group; sides: Side[]; targets: THREE.Mesh[]; things: { index: number; group: THREE.Object3D; thing: Thing }[] };

/** A wall with real holes for its doors and windows, from the wall line inwards. */
function wall(w: Wall, doors: ReturnType<typeof holes>, height: number, skin: { inside: string; outside: string; lower: string | null; trim: string }): THREE.Group {
  const g = new THREE.Group();
  const panel = (top: number, bottom: number, thick: number, mats: [THREE.Material, THREE.Material, THREE.Material]) => {
    const s = new THREE.Shape();
    s.moveTo(0, bottom).lineTo(w.length, bottom).lineTo(w.length, top).lineTo(0, top).closePath();
    for (const h of doors) {
      const lo = Math.max(bottom, h.kind === "window" ? 2.8 : 0), hi = Math.min(top, h.kind === "opening" ? 7.2 : 6.8);
      if (hi - lo < 0.05) continue;
      const e = 0.002, x1 = Math.max(e, h.from), x2 = Math.min(w.length - e, h.to), y1 = Math.max(bottom + e, lo), y2 = Math.min(top - e, hi);
      s.holes.push(new THREE.Path().moveTo(x1, y1).lineTo(x1, y2).lineTo(x2, y2).lineTo(x2, y1).closePath() as THREE.Path);
    }
    const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
    // The two faces come first, back then front, so each can have its own colour.
    const [lids, edges] = geo.groups;
    geo.clearGroups();
    geo.addGroup(0, lids!.count / 2, 0);
    geo.addGroup(lids!.count / 2, lids!.count / 2, 1);
    geo.addGroup(edges!.start, edges!.count, 2);
    const m = new THREE.Mesh(geo, mats);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const trim = paint(skin.trim), bar = (x1: number, x2: number, y1: number, y2: number, z = THICK, t = 0.07) => {
    y2 = Math.min(y2, height);
    if (x2 - x1 < 0.02 || y2 - y1 < 0.02) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, y2 - y1, t), trim);
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, z + t / 2);
    m.receiveShadow = true;
    g.add(m);
  };
  g.add(panel(height, 0, THICK, [paint(skin.outside), paint(skin.inside, "soft"), paint(skin.trim)]));
  if (skin.lower) {
    const p = panel(Math.min(3, height - 0.1), 0, 0.03, [paint(skin.lower), paint(skin.lower), paint(skin.lower)]);
    p.position.z = THICK;
    g.add(p);
  }
  // Skirting and rail stop at the doors.
  let from = 0;
  for (const h of [...doors.filter((d) => d.kind !== "window"), { from: w.length, to: w.length }]) {
    bar(from, h.from, 0, 0.45);
    if (skin.lower && height > 3.2) bar(from, h.from, 2.95, 3.1);
    from = h.to;
  }
  for (const h of height < 1 ? [] : doors) {
    const top = Math.min(height, h.kind === "opening" ? 7.2 : 6.8), low = h.kind === "window" ? 2.8 : 0, t = h.kind === "opening" ? 0.12 : 0.28, z = THICK, deep = 0.09;
    bar(h.from - t, h.from, low, top, z, deep);
    bar(h.to, h.to + t, low, top, z, deep);
    if (height > 7) bar(h.from - t, h.to + t, top, top + t, z, deep);
    if (h.kind === "window") {
      bar(h.from - t - 0.1, h.to + t + 0.1, low - 0.22, low, z, 0.28);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(h.to - h.from, top - low), paint("#a9cfe0", "glass"));
      glass.position.set((h.from + h.to) / 2, (top + low) / 2, THICK / 2);
      g.add(glass);
      bar(h.from, h.from + 0.1, low, top, 0.06, 0.1);
      bar(h.to - 0.1, h.to, low, top, 0.06, 0.1);
      if (height > 5) bar(h.from, h.to, 4.75, 4.88, 0.06, 0.1);
    }
  }
  // Built along x with the room side at +z. Turn it onto the plan.
  const ux = (w.b[0] - w.a[0]) / w.length, uz = (w.b[1] - w.a[1]) / w.length;
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(ux, 0, uz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(w.inward[0], 0, w.inward[1])).setPosition(w.a[0], 0, w.a[1]));
  // Walking the outline the other way round mirrors the wall, which would turn its faces inside out.
  if (g.matrix.determinant() < 0) throw new Error("mirrored wall");
  return g;
}

function buildRoom(room: ViewRoom, opt: SceneOptions): Built {
  const group = new THREE.Group(), focus = opt.focus === room.id, work = opt.mode === "work";
  group.position.set(room.x, 0, room.y);
  const outline = corners(room);
  const height = room.layout?.height ?? 8;
  const targets: THREE.Mesh[] = [];
  const outdoor = room.look === undefined && /deck|porch|patio|yard/i.test(room.name);
  const hue = (hex: string | null | undefined, fallback: string) => (work ? STATUS[room.status] ?? "#e3e6e3" : hex ?? fallback);

  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, -y)));
  const floor = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: false }), [work ? paint(hue(null, "")) : surface(room.look?.material, hue(room.look?.floor, "#d6c6ab")), paint("#b9b2a5")]);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.35;
  floor.receiveShadow = true;
  floor.userData = { room: room.id, thing: null } satisfies Tap;
  group.add(floor);
  targets.push(floor);

  // Always walk the outline the same way, so every wall is built facing in.
  const ring = walls(outline).some((w) => { const ux = (w.b[0] - w.a[0]) / w.length, uz = (w.b[1] - w.a[1]) / w.length; return -uz * w.inward[0] + ux * w.inward[1] < 0; }) ? [...outline].reverse() : outline;
  const skin = { inside: work ? "#f4f3ef" : room.look?.wall ?? "#efebe2", outside: opt.dark ? "#8f958f" : "#dcd8cf", lower: work ? null : room.layout?.lower_wall ?? null, trim: "#faf8f3" };
  const ops = openings(room);
  const sides = outdoor ? [] : walls(ring).map((w): Side => {
    const found = holes(w, ops), full = wall(w, found, focus ? height : CUT, skin);
    const stub = wall(w, found, 0.35, { ...skin, lower: null });
    stub.visible = false;
    group.add(full, stub);
    return { a: new THREE.Vector3(w.a[0] + room.x, 0, w.a[1] + room.y), inward: new THREE.Vector3(w.inward[0], 0, w.inward[1]), full, stub, hung: [] };
  });

  const placed: Built["things"] = [];
  const stand = (t: Thing, index: number | null, tint: string | null) => {
    const across = t.faces === "left" || t.faces === "right";
    const [w, d] = across ? [t.d, t.w] : [t.w, t.d];
    const flight = t.kind === "stairs_up" || t.kind === "stairs_down";
    const g = furniture(t.kind, w, d, focus ? t.h : Math.min(t.h, t.kind === "stairs_up" || t.kind === "closet" ? CUT : 4.8), tint ?? t.color);
    // Flights are walked in the direction they face; everything else shows its front there.
    g.rotation.y = TURN[t.faces];
    g.position.set(t.x + t.w / 2, t.z, t.y + t.d / 2);
    if (tint || (index !== null && opt.picked === index && focus)) g.traverse((o) => { if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) o.material = paint(tint ?? "#2f9e8f"); });
    // Tapping anywhere on its box picks it, however thin its legs are.
    const hit = new THREE.Mesh(new THREE.BoxGeometry(Math.max(t.w, 0.8), Math.max(t.h, 0.3), Math.max(t.d, 0.8)), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(t.x + t.w / 2, t.z + Math.max(t.h, 0.3) / 2 + (flight && t.kind === "stairs_down" ? -t.h : 0), t.y + t.d / 2);
    hit.userData = { room: room.id, thing: index } satisfies Tap;
    group.add(g, hit);
    targets.push(hit);
    if (index !== null) placed.push({ index, group: g, thing: t });
    return g;
  };
  const list = things(room);
  for (const t of list) {
    const high = HANGS.has(t.kind) && (t.z > 1.5 || t.kind === "curtain");
    if (high && !focus) continue; // it would hang above the sliced wall
    if (work && t.kind === "rug") continue;
    const g = stand(t, t.index, work ? "#d5d8d4" : null);
    if ((HANGS.has(t.kind) || (t.kind === "closet" && focus)) && sides.length) {
      const mid: Pt = [t.x + t.w / 2 + room.x, t.y + t.d / 2 + room.y];
      const off = (s: Side) => Math.abs((mid[0] - s.a.x) * s.inward.x + (mid[1] - s.a.z) * s.inward.z);
      sides.reduce((a, b) => (off(b) < off(a) ? b : a)).hung.push(g);
    }
  }
  // Recorded appliances the photos didn't place line up along the back wall.
  const free = room.objects.filter((o) => {
    const kind = APPLIANCE[o.kind]?.[0], i = list.findIndex((t) => t.kind === kind);
    if (i < 0) return Boolean(kind);
    if (work && o.status !== "ok") placed.find((p) => p.index === list[i]!.index)?.group.traverse((m) => { if (m instanceof THREE.Mesh) m.material = paint(STATUS[o.status]!); });
    return false;
  });
  // Known appliances nobody has placed: a dishwasher goes under the counter, the rest wherever a wall is free.
  const taken: Box[] = list.filter((t) => t.h > 0.2 && t.z < 3 && !OUTSIDE.has(t.kind));
  const counter = list.find((t) => t.kind === "counter" && Math.max(t.w, t.d) >= 4);
  for (const o of free) {
    const [kind, w, d, h] = APPLIANCE[o.kind]!;
    const under = kind === "dishwasher" ? counter : undefined;
    const spot = under ? tuck(under, w) : freeSpot(room, taken, w, d);
    if (!spot) continue;
    if (!under) taken.push(spot);
    stand({ kind, name: o.name, ...spot, h: under ? under.h - 0.3 : h, z: 0, color: null }, null, work ? STATUS[o.status] ?? "#9fb8b0" : null);
  }
  return { room, group, sides, targets, things: placed };
}

type Box = Pick<Thing, "x" | "y" | "w" | "d">;
type Spot = Box & Pick<Thing, "faces">;

/** Built into a counter, with only its front showing. */
function tuck(c: Thing, w: number): Spot {
  const out = 0.08, along = c.faces === "up" || c.faces === "down", back = c.faces === "up" || c.faces === "left" ? out : 0;
  return along ? { x: c.x + 0.4, y: c.y - back, w, d: c.d + out, faces: c.faces } : { x: c.x - back, y: c.y + 0.4, w: c.w + out, d: w, faces: c.faces };
}

/** The first gap along a wall: back, left, right, front. */
function freeSpot(room: ViewRoom, taken: Box[], w: number, d: number): Spot | null {
  const gap = 0.3, rim = corners(room);
  const inside = (b: Box) => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.d], [b.x, b.y + b.d]].every(([px, py]) => {
    let odd = false;
    rim.forEach(([ax, ay], i) => { const [bx, by] = rim[(i + 1) % rim.length]!; if (ay > py! !== by > py! && px! < ((bx - ax) * (py! - ay)) / (by - ay) + ax) odd = !odd; });
    return odd;
  });
  for (const faces of ["down", "right", "left", "up"] as const) {
    const along = faces === "down" || faces === "up", length = along ? room.w : room.d;
    for (let at = gap; at + w <= length - gap; at += 0.5) {
      const b: Box = along ? { x: at, y: faces === "down" ? gap : room.d - d - gap, w, d } : { x: faces === "right" ? gap : room.w - d - gap, y: at, w: d, d: w };
      if (inside(b) && !taken.some((t) => b.x < t.x + t.w + 0.2 && t.x < b.x + b.w + 0.2 && b.y < t.y + t.d + 0.2 && t.y < b.y + b.d + 0.2)) return { ...b, faces };
    }
  }
  return null;
}

// ----------------------------------------------------------------- the scene

export class HouseScene {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.5, 900);
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private sun = new THREE.DirectionalLight("#fffaf2", 1.15);
  private built: Built[] = [];
  private lift = new Map<number, number>();
  private queued = 0;
  private flight: { from: THREE.Vector3; to: THREE.Vector3; look: [THREE.Vector3, THREE.Vector3]; start: number } | null = null;
  private stage = "";
  private shape = 0;
  private watcher: ResizeObserver;
  private lines: { a: Pt; inward: Pt; twin: boolean; parts: THREE.Object3D[] }[] = [];
  anchors: Anchor[] = [];
  dimensions: Dimension[] = [];

  /** Throws if the phone can't do 3D. `onFrame` runs after each drawing so labels can follow. */
  constructor(private canvas: HTMLCanvasElement, private onFrame: () => void, private onTap: (tap: Tap | null) => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#efebe4", 2.25), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.06;
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.minPolarAngle = 0.05;
    this.controls.maxPolarAngle = 1.45;
    this.controls.addEventListener("change", () => this.draw());
    canvas.addEventListener("pointerdown", this.press);
    canvas.addEventListener("pointerup", this.release);
    this.watcher = new ResizeObserver(() => this.resize());
    this.watcher.observe(canvas.parentElement!);
  }

  /** Swiping up and down on the page should scroll it, not trap the finger. */
  scrollable(on: boolean) { this.canvas.style.touchAction = on ? "pan-y" : "none"; }

  private down: { x: number; y: number } | null = null;
  private press = (e: PointerEvent) => { this.flight = null; this.down = { x: e.clientX, y: e.clientY }; };
  private release = (e: PointerEvent) => {
    if (!this.down || Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 8) return;
    const b = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.camera);
    const hit = ray.intersectObjects(this.built.filter((r) => r.group.visible).flatMap((r) => r.targets), false)[0];
    this.onTap(hit ? (hit.object.userData as Tap) : null);
  };

  show(rooms: ViewRoom[], opt: SceneOptions) {
    for (const b of this.built) {
      this.scene.remove(b.group);
      b.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    }
    const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b);
    const shown = rooms.filter((r) => (opt.focus ? r.id === opt.focus : opt.floor === "all" || r.floor === opt.floor));
    // Storeys are lifted clear of each other so every room stays in view.
    const wide = Math.max(10, ...rooms.map((r) => Math.max(r.x + r.w, r.y + r.d)));
    this.lift = new Map(floors.map((f, i) => [f, opt.floor === "all" && !opt.focus ? i * (wide * 0.55 + 6) : 0]));
    this.built = shown.map((r) => buildRoom(r, opt));
    for (const b of this.built) { b.group.position.y = this.lift.get(b.room.floor)!; this.scene.add(b.group); }

    const box = new THREE.Box3();
    for (const b of this.built) box.expandByObject(b.group);
    if (box.isEmpty()) box.set(new THREE.Vector3(), new THREE.Vector3(10, 4, 10));
    const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), r = size.length() / 2;
    this.sun.position.copy(mid).add(new THREE.Vector3(-0.45, 1.25, 0.55).multiplyScalar(r * 1.6));
    this.sun.target.position.copy(mid);
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 4 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;

    this.anchors = opt.focus ? [] : this.built.map(({ room, group }) => {
      const o = corners(room), [cx, cy] = middle(o);
      return { id: room.id, room, at: [room.x + cx, group.position.y + 0.3, room.y + cy] };
    });
    this.dimensions = [];
    if (opt.focus && this.built[0]) this.measure(this.built[0]);

    const stage = `${opt.focus}|${opt.floor}|${rooms.length}`;
    this.controls.maxDistance = r * 9;
    this.controls.minDistance = 4;
    if (stage !== this.stage) { const first = this.stage === ""; this.stage = stage; this.frame(!first); }
    this.draw();
  }

  /** Dimension lines on the floor just outside each wall. */
  private measure(b: Built) {
    const line = paint("#2f7d74"), room = b.room, all = walls(corners(room));
    this.lines = [];
    all.forEach((w, i) => {
      if (w.length < 1.5) return;
      const parts: THREE.Object3D[] = [];
      // Opposite walls of the same length need only one label: the near one.
      const twin = all.some((o) => o !== w && Math.abs(o.length - w.length) < 0.05 && o.inward[0] * w.inward[0] + o.inward[1] * w.inward[1] < -0.99);
      this.lines.push({ a: w.a, inward: w.inward, twin, parts });
      const out = 0.9, ax = w.a[0] - w.inward[0] * out, az = w.a[1] - w.inward[1] * out, bx = w.b[0] - w.inward[0] * out, bz = w.b[1] - w.inward[1] * out;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w.length, 0.05, 0.07), line);
      bar.position.set((ax + bx) / 2, 0, (az + bz) / 2);
      bar.rotation.y = -Math.atan2(bz - az, bx - ax);
      b.group.add(bar);
      parts.push(bar);
      for (const [x, z] of [[ax, az], [bx, bz]] as const) {
        const end = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.7), line);
        end.position.set(x, 0, z);
        end.rotation.y = bar.rotation.y;
        b.group.add(end);
        parts.push(end);
      }
      this.dimensions.push({ key: `w${i}`, feet: w.length, show: true, at: [(ax + bx) / 2 + room.x - w.inward[0] * 0.5, 0.1, (az + bz) / 2 + room.y - w.inward[1] * 0.5] });
    });
  }

  /** Stand back just far enough to fit everything, from the usual corner. */
  private frame(glide: boolean) {
    const dir = new THREE.Vector3(0.5, 1.05, 0.86).normalize(), pts: THREE.Vector3[] = [];
    for (const b of this.built) {
      const y = b.group.position.y, add = (x: number, z: number, h: number) => pts.push(new THREE.Vector3(x, y + h, z));
      const whole = this.stage.startsWith("null"), rim = corners(b.room);
      for (const [x, z] of rim) for (const h of [0, whole ? CUT : 8]) add(x + b.room.x, z + b.room.y, h);
      // Up close, leave space for the dimension lines.
      if (!whole) for (const w of walls(rim)) for (const [x, z] of [w.a, w.b]) add(x - w.inward[0] * 1.8 + b.room.x, z - w.inward[1] * 1.8 + b.room.y, 0);
      for (const t of things(b.room)) if (OUTSIDE.has(t.kind)) for (const x of [t.x, t.x + t.w]) for (const z of [t.y, t.y + t.d]) for (const h of [0, t.kind === "stairs_down" ? 0 : Math.min(t.h, this.stage.startsWith("null") ? CUT : 8)]) add(x + b.room.x, z + b.room.y, h);
    }
    if (pts.length === 0) return;
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right);
    const ty = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * (this.stage.startsWith("null") ? 0.95 : 0.9), tx = ty * (this.camera.aspect || 1);
    // Slide sideways and back until the four outermost points touch the edges.
    let look = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3()), dist = 0;
    for (let i = 0; i < 12; i++) {
      dist = 0;
      const rel = pts.map((p) => { const q = p.clone().sub(look); return { x: q.dot(right), y: q.dot(up), z: q.dot(dir) }; });
      for (const q of rel) dist = Math.max(dist, q.z + Math.abs(q.x) / tx, q.z + Math.abs(q.y) / ty);
      const sx = rel.map((q) => q.x / (dist - q.z)), sy = rel.map((q) => q.y / (dist - q.z));
      look = look.clone().addScaledVector(right, ((Math.max(...sx) + Math.min(...sx)) / 2) * dist).addScaledVector(up, ((Math.max(...sy) + Math.min(...sy)) / 2) * dist);
    }
    const to = look.clone().addScaledVector(dir, dist);
    if (glide && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) this.flight = { from: this.camera.position.clone(), to, look: [this.controls.target.clone(), look], start: performance.now() };
    else { this.camera.position.copy(to); this.controls.target.copy(look); this.controls.update(); }
  }

  /** A quarter turn, for people who would rather tap than drag. */
  turn() {
    const arm = this.camera.position.clone().sub(this.controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    this.camera.position.copy(this.controls.target).add(arm);
    this.controls.update();
    this.draw();
  }
  zoom(by: number) {
    this.camera.position.sub(this.controls.target).multiplyScalar(by).add(this.controls.target);
    this.controls.update();
    this.draw();
  }

  /** Which way is "away from you", in quarter turns from the top of the plan. */
  heading(): number {
    const v = this.controls.target.clone().sub(this.camera.position);
    return (Math.round(Math.atan2(v.x, -v.z) / (Math.PI / 2)) + 4) % 4;
  }

  /** Where a point in the house is on screen, or null when it is out of sight. */
  project([x, y, z]: [number, number, number]): { x: number; y: number } | null {
    const p = new THREE.Vector3(x, y, z).project(this.camera), box = this.canvas.parentElement!;
    return p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05 ? null : { x: ((p.x + 1) / 2) * box.clientWidth, y: ((1 - p.y) / 2) * box.clientHeight };
  }

  /** How long the width of a room looks, to decide whether its name fits. */
  spread(room: ViewRoom): number {
    const y = (this.lift.get(room.floor) ?? 0), at = (x: number, z: number) => new THREE.Vector3(x, y, z).project(this.camera).x;
    const xs = corners(room).map(([a, b]) => at(a + room.x, b + room.y));
    return ((Math.max(...xs) - Math.min(...xs)) / 2) * this.canvas.parentElement!.clientWidth;
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!;
    if (!w || !h) return;
    const first = this.camera.aspect === 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (first || Math.abs(this.shape - w / h) > 0.15) { this.shape = w / h; this.frame(false); }
    this.render();
  }
  draw() { this.queued ||= requestAnimationFrame(() => { this.queued = 0; this.render(); }); }
  private render() {
    if (this.flight) {
      const t = Math.min(1, (performance.now() - this.flight.start) / 550), e = 1 - (1 - t) ** 3, f = this.flight;
      this.camera.position.lerpVectors(f.from, f.to, e);
      this.controls.target.lerpVectors(f.look[0], f.look[1], e);
      if (t === 1) this.flight = null;
      this.controls.update();
      this.draw();
    }
    // Walls between you and the room drop to the floor, so you always see in.
    for (const b of this.built) for (const s of b.sides) {
      const facing = (this.camera.position.x - s.a.x) * s.inward.x + (this.camera.position.z - s.a.z) * s.inward.z > 0;
      s.full.visible = facing;
      s.stub.visible = !facing;
      for (const h of s.hung) h.visible = facing;
    }
    const home = this.built[0]?.room;
    if (home) this.dimensions.forEach((d, i) => {
      const l = this.lines[i]!;
      d.show = !l.twin || (this.camera.position.x - l.a[0] - home.x) * l.inward[0] + (this.camera.position.z - l.a[1] - home.y) * l.inward[1] <= 0;
      for (const p of l.parts) p.visible = d.show;
    });
    this.renderer.render(this.scene, this.camera);
    this.onFrame();
  }

  dispose() {
    cancelAnimationFrame(this.queued);
    this.watcher.disconnect();
    this.canvas.removeEventListener("pointerdown", this.press);
    this.canvas.removeEventListener("pointerup", this.release);
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** The middle of a shape, by area, so an L-shaped room is labelled over its bulk. */
function middle(o: Pt[]): Pt {
  let a = 0, x = 0, y = 0;
  o.forEach((p, i) => { const q = o[(i + 1) % o.length]!, c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; });
  return a ? [x / (3 * a), y / (3 * a)] : o[0]!;
}
