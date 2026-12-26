"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, ChevronRight, FileText, Images, Map as MapIcon, Plus, Video, X } from "lucide-react";
import { House3D } from "@/components/house/House3D";
import type { ViewRoom } from "@/components/house/HouseView";
import { Sheet } from "@/components/ui/Sheet";
import { api, messageOf } from "@/lib/client";
import { floorName } from "@/lib/home/layout";
import { assemble, layout, type DraftRoom, type KnownWidth } from "@/lib/house/draft";
import { disagrees, installedOn, listedAs, pairSystems, unseen, type ListingFindings } from "@/lib/house/listing";
import type { HouseFindings } from "@/lib/house/reading";
import { loadDraft, saveDraft } from "@/lib/house/saved-draft";
import { feet } from "@/lib/house/space";
import { preparePhoto } from "@/lib/photo";
import { MAX_LISTING_BYTES, MAX_LISTING_PAGES, MAX_PLANS, MAX_ROOM_PHOTOS } from "@/lib/schemas/house";
import { cn } from "@/lib/utils";
import { asPhoto, stillsFrom } from "@/lib/video";

/** More than this adds waiting, not detail. */
const MAX_STILLS = 36;
type Kind = "room" | "plan";
/** Photos from a resumed draft are already uploaded, so they have no files. */
type Picked = { key: string; kind: Kind; /** A still from a video. */ film?: boolean; preview: string; photo?: File; thumb?: File };
type Edit = { name?: string; floor?: number; w?: number; d?: number; out?: boolean };
type Choices = { measured: KnownWidth | null; edits: Record<string, Edit>; moved: Record<string, string>; off: number[]; /** Listing equipment left out, and years typed in. */ skip?: number[]; years?: Record<number, string> };
type Result = HouseFindings & { listing?: ListingFindings | null };
const NOTHING: HouseFindings = { rooms: [], appliances: [], loose: [], people: 0, sized: false };

/**
 * Builds or extends the house from a walkthrough video, photos, floor plans, a listing sheet, or a mix.
 * `known` are rooms already on the plan. `only` limits the photos to one room.
 */
export function HouseBuilder({ homeId, today, known, only }: { homeId: string; today: string; known: DraftRoom[]; only?: { id: string; name: string } }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Picked[]>([]);
  const [sqft, setSqft] = useState("");
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [listing, setListing] = useState<ListingFindings | null>(null);
  // Kept between tries, so a retry never uploads or pays for the same thing twice.
  const uploaded = useRef(new Map<string, string>());

  const draftKey = `v2:${homeId}:${only?.id ?? "house"}`;
  const [choices, setChoices] = useState<Choices | undefined>();

  // After mounting, because the server can't know what this phone has saved.
  useEffect(() => {
    const draft = loadDraft<Result, Choices>(draftKey);
    if (!draft) return;
    for (const p of draft.photos) uploaded.current.set(p.id, p.id);
    setPicked(draft.photos.map((p) => ({ key: p.id, kind: p.kind, preview: `/api/photos/${p.id}?small` })));
    setSqft(draft.sqft);
    setChoices(draft.review);
    setListing(draft.result.listing ?? null);
    setResult(draft.result);
  }, [draftKey]);

  function keep(result: Result, review?: Choices) {
    saveDraft(draftKey, { at: Date.now(), sqft, result, review, photos: picked.map((p) => ({ id: uploaded.current.get(p.key)!, kind: p.kind })) });
  }

  const of = (kind: Kind) => picked.filter((p) => p.kind === kind);
  const limit = { room: MAX_ROOM_PHOTOS, plan: MAX_PLANS };
  const area = Number(sqft) >= 100 && Number(sqft) <= 30_000 ? Number(sqft) : null;

  async function add(e: React.ChangeEvent<HTMLInputElement>, kind: Kind) {
    const chosen = Array.from(e.target.files ?? []);
    e.target.value = ""; // let the same photo be picked again
    const files = chosen.slice(0, limit[kind] - of(kind).length);
    setError(files.length < chosen.length ? `That's the most for one go, so ${chosen.length - files.length} ${chosen.length - files.length === 1 ? "was" : "were"} left out. You can add more photos afterwards.` : null);
    for (const f of files) {
      try {
        const ready = await preparePhoto(f, kind === "plan");
        setPicked((p) => [...p, { key: ready.photo.name, kind, preview: URL.createObjectURL(ready.thumb), ...ready }]);
      } catch (err) { setError(messageOf(err)); }
    }
  }

  async function film(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setStep("Opening your video");
    const awake = await navigator.wakeLock?.request("screen").catch(() => null);
    try {
      const stills = await stillsFrom(file, Math.min(MAX_STILLS, MAX_ROOM_PHOTOS - of("room").filter((p) => !p.film).length), (n, all) => setStep(`Picking the sharpest stills, ${n} of ${all}`));
      const ready = await Promise.all(stills.map(asPhoto));
      setPicked((p) => [...ready.map((r) => ({ key: r.photo.name, kind: "room" as const, film: true, preview: URL.createObjectURL(r.thumb), ...r })), ...p.filter((x) => !x.film)]);
    } catch (err) { setError(messageOf(err)); }
    void awake?.release().catch(() => null);
    setStep(null);
  }

  async function addListing(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setError(null);
    setStep("Reading your listing");
    try {
      const form = new FormData(), pdf = files.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
      if (pdf && files.length > 1) throw new Error("Choose one PDF, or screenshots, not both.");
      if (files.length > MAX_LISTING_PAGES) throw new Error(`Choose up to ${MAX_LISTING_PAGES} screenshots, the ones with room sizes and features.`);
      const ready = pdf ? [pdf] : await Promise.all(files.map(async (f) => (await preparePhoto(f, true)).photo));
      if (ready.reduce((n, f) => n + f.size, 0) > MAX_LISTING_BYTES) throw new Error(pdf ? "That PDF is too big. Use screenshots of the pages with room sizes and features." : "Those are too big together. Choose fewer.");
      for (const f of ready) form.append(pdf ? "pdf" : "photo", f);
      const found = await api<ListingFindings>("/api/house/listing", "POST", form);
      setListing(found);
      if (found.square_feet) setSqft((v) => v || String(found.square_feet));
    } catch (err) { setError(messageOf(err)); }
    setStep(null);
  }

  function remove(p: Picked) {
    URL.revokeObjectURL(p.preview);
    setPicked((list) => list.filter((x) => x.key !== p.key));
  }

  function show(found: Result) {
    setChoices(undefined);
    setResult(found);
    keep(found);
    window.scrollTo(0, 0);
  }

  async function read() {
    setError(null);
    if (picked.length === 0) return show({ ...NOTHING, listing });
    // A locked phone drops the connection halfway through a reading.
    const awake = await navigator.wakeLock?.request("screen").catch(() => null);
    try {
      const waiting = picked.filter((p) => !uploaded.current.has(p.key));
      let done = 0;
      setStep(waiting.length ? `Uploading 0 of ${waiting.length}` : "Getting ready");
      const queue = [...waiting];
      await Promise.all(Array.from({ length: 3 }, async () => {
        for (let p = queue.shift(); p; p = queue.shift()) {
          const form = new FormData();
          form.set("photo", p.photo!);
          form.set("thumb", p.thumb!);
          uploaded.current.set(p.key, (await api<{ id: string }>("/api/photos", "POST", form)).id);
          setStep(`Uploading ${++done} of ${waiting.length}`);
        }
      }));
      const ids = (kind: Kind) => of(kind).map((p) => uploaded.current.get(p.key)!);

      setStep(only ? "Looking at your room" : "Working out where every room, door and piece of furniture goes");
      const found = await api<HouseFindings>("/api/house/read", "POST", {
        plan_ids: ids("plan"), photo_ids: ids("room"), film: of("room").some((p) => p.film), only: only?.name ?? null,
        rooms: known.flatMap((r) => (r.at ? [{ name: r.name, floor: r.floor, ...r.at, w: r.w, d: r.d }] : [])),
        listing: only ? [] : (listing?.rooms ?? []).map(({ name, level, w, d }) => ({ name, level, w, d })),
      });
      show({ ...found, listing });
    } catch (e) { setError(messageOf(e)); }
    void awake?.release().catch(() => null);
    setStep(null);
  }

  const previews = useMemo(() => new Map(result ? picked.map((p) => [uploaded.current.get(p.key)!, p.preview]) : []), [result, picked]);
  if (result) {
    return <Review today={today} known={known} only={only} result={result} sqft={of("plan").length ? area : null} previews={previews} saved={choices} onChange={(c) => keep(result, c)}
      onBack={() => { saveDraft(draftKey, null); setResult(null); }}
      onSaved={() => { saveDraft(draftKey, null); router.push(only ? `/areas/${only.id}` : "/"); router.refresh(); }} />;
  }

  const rooms = of("room").filter((p) => !p.film);
  const stills = of("room").filter((p) => p.film);
  const full = of("room").length >= MAX_ROOM_PHOTOS;
  const plans = of("plan");
  const fresh = known.length === 0;
  return (
    <div className="space-y-6">
      <header>
        <h1>{only ? `Add photos of ${only.name}` : fresh ? "Build your house" : "Add to your house"}</h1>
        <p className="text-muted mt-1">{only ? "The app picks up its real colors and any appliances." : fresh ? "Film a walkthrough, or use photos, floor plans and a listing sheet. Together they give the best match." : "Rooms you already have are matched. New ones are added."}</p>
      </header>

      {!only && (
        <section className="space-y-3">
          <div>
            <h2>Walkthrough video</h2>
            <p className="text-sm text-muted">Start in a hall and film every door you pass. In each room, turn slowly all the way round. Lights on, one floor at a time, two minutes at most.</p>
          </div>
          <Pick icon={<Video size={24} aria-hidden />} label={stills.length ? "Use a different video" : "Film or choose a video"} row accept="video/*" off={step !== null} onChange={film} />
          {stills.length > 0 && <p className="text-sm text-muted">{stills.length} stills from your video. The video stays on your phone. Remove any stills you&apos;d rather not use.</p>}
          <Thumbs list={stills} label="Still" small locked={step !== null} onRemove={remove} />
        </section>
      )}

      <section className="space-y-3">
        <div>
          <h2>{only ? "Photos" : "Photos of your rooms"}</h2>
          <p className="text-sm text-muted">Stand in a corner with the lights on. Two or three per room is plenty.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Pick icon={<Camera size={24} aria-hidden />} label="Take photo" camera off={step !== null || full} onChange={(e) => add(e, "room")} />
          <Pick icon={<Images size={24} aria-hidden />} label="Choose photos" off={step !== null || full} onChange={(e) => add(e, "room")} />
        </div>
        <Thumbs list={rooms} label="Room photo" locked={step !== null} onRemove={remove} />
        {full && <p className="text-sm text-muted">That&apos;s the most for one go. You can add more later.</p>}
      </section>

      {fresh && !only && (
        <section className="space-y-3">
          <div>
            <h2>Floor plan</h2>
            <p className="text-sm text-muted">A listing plan, builder&apos;s drawing or hand sketch. For a PDF, use a screenshot.</p>
          </div>
          <Pick icon={<MapIcon size={22} aria-hidden />} label="Add floor plan" row off={step !== null || plans.length >= MAX_PLANS} onChange={(e) => add(e, "plan")} />
          <Thumbs list={plans} label="Floor plan" locked={step !== null} onRemove={remove} />
          {plans.length > 0 && (
            <div>
              <label className="label" htmlFor="sqft">Square feet of the home (optional)</label>
              <input id="sqft" className="input" type="number" inputMode="numeric" min={100} max={30000} placeholder="Helps if the plan has no measurements" value={sqft} onChange={(e) => setSqft(e.target.value)} />
            </div>
          )}
        </section>
      )}

      {!only && (
        <section className="space-y-3">
          <div>
            <h2>Listing sheet</h2>
            <p className="text-sm text-muted">The page an agent or website gives for a home. It adds room sizes, equipment and how old things are. Use a PDF or up to {MAX_LISTING_PAGES} screenshots.</p>
          </div>
          {listing ? (
            <div className="card flex items-start gap-3">
              <FileText size={22} className="mt-0.5 shrink-0 text-accent" aria-hidden />
              <p className="min-w-0 flex-1"><span className="block font-medium">Listing read</span>
                <span className="block text-sm text-muted">{plural(listing.rooms.length, "room")}, {plural(listing.systems.length, "system or appliance", "systems and appliances")}{listing.systems.some((s) => s.year) && `, ${listing.systems.filter((s) => s.year).length} with a year`}. The file wasn&apos;t kept.</span></p>
              {step === null && <button type="button" className="grid size-10 place-items-center text-muted" onClick={() => setListing(null)} aria-label="Remove listing"><X size={18} /></button>}
            </div>
          ) : <Pick icon={<FileText size={22} aria-hidden />} label="Add listing sheet" row accept="application/pdf,image/*" off={step !== null} onChange={addListing} />}
        </section>
      )}

      {error && <p role="alert" className="text-danger">{error}</p>}
      <div className="space-y-2">
        <button type="button" className="btn-primary w-full min-h-12" disabled={(picked.length === 0 && !listing) || step !== null} onClick={read}>
          {step ? <span role="status" className="animate-pulse">{step}…</span> : picked.length === 0 ? (listing ? (fresh ? "Build from my listing" : "See what it adds") : "Add something above to start") : only || !fresh ? "Read my pictures" : "Build my house"}
        </button>
        <p className="text-sm text-muted text-center">{step ? "This can take a few minutes. Keep the app open." : "Only your household can see these. They are sent to Claude, an AI by Anthropic, to be read. Pictures with people in them are left out of your house and deleted, and listing sheets are never kept. You check everything before it's saved."}</p>
      </div>
      {fresh && !only && <Link href="/house?by=questions" className="row card justify-between font-medium">No photos handy? Answer a few questions <ChevronRight size={18} className="text-muted" aria-hidden /></Link>}
    </div>
  );
}

function Pick({ icon, label, camera, row, accept = "image/*", off, onChange }: { icon: React.ReactNode; label: string; camera?: boolean; row?: boolean; accept?: string; off: boolean; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <label className={cn("btn-secondary cursor-pointer focus-within:ring-2 focus-within:ring-accent", row ? "w-full min-h-14" : "min-h-24 flex-col", off && "pointer-events-none opacity-50")}>
      {icon} {label}
      <input type="file" accept={accept} capture={camera ? "environment" : undefined} multiple={!camera && accept.includes("image")} className="sr-only" onChange={onChange} disabled={off} />
    </label>
  );
}

function Thumbs({ list, label, small, locked, onRemove }: { list: Picked[]; label: string; small?: boolean; locked: boolean; onRemove: (p: Picked) => void }) {
  if (list.length === 0) return null;
  return (
    <ul className={cn("grid gap-2", small ? "grid-cols-6" : "grid-cols-4")}>
      {list.map((p, i) => (
        <li key={p.key} className="relative">
          <Thumb src={p.preview} alt={`${label} ${i + 1}`} className="aspect-square w-full" />
          {!locked && <button type="button" onClick={() => onRemove(p)} className="absolute -right-1 -top-1 grid size-9 place-items-center" aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}><span className="grid size-6 place-items-center rounded-full bg-black/70 text-white"><X size={14} /></span></button>}
        </li>
      ))}
    </ul>
  );
}

function Thumb({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a local preview, nothing to optimise
  return src ? <img src={src} alt={alt} className={cn("rounded-xl object-cover", className)} /> : <span className={cn("rounded-xl bg-border", className)} />;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ------------------------------------------------------------------- review

function Review({ today, known, only, result, sqft, previews, saved, onChange, onBack, onSaved }: {
  today: string; known: DraftRoom[]; only?: { id: string; name: string }; result: Result; sqft: number | null; previews: Map<string, string>; saved?: Choices; onChange: (c: Choices) => void; onBack: () => void; onSaved: () => void;
}) {
  const [measured, setMeasured] = useState<KnownWidth | null>(saved?.measured ?? null);
  const [edits, setEdits] = useState<Record<string, Edit>>(saved?.edits ?? {});
  const [moved, setMoved] = useState<Record<string, string>>(saved?.moved ?? {}); // photo id to room key
  const [off, setOff] = useState<Set<number>>(new Set(saved?.off)); // appliances to leave out
  const [skip, setSkip] = useState<Set<number>>(new Set(saved?.skip)); // listing equipment to leave out
  const [years, setYears] = useState<Record<number, string>>(saved?.years ?? {});
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const report = useRef(onChange);
  useEffect(() => { report.current = onChange; });
  useEffect(() => { report.current({ measured, edits, moved, off: [...off], skip: [...skip], years }); }, [measured, edits, moved, off, skip, years]);

  // Without pictures a listing is all there is, so its rooms go in. With them, a floor nobody filmed stays out until asked for.
  const eager = known.length === 0 && result.rooms.length === 0;
  const isOut = (key: string) => edits[key]?.out ?? (key.startsWith("listing-") && !eager);

  const { rooms, all, scale } = useMemo(() => {
    const { rooms: found, scale } = assemble(known, result, { sqft, measured, listing: result.listing });
    const all = [...found, ...unseen(result.listing, found)].map((r): DraftRoom => {
      const e = edits[r.key] ?? {};
      const resized = e.w !== undefined || e.d !== undefined;
      return {
        ...r, name: e.name ?? r.name, w: e.w ?? r.w, d: e.d ?? r.d, floor: e.floor ?? r.floor,
        at: e.floor !== undefined && e.floor !== r.floor ? null : r.at, estimated: resized ? false : r.estimated,
        photo_ids: [...r.photo_ids.filter((p) => (moved[p] ?? r.key) === r.key), ...Object.keys(moved).filter((p) => moved[p] === r.key && !r.photo_ids.includes(p))],
      };
    });
    return { all, rooms: layout(all.filter((r) => !isOut(r.key))), scale };
    // `isOut` only reads what is listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [known, result, sqft, measured, edits, moved, eager]);

  const edit = (key: string, patch: Edit) => setEdits((e) => ({ ...e, [key]: { ...e[key], ...patch } }));
  const top = Math.max(0, ...rooms.map((r) => r.floor));
  const hasAttic = rooms.some((r) => r.floor === top && r.name === "Attic");
  const shown = rooms.filter((r) => !r.area_id || r.photo_ids.length > 0);
  // Rooms already saved can shift over to make space for one found beside them.
  const shifted = rooms.filter((r) => !shown.includes(r) && known.some((k) => k.key === r.key && (k.at?.x !== r.x || k.at?.y !== r.y)));
  const dropped = all.filter((r) => isOut(r.key) && !r.key.startsWith("listing-"));
  const offered = all.filter((r) => isOut(r.key) && r.key.startsWith("listing-"));
  const inRooms = new Set(rooms.flatMap((r) => r.photo_ids));
  const loose = [...result.loose, ...result.rooms.flatMap((r) => r.photo_ids)].filter((p) => !inRooms.has(p));
  const appliances = result.appliances.map((a, i) => ({ ...a, i }));
  const inRoom = (r: DraftRoom) => appliances.filter((a) => r.photo_ids.includes(a.photo_id));
  const keep = shown.flatMap(inRoom).filter((a) => !off.has(a.i)).length;
  const current = rooms.find((r) => r.key === open);

  // What the listing says is in the house, minus what the pictures already found.
  const systems = result.listing?.systems ?? [];
  const pairs = pairSystems(systems, appliances.map((a) => { const r = rooms.find((x) => x.photo_ids.includes(a.photo_id)); return { kind: a.kind, room: r ? r.listing ?? r.name : null }; }));
  const datedBy = (i: number) => { const s = pairs.dated.get(i); return s === undefined ? null : systems[s]!; };
  const yearOf = (i: number) => { const typed = years[i]; if (typed === undefined) return systems[i]!.year; const n = Number(typed); return Number.isInteger(n) && n >= 1850 && n <= Number(today.slice(0, 4)) ? n : null; };
  const noteOf = (guessed: boolean) => (guessed ? "From the listing sheet. Year guessed from a renovation." : "From the listing sheet.");
  const adding = pairs.extra.filter((i) => !skip.has(i));

  const view: ViewRoom[] = useMemo(() => rooms.map((r) => ({
    id: r.key, name: r.name, floor: r.floor, x: r.x, y: r.y, w: r.w, d: r.d, status: "ok", note: null, layout: r.layout, estimated: r.estimated,
    objects: inRoom(r).filter((a) => !off.has(a.i)).map((a) => ({ id: String(a.i), kind: a.kind, name: a.name, tall: ["refrigerator", "water_heater", "furnace", "heat_pump"].includes(a.kind), status: "ok" as const })),
    look: r.floor_color || r.wall_color || r.photo_ids.length || r.layout ? { floor: r.floor_color, wall: r.wall_color, material: r.floor_material, photo: previews.get(r.photo_ids[0] ?? "") ?? null } : undefined,
    // `inRoom` only reads `result`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [rooms, off, previews, result]);

  const differs = (r: DraftRoom) => { const l = r.listing ? listedAs(result.listing, { listing: r.listing, name: r.name, level: r.floor }) : undefined; return disagrees(r, l) ? l : undefined; };

  async function save() {
    setBusy(true);
    setError(null);
    const sent = [...shown, ...shifted];
    try {
      await api("/api/house/build", "POST", {
        year_built: result.listing?.year_built ?? null, square_feet: result.listing?.square_feet ?? null,
        systems: adding.map((i) => {
          const s = systems[i]!, home = s.room ? rooms.find((r) => (r.listing ?? r.name) === s.room) : undefined, at = home ? sent.indexOf(home) : -1;
          return { kind: s.kind, name: s.name, brand: s.brand, room: at < 0 ? null : at, area_id: home?.area_id ?? null, installed_on: installedOn(yearOf(i), today), notes: noteOf(s.guessed && years[i] === undefined) };
        }),
        rooms: sent.map((r) => ({
          area_id: r.area_id, name: r.name, icon: r.icon, kind: r.kind, geometry: { floor: r.floor, x: r.x, y: r.y, w: r.w, d: r.d }, size_estimated: r.estimated,
          floor_color: r.floor_color, wall_color: r.wall_color, floor_material: r.floor_material, layout: r.layout, photo_ids: r.photo_ids,
          appliances: inRoom(r).filter((a) => !off.has(a.i)).map(({ i, kind, name, brand, photo_id, x, y }) => {
            const s = datedBy(i);
            return { kind, name, brand: brand ?? s?.brand ?? null, photo_id, x, y, installed_on: installedOn(s?.year ?? null, today), notes: s?.year ? noteOf(s.guessed) : null };
          }),
        })),
      });
      onSaved();
    } catch (e) { setError(messageOf(e)); setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1>{only ? "Check what was found" : known.length ? "Check the changes" : "Here's your house"}</h1>
        <p className="text-muted mt-1">{rooms.length > 0 && "Drag to look around. Tap a room to see inside and check its size. "}Nothing is saved yet.</p>
      </header>
      {rooms.length > 0 && <House3D rooms={view} hasAttic={hasAttic} onOpen={setOpen} />}

      {eager && rooms.length > 0 && <p className="card text-sm">A listing gives room sizes, not how rooms connect, so where they sit here is a guess. Film a walkthrough for the real layout, or drag them into place once it&apos;s saved.</p>}

      {(scale === "guess" || scale === "sqft" || scale === "listing") && !measured && !known.length && result.rooms.length > 0 && (
        <Measure rooms={result.rooms.map((r, i) => ({ i, name: r.name }))} from={scale} onSet={setMeasured} />
      )}
      {measured && <p className="card text-sm">Sized from your measurement of {result.rooms[measured.room]!.name}. <button type="button" className="font-medium text-accent underline" onClick={() => setMeasured(null)}>Undo</button></p>}

      {(shown.length > 0 || dropped.length > 0) && <section className="space-y-2">
        <h2>{shown.length} {shown.length === 1 ? "room" : "rooms"}{keep > 0 && `, ${keep} ${keep === 1 ? "appliance" : "appliances"}`}</h2>
        <ul className="rows">
          {shown.map((r) => {
            const kit = inRoom(r).filter((a) => !off.has(a.i));
            return (
              <li key={r.key}>
                <button type="button" className="row w-full text-left" onClick={() => setOpen(r.key)}>
                  {r.photo_ids.length > 0 && <Thumb src={previews.get(r.photo_ids[0]!)} alt="" className="size-12 shrink-0" />}
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{r.name}</span>
                    <span className="block text-sm text-muted">{[floorName(r.floor, top, hasAttic), `${r.estimated ? "about " : ""}${feet(r.w)} × ${feet(r.d)}`, kit.map((a) => { const y = datedBy(a.i)?.year; return y ? `${a.name} (${y})` : a.name; }).join(", ")].filter(Boolean).join(" · ")}</span>
                    {differs(r) && <span className="block text-sm text-warning">The listing says {feet(differs(r)!.w!)} × {feet(differs(r)!.d!)}</span>}
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
        {dropped.map((r) => <p key={r.key} className="text-sm text-muted">{r.name} left out. <button type="button" className="font-medium text-accent underline" onClick={() => edit(r.key, { out: false })}>Put it back</button></p>)}
        {result.people > 0 && <p className="text-sm text-muted">{result.people} {result.people === 1 ? "picture shows" : "pictures show"} a person, so {result.people === 1 ? "it was" : "they were"} left out and will be deleted.</p>}
        {shown.some((r) => r.estimated) && <p className="text-sm text-muted">Sizes marked &ldquo;about&rdquo; are estimates. {eager ? "D" : "Measure one room above to correct them all, and d"}rag rooms on the floor plan once it&apos;s saved.</p>}
      </section>}

      {offered.length > 0 && (
        <section className="space-y-2">
          <h2>On your listing, not in your {result.rooms.length > 0 ? "pictures" : "house"}</h2>
          <p className="text-sm text-muted">The listing gives their sizes, not how they connect. Film that floor for the real layout, or add them now and drag them into place later.</p>
          <ul className="rows">
            {offered.map((r) => (
              <li key={r.key} className="row justify-between">
                <span className="min-w-0"><span className="block font-medium">{r.name}</span>
                  <span className="block text-sm text-muted">{floorName(r.floor, Math.max(top, r.floor), hasAttic)}{listedAs(result.listing, { listing: r.listing, name: r.name, level: r.floor })?.w ? ` · ${feet(r.w)} × ${feet(r.d)}` : " · no size given"}</span></span>
                <button type="button" className="chip shrink-0" onClick={() => edit(r.key, { out: false })} aria-label={`Add ${r.name}`}><Plus size={16} aria-hidden /> Add</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pairs.extra.length > 0 && (
        <section className="space-y-2">
          <h2>{plural(adding.length, "thing", "things")} to look after, from your listing</h2>
          <p className="text-sm text-muted">Each comes with its upkeep. A year starts its replacement forecast, so fill in any you know.{known.length > 0 && " Ones already in your home aren't added again."}</p>
          <ul className="rows">
            {pairs.extra.map((i) => {
              const s = systems[i]!;
              return (
                <li key={i} className="row">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input type="checkbox" className="size-6 shrink-0 accent-accent" checked={!skip.has(i)} onChange={() => setSkip((v) => { const n = new Set(v); if (!n.delete(i)) n.add(i); return n; })} />
                    <span className="min-w-0"><span className="block">{s.name}{s.brand && <span className="text-muted"> · {s.brand}</span>}</span>
                      {(s.room || (s.guessed && years[i] === undefined)) && <span className="block text-sm text-muted">{[s.room, s.guessed && years[i] === undefined && "year guessed from a renovation"].filter(Boolean).join(" · ")}</span>}</span>
                  </label>
                  <input className="input w-20 shrink-0 text-center" type="number" inputMode="numeric" min={1850} max={Number(today.slice(0, 4))} placeholder="Year" aria-label={`Year of ${s.name}`} disabled={skip.has(i)}
                    value={years[i] ?? s.year ?? ""} onChange={(e) => setYears((v) => ({ ...v, [i]: e.target.value }))} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {loose.length > 0 && (
        <section className="space-y-2">
          <h2>Not matched to a room</h2>
          <ul className="rows">
            {loose.map((p, i) => (
              <li key={p} className="row">
                <Thumb src={previews.get(p)} alt={`Unmatched photo ${i + 1}`} className="size-14 shrink-0" />
                <RoomSelect label={`Room for photo ${i + 1}`} rooms={rooms} value="" empty="Leave out" onChange={(key) => setMoved((m) => ({ ...m, [p]: key }))} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && <p role="alert" className="text-danger">{error}</p>}
      <div className="flex gap-3">
        <button type="button" className="btn-secondary" onClick={onBack} disabled={busy}>Back</button>
        <button type="button" className="btn-primary flex-1" onClick={save} disabled={busy || shown.length + adding.length === 0}>{busy ? "Saving…" : only || known.length ? "Save" : "Save my house"}</button>
      </div>

      {current && (
        <Sheet title={current.name} onClose={() => setOpen(null)}>
          {!current.area_id && (
            <div className="grid grid-cols-2 gap-3" key={current.key}>
              <div className="col-span-2"><label className="label" htmlFor="r-name">Name</label>
                <input id="r-name" className="input" maxLength={40} defaultValue={current.name} onChange={(e) => { if (e.target.value.trim()) edit(current.key, { name: e.target.value.trim() }); }} /></div>
              {(["w", "d"] as const).map((k) => (
                <div key={k}><label className="label" htmlFor={`r-${k}`}>{k === "w" ? "Width (ft)" : "Depth (ft)"}</label>
                  <input id={`r-${k}`} className="input" type="number" inputMode="decimal" step={0.5} min={2} max={200} defaultValue={current[k]} onChange={(e) => { const v = Math.round(Number(e.target.value) * 2) / 2; if (v >= 2 && v <= 200) edit(current.key, { [k]: v }); }} /></div>
              ))}
              <div className="col-span-2"><label className="label" htmlFor="r-floor">Floor</label>
                <select id="r-floor" className="input" value={current.floor} onChange={(e) => edit(current.key, { floor: Number(e.target.value) })}>
                  {[3, 2, 1, 0, -1].map((f) => <option key={f} value={f}>{floorName(f, top, hasAttic)}</option>)}
                </select></div>
            </div>
          )}
          {inRoom(current).length > 0 && (
            <fieldset><legend className="label">Appliances found</legend>
              <div className="rows">
                {inRoom(current).map((a) => (
                  <label key={a.i} className="row cursor-pointer justify-between">
                    <span>{a.name}{a.brand && <span className="text-muted"> · {a.brand}</span>}</span>
                    <input type="checkbox" className="size-6 accent-accent" checked={!off.has(a.i)} onChange={() => setOff((s) => { const n = new Set(s); if (!n.delete(a.i)) n.add(a.i); return n; })} />
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {current.photo_ids.length > 0 && !only && (
            <div><p className="label">Photos</p>
              <ul className="space-y-2">
                {current.photo_ids.map((p, i) => (
                  <li key={p} className="flex items-center gap-3">
                    <Thumb src={previews.get(p)} alt={`${current.name} photo ${i + 1}`} className="h-16 w-24 shrink-0" />
                    <RoomSelect label={`Room for photo ${i + 1}`} rooms={rooms} value={current.key} onChange={(key) => setMoved((m) => ({ ...m, [p]: key }))} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex gap-3">
            {!current.area_id && <button type="button" className="btn-danger" onClick={() => { edit(current.key, { out: true }); setOpen(null); }}>Leave out</button>}
            <button type="button" className="btn-primary flex-1" onClick={() => setOpen(null)}>Done</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function RoomSelect({ label, rooms, value, empty, onChange }: { label: string; rooms: DraftRoom[]; value: string; empty?: string; onChange: (key: string) => void }) {
  return (
    <select className="input" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {empty && <option value="">{empty}</option>}
      {rooms.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
    </select>
  );
}

/** One real measurement fixes the size of every room on the plan. */
function Measure({ rooms, from, onSet }: { rooms: { i: number; name: string }[]; from: string; onSet: (k: KnownWidth) => void }) {
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); onSet({ room: Number(f.get("room")), feet: Number(f.get("feet")) }); }}>
      <p><span className="font-semibold">Measure one room to size them all.</span> <span className="text-muted">{from === "listing" ? "Sizes come from your listing, which rounds them." : from === "sqft" ? "Sizes come from your square footage." : "Sizes are judged from the pictures for now."}</span></p>
      <div className="flex gap-2">
        <select name="room" aria-label="Room you measured" className="input">{rooms.map((r) => <option key={r.i} value={r.i}>{r.name}</option>)}</select>
        <input name="feet" aria-label="Width in feet, left to right on the floor plan" className="input w-28 shrink-0" type="number" inputMode="decimal" step="any" min={3} max={150} required placeholder="Feet wide" />
        <button className="btn-secondary shrink-0">Set</button>
      </div>
    </form>
  );
}
