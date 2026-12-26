"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, Maximize2, Minimize2, RotateCw, Trash2, X, ZoomIn, ZoomOut } from "lucide-react";
import { HouseView, type ViewRoom } from "@/components/house/HouseView";
import type { Dimension, HouseScene, Tap } from "@/components/house/scene/house-scene";
import { floorName } from "@/lib/home/layout";
import { feet } from "@/lib/house/space";
import { cn } from "@/lib/utils";

export type ThingChange = { dx: number; dy: number } | "turn" | "remove";
type Props = {
  rooms: ViewRoom[];
  hasAttic: boolean;
  /** What opening a room does. Without it, rooms link to their page. */
  onOpen?: (id: string) => void;
  legend?: boolean;
  /** Show just this room, close up. */
  only?: string;
  /** Lets people move, turn and remove what is in the room. */
  onThing?: (index: number, change: ThingChange) => void;
};

const STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const; // away, right, towards, left

/** The house in 3D: drag to turn, tap a room to walk up to it, tap a thing for its size. */
export function House3D({ rooms, hasAttic, onOpen, legend, only, onThing }: Props) {
  const floors = useMemo(() => [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b), [rooms]);
  const [chosen, setFloor] = useState<number | "all">("all");
  const floor = floors.length === 1 ? floors[0]! : chosen !== "all" && !floors.includes(chosen) ? "all" : chosen;
  const [near, setNear] = useState<string | null>(null);
  const focus = only ?? (rooms.some((r) => r.id === near) ? near : null);
  const [picked, setPicked] = useState<number | null>(null);
  const [mode, setMode] = useState<"look" | "work">("look");
  const [big, setBig] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "flat">("loading");

  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HouseScene | null>(null);
  const labels = useRef(new Map<string, HTMLElement>());
  const [marks, setMarks] = useState<Dimension[]>([]);
  const tap = useRef<(t: Tap | null) => void>(() => {});
  useEffect(() => {
    tap.current = (t) => {
      if (!t) return setPicked(null);
      if (focus) return setPicked(t.thing === picked ? null : t.thing);
      setNear(t.room);
      setPicked(null);
    };
  });

  useEffect(() => {
    let gone = false;
    const follow = () => {
      const s = scene.current;
      if (!s) return;
      const place = (key: string, at: [number, number, number], show = true) => {
        const el = labels.current.get(key), p = show ? s.project(at) : null;
        if (!el) return;
        el.style.visibility = p ? "visible" : "hidden";
        if (p) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`;
      };
      for (const a of s.anchors) {
        place(a.id, a.at);
        // A name that doesn't fit its room shrinks to a dot you can still tap.
        labels.current.get(a.id)?.toggleAttribute("data-tight", s.spread(a.room) < Math.min(...[a.room.name.length * 7.2, Math.max(...a.room.name.split(" ").map((w) => w.length)) * 8.4]) + 4);
      }
      for (const d of s.dimensions) place(d.key, d.at, d.show);
    };
    import("@/components/house/scene/house-scene").then(({ HouseScene }) => {
      if (gone || !canvas.current) return;
      scene.current = new HouseScene(canvas.current, follow, (t) => tap.current(t));
      setState("ready");
      const code = performance.getEntriesByType("resource").map((r) => new URL(r.name).pathname).filter((p) => p.startsWith("/_next/static/chunks/"));
      void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ keep: code }));
    }).catch((e) => { console.warn("3D is not available here", e); if (!gone) setState("flat"); });
    return () => { gone = true; scene.current?.dispose(); scene.current = null; };
  }, []);

  const dark = typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  useEffect(() => {
    if (state !== "ready" || !scene.current) return;
    scene.current.show(rooms, { floor, focus, mode, picked, dark });
    setMarks(scene.current.dimensions);
  }, [state, rooms, floor, focus, mode, picked, dark]);
  useEffect(() => { scene.current?.draw(); }, [marks]);
  useEffect(() => { scene.current?.scrollable(!big); }, [big, state]);
  useEffect(() => {
    if (!big) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setBig(false); };
    document.body.style.overflow = "hidden";
    addEventListener("keydown", key);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", key); };
  }, [big]);

  if (state === "flat") return <HouseView rooms={only ? rooms.filter((r) => r.id === only) : rooms} hasAttic={hasAttic} onOpen={onOpen} legend={legend} />;

  const room = rooms.find((r) => r.id === focus);
  const thing = room && picked !== null ? room.layout?.things[picked] : undefined;
  const across = thing && (thing.faces === "left" || thing.faces === "right");
  const top = floors.at(-1) ?? 0;
  const label = (key: string) => (el: HTMLElement | null) => { if (el) labels.current.set(key, el); else labels.current.delete(key); };
  const nudge = (dir: number) => {
    const [dx, dy] = STEPS[(dir + (scene.current?.heading() ?? 0)) % 4]!;
    onThing!(picked!, { dx: dx * 0.5, dy: dy * 0.5 });
  };
  const tool = "grid size-10 place-items-center rounded-full border border-border bg-card/90 text-fg shadow-sm";

  return (
    <div className={cn(big && "fixed inset-0 z-50 flex flex-col bg-bg px-3 pt-[max(.75rem,env(safe-area-inset-top))] pb-[max(.75rem,env(safe-area-inset-bottom))]")}>
      <div className={cn("relative overflow-hidden", big ? "min-h-0 flex-1" : only ? "h-[46dvh] min-h-72" : "h-[46dvh] min-h-80")} role="group" aria-label={only ? "This room in 3D" : "Your house in 3D. Choose a room to look inside."}>
        <canvas ref={canvas} className="absolute inset-0 size-full cursor-grab outline-none active:cursor-grabbing" aria-hidden />
        {state === "loading" && <div className="absolute inset-0 grid animate-pulse place-items-center text-muted" role="status">Building your 3D model…</div>}
        {state === "ready" && !focus && rooms.filter((r) => floor === "all" || r.floor === floor).map((r) => (
          <button key={r.id} ref={label(r.id)} data-room={r.id} type="button" onClick={() => { setNear(r.id); setPicked(null); }} aria-label={`${r.name}${r.note ? `, ${r.note}` : ""}`}
            className="group/label absolute left-0 top-0 rounded-lg bg-black/60 px-1.5 py-0.5 text-center text-xs font-semibold leading-tight text-white data-[tight]:size-3.5 data-[tight]:rounded-full data-[tight]:p-0">
            <span className="group-data-[tight]/label:hidden">{r.name}{r.status !== "ok" && <i className={cn("ml-1 inline-block size-2 rounded-full", r.status === "late" ? "bg-danger" : "bg-warning")} />}</span>
          </button>
        ))}
        {state === "ready" && focus && marks.map((d) => (
          <span key={d.key} ref={label(d.key)} className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded bg-card px-1 text-xs font-semibold tabular-nums text-accent">{feet(d.feet)}</span>
        ))}
        <div className="absolute right-0 top-0 flex flex-col gap-2">
          <button type="button" className={tool} onClick={() => setBig(!big)} aria-label={big ? "Close full screen" : "Full screen"}>{big ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button>
          <button type="button" className={tool} onClick={() => scene.current?.turn()} aria-label={only ? "Turn the room" : "Turn the house"}><RotateCw size={18} /></button>
          {big && <><button type="button" className={tool} onClick={() => scene.current?.zoom(0.8)} aria-label="Closer"><ZoomIn size={18} /></button>
            <button type="button" className={tool} onClick={() => scene.current?.zoom(1.25)} aria-label="Further away"><ZoomOut size={18} /></button></>}
        </div>
        {focus && !only && <button type="button" className="chip absolute left-0 top-0 bg-card" onClick={() => { setNear(null); setPicked(null); }}><ArrowLeft size={16} aria-hidden /> Whole house</button>}
      </div>

      {thing ? (
        <div className="card mt-3 space-y-3 !p-3" aria-live="polite">
          <div className="flex items-start gap-3">
            <p className="min-w-0 flex-1"><span className="block font-semibold">{thing.name}</span>
              <span className="block text-sm text-muted">About {feet(across ? thing.d : thing.w)} wide, {feet(across ? thing.w : thing.d)} deep{thing.h > 0.2 && `, ${feet(thing.h)} high`}</span></p>
            <button type="button" className="grid size-10 place-items-center text-muted" onClick={() => setPicked(null)} aria-label="Done with this"><X size={18} /></button>
          </div>
          {onThing && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Move ${thing.name}`}>
              {([[3, "left", ArrowLeft], [0, "back", ArrowUp], [2, "forward", ArrowDown], [1, "right", ArrowRight]] as const).map(([dir, text, Icon]) => <button key={text} type="button" className="chip !px-2.5" onClick={() => nudge(dir)} aria-label={`Move ${text}`}><Icon size={18} /></button>)}
              <button type="button" className="chip !px-3" onClick={() => onThing(picked!, "turn")}><RotateCw size={16} aria-hidden /> Turn</button>
              <button type="button" className="chip !px-3 text-danger" onClick={() => { onThing(picked!, "remove"); setPicked(null); }}><Trash2 size={16} aria-hidden /> Remove</button>
            </div>
          )}
        </div>
      ) : room && !only ? (
        <div className="card mt-3 flex items-center gap-3 !p-3">
          <p className="min-w-0 flex-1"><span className="block font-semibold">{room.name}</span>
            <span className="block text-sm text-muted">{room.estimated && "About "}{feet(room.w)} × {feet(room.d)}{room.note && `, ${room.note}`}</span></p>
          {onOpen ? <button type="button" className="btn-primary" onClick={() => { setBig(false); onOpen(room.id); }}>Fix details</button> : <Link href={`/areas/${room.id}`} className="btn-primary">Open room <ChevronRight size={16} aria-hidden /></Link>}
        </div>
      ) : !only && (
        <div className="mt-3 space-y-3">
          {floors.length > 1 && (
            <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Floor">
              {(["all", ...[...floors].reverse()] as const).map((f) => <button type="button" key={f} className={cn("chip", floor === f && "chip-on")} aria-pressed={floor === f} onClick={() => setFloor(f)}>{f === "all" ? "All" : floorName(f, top, hasAttic)}</button>)}
            </div>
          )}
          {!onOpen && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
              <div className="inline-flex rounded-full border border-border bg-card p-1" role="group" aria-label="Colors">
                {([["look", "Real look"], ["work", "What needs work"]] as const).map(([v, text]) => <button key={v} type="button" aria-pressed={mode === v} onClick={() => setMode(v)} className={cn("min-h-9 rounded-full px-3 font-medium", mode === v ? "bg-accent text-on-accent" : "text-fg")}>{text}</button>)}
              </div>
              {legend && mode === "work" && <span className="flex gap-3 text-sm">{([["Due soon", "#f0c674"], ["Overdue", "#e58b7b"]] as const).map(([text, color]) => <span key={text} className="flex items-center gap-1.5"><i className="size-3 rounded-sm border border-border" style={{ background: color }} />{text}</span>)}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
