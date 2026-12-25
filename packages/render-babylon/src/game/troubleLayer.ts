// Troubles on the map (docs/style-guide.md, "Fire" and "Signs of want"): buildings that burn, ruins that
// smoke, a fire that was put out, homes without bread, water or people. The layer is a
// mirror of the view and of the events a step returned; it decides nothing.
//
// - `note` keeps what only an event says (`troubleMemory.ts`), before the mirrors change.
// - `refresh` finds out what is in trouble: after events of buildings and once a day. It may allocate.
// - `update` draws a frame from the tick and the share of it that has passed: `fireLook.ts` says
//   what a fire looks like then, `firePieces.ts` and `stain.ts` write it into kept buffers.
//   While no tick passes and the zoom stays, it does nothing.
//
// Draw calls: one for all flames, one for all smoke, one for the light and soot on the ground,
// one per building model that is stained, one per kind of thing in the yards.

import type { ContentDb, TroubleLookDef } from "@rc/content";
import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";

import { buildSoup } from "../spike/primitives.js";
import type { BuildingLayer } from "./buildingLayer.js";
import { headingOf } from "./facing.js";
import {
  drawFall, drawFire, drawHearth, drawLastSmoke, drawLeap, drawRubble, drawSteam, fireAmounts, fireShare, fireStage, noFire, sizeAt,
  type FireAmounts, type FirePlace, type FireStage, type FrameLook,
} from "./fireLook.js";
import { FirePieces } from "./firePieces.js";
import { footprintTop, tileTop, type GroundField } from "./groundMath.js";
import { homeLook, type HomeLook } from "./homeLook.js";
import { InstanceSet, createSourceMesh } from "./instanceSet.js";
import type { GameKit } from "./kit.js";
import { mixColor, slotColor, slotHex, type GameLook } from "./look.js";
import { modelSpots, type ModelSpots, type Spot } from "./modelSpots.js";
import { HOME_MODELS } from "./modelTable.js";
import { Stains, type Stained } from "./stain.js";
import { TroubleMemory, type TroubleEvent } from "./troubleMemory.js";

type HomeThing = keyof typeof HOME_MODELS;
const HOME_THINGS = Object.keys(HOME_MODELS) as HomeThing[];

/** Places in a house lot's frame (the recipe's: x right, y up, z to the front). The gate is left of the middle. */
const GATE: readonly [number, number, number] = [-0.45, 0.04, 0.84];
/** Beside the gate, along the fence: where a sick person lies in the air. */
const BED: readonly [number, number, number] = [0.42, 0.04, 0.8];
const HEARTH_BY_TIER: readonly (readonly [number, number, number])[] = [
  // The reed shelter has its fire pit here; the other houses keep the place clear.
  [0.36, 0.04, 0.2],
  [0.36, 0.04, 0.26],
];
const OPENINGS_MOST = 4;
/** Tiles around a fire that are asked for things that catch its light. */
const LIGHT_TILES = 3;

type TroubleKind = "fire" | "ruin" | "fallen" | "out";

interface Trouble {
  readonly id: number;
  readonly kind: TroubleKind;
  readonly place: FirePlace;
  /** Footprint in tiles, and the middle of the fire in the world. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly midX: number;
  readonly midZ: number;
  readonly height: number;
  readonly burnDays: number;
  /** The tick it began, burnt down or was put out; null when that was not seen. */
  readonly tick: number | null;
  readonly sootThen: number;
  readonly amounts: FireAmounts;
}

/** Something near a fire: a building that catches its light, or a tile of open ground. */
interface Neighbour {
  /** Building id, or -1 for a tile. */
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** The nearest fire. */
  readonly fire: Trouble;
}

export interface TroubleOptions {
  readonly look: TroubleLookDef;
  /** The light form, for phones; with many fires at once everybody gets it. */
  light: boolean;
  /** Reduced motion: nothing moves, the picture changes once a day. */
  still: boolean;
}

export class TroubleLayer {
  readonly memory: TroubleMemory;
  private readonly pieces: FirePieces;
  private readonly stains: Stains;
  private readonly things = {} as Record<HomeThing, InstanceSet>;
  private readonly spots = new Map<string, ModelSpots>();
  private readonly frame: FrameLook;
  private readonly look: TroubleLookDef;
  private readonly ticksPerDay: number;
  private troubles: Trouble[] = [];
  private neighbours: Neighbour[] = [];
  private leaps: { readonly from: Spot; readonly to: Spot; readonly seed: number; readonly tick: number }[] = [];
  /** Per slot: which building the facts belong to, and whether it has food and water. */
  private homeId = new Int32Array(0);
  private homeFacts = new Uint8Array(0);
  /** Fed homes, as x, y, z of their hearths and the house's seed. */
  private hearths: number[] = [];
  private dusty: { readonly id: number; readonly dust: number; readonly seed: number }[] = [];
  private homes: { readonly slot: number; readonly tier: number; readonly look: HomeLook }[] = [];
  private sunk: number[] = [];
  private readonly stained: Stained = { soot: 0, dust: 0, light: 0, own: 0, fireX: 0, fireY: 0, fireZ: 0 };
  private dayStart = 0;
  private lastClock = Number.NaN;
  private lastSize = Number.NaN;
  private burningNow = 0;
  /** Milliseconds the last frame took to place everything. */
  ms = 0;

  constructor(
    scene: Scene, lit: Material, kit: GameKit, gameLook: GameLook, private readonly content: ContentDb, private readonly field: GroundField, private readonly view: SimView,
    private readonly buildings: BuildingLayer, private readonly options: TroubleOptions,
  ) {
    const { look } = options;
    this.look = look;
    this.ticksPerDay = Math.max(1, content.calendar.ticksPerDay);
    this.memory = new TroubleMemory(look, this.ticksPerDay);
    this.pieces = new FirePieces(scene);
    this.stains = new Stains(scene, gameLook, look.glow.reach / 100);
    for (const name of HOME_THINGS) {
      const source = kit.models.get(HOME_MODELS[name]) ?? buildSoup([{ shape: "box", center: [0, 0.1, 0], size: [0.2, 0.2, 0.2], color: slotHex("blossom_pink") }], true);
      this.things[name] = new InstanceSet(name, createSourceMesh(scene, `home:${name}`, source, lit), source.triangles, 32);
    }
    this.frame = {
      look, clock: 0, size: 1, still: options.still, light: options.light,
      tones: {
        pale: mixColor(slotColor("chalkstone_shade"), slotColor("granite_dark"), 0.35),
        dark: mixColor(slotColor("opening_dark"), slotColor("granite_dark"), 0.22),
        ash: slotColor("chalkstone_shade"),
        steam: slotColor("accent_white"),
        hearth: mixColor(slotColor("chalkstone_shade"), slotColor("chalkstone_pale"), 0.6),
        dust: mixColor(slotColor("soil_dry"), slotColor("chalkstone_shade"), 0.35),
        ember: slotColor("ember_glow"),
      },
    };
  }

  get light(): boolean {
    return this.options.light;
  }

  /** The light and the still form, changed while the town runs. */
  setForm(light: boolean, still: boolean): void {
    this.options.light = light;
    this.options.still = still;
    this.frame.still = still;
    // What stands still is laid out anew only when its clock moves on.
    this.lastClock = Number.NaN;
  }

  /** Buildings drawn with flames or the first smoke. */
  get burning(): number {
    return this.burningNow;
  }

  /** Tongues, sparks and puffs of the last frame, their triangles, and the draw calls of stains. */
  get pieceCount(): number {
    return this.pieces.count;
  }

  get stainCalls(): number {
    return this.stains.drawn;
  }

  /** Houses with a lit hearth, with a cold one, with dry jars, with a barred gate. */
  shown(thing: HomeThing): number {
    return this.things[thing].count;
  }

  /** The stages of the fires that are drawn now, by building id. */
  stages(): ReadonlyMap<number, FireStage> {
    const stages = new Map<number, FireStage>();
    for (const trouble of this.troubles) if (trouble.kind === "fire") stages.set(trouble.id, fireStage(this.look, this.shareOf(trouble)));
    return stages;
  }

  /** Takes the events of a step, before any mirror is changed by them. */
  note(events: readonly TroubleEvent[]): void {
    this.memory.note(events, Math.max(0, this.view.tick - 1), (id) => this.troubles.find((trouble) => trouble.id === id && trouble.kind === "fire")?.amounts.soot ?? 0);
  }

  /** After a load: nothing that only an event said is known. */
  forgetAll(): void {
    this.memory.clear();
  }

  /** Whether a lot whose family gave up still shows its closed house. */
  readonly standsClosed = (id: number): boolean => this.memory.closed.has(id);

  // ------------------------------------------------------------------ what is in trouble

  /** `daily`: the larders and wells of all houses are asked again. */
  refresh(daily: boolean): void {
    const { view, memory } = this;
    const { buildings } = view;
    // The last tick that was worked out began this day: see fire.burn, first tick of a day.
    const now = Math.max(0, view.tick - 1);
    this.dayStart = this.dayOf(now);
    if (daily) memory.forget(now);
    this.growHomes(buildings.slots);
    this.troubles = [];
    this.homes = [];
    this.dusty = [];
    this.burningNow = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1) continue;
      const id = buildings.idAt(slot);
      const burnDays = buildings.burnDays[slot] ?? 0;
      const rubble = buildings.ruin[slot] === RUIN_RUBBLE;
      const out = memory.putOut.get(id);
      if (burnDays > 0) {
        this.burningNow += 1;
        this.addTrouble("fire", id, slot, burnDays, memory.started.get(id) ?? null, 0);
      } else if (rubble) {
        const tick = memory.burnt.get(id);
        const fell = memory.fallen.get(id);
        if (tick !== undefined) this.addTrouble("ruin", id, slot, 0, tick, 1);
        else if (fell !== undefined) this.addTrouble("fallen", id, slot, 0, fell, 0);
      } else if (out !== undefined) this.addTrouble("out", id, slot, 0, out.tick, out.soot);
      if (rubble) continue;
      const home = this.addHome(id, slot, burnDays > 0, daily);
      this.addDust(id, slot, Math.max(home, burnDays > 0 ? 0 : this.wornDust(slot)));
    }
    // Smoke has to be drawn from the back: seen from the default heading that is from the north-west.
    this.troubles.sort((a, b) => a.x + a.y - b.x - b.y || a.id - b.id);
    this.findNeighbours();
    this.leaps = memory.leaps.flatMap(({ from, to, tick }) => {
      const [a, b] = [this.topOf(from), this.topOf(to)];
      return a === null || b === null ? [] : [{ from: a, to: b, seed: to, tick }];
    });
    this.lastClock = Number.NaN;
    this.lastSize = Number.NaN;
  }

  /** The first tick of the day a tick lies in. */
  private dayOf(tick: number): number {
    return Math.floor(tick / this.ticksPerDay) * this.ticksPerDay;
  }

  private growHomes(slots: number): void {
    if (this.homeId.length >= slots) return;
    const ids = new Int32Array(slots * 2).fill(-1);
    ids.set(this.homeId);
    const facts = new Uint8Array(slots * 2);
    facts.set(this.homeFacts);
    this.homeId = ids;
    this.homeFacts = facts;
  }

  private addDust(id: number, slot: number, percent: number): void {
    const { buildings } = this.view;
    if (percent > 0) this.dusty.push({ id, dust: percent / 100, seed: seedOf(buildings.x[slot] ?? 0, buildings.y[slot] ?? 0) });
  }

  /** The dust of a building whose walls are worn (mission 2; D_m2_risks): from its mark on, thicker until it may fall in. */
  private wornDust(slot: number): number {
    const { buildings } = this.view;
    if (!buildings.wearMarked(slot)) return 0;
    const { markerAt, eventAt } = this.content.risk;
    const { from, to } = this.look.worn;
    return from + ((to - from) * Math.min(1, ((buildings.wear[slot] ?? 0) - markerAt) / Math.max(1, eventAt - markerAt)));
  }

  /** Notes what stands in a house's yard, and returns the dust on the house. */
  private addHome(id: number, slot: number, burns: boolean, daily: boolean): number {
    const { buildings } = this.view;
    if (this.content.buildings[buildings.kind[slot] ?? -1]?.role !== "house") return 0;
    const residents = buildings.residents[slot] ?? 0;
    if (residents > 0 && (daily || this.homeId[slot] !== id)) {
      const house = this.view.house(slot);
      const fed = house?.larder.some(({ good }) => this.content.goods[good]?.category === "food") ?? false;
      this.homeId[slot] = id;
      this.homeFacts[slot] = (fed ? 1 : 0) + ((house?.waterLevel ?? 0) > 0 ? 2 : 0);
    } else if (residents === 0) this.homeId[slot] = -1;
    const facts = this.homeFacts[slot] ?? 0;
    const tier = buildings.tier[slot] ?? 0;
    const look = homeLook({
      residents, arriving: buildings.arriving[slot] ?? 0, tier, burns, fed: (facts & 1) !== 0, watered: (facts & 2) !== 0, closed: this.memory.closed.has(id),
      sick: (buildings.sickDays[slot] ?? 0) > 0,
    }, this.look);
    if (look.hearth === null && !look.barred) return 0;
    this.homes.push({ slot, tier, look });
    return look.dust;
  }

  private addTrouble(kind: TroubleKind, id: number, slot: number, burnDays: number, tick: number | null, sootThen: number): void {
    const { buildings, grid } = this.view;
    const { field } = this;
    const x = buildings.x[slot] ?? 0;
    const y = buildings.y[slot] ?? 0;
    const w = buildings.w[slot] ?? 1;
    const h = buildings.h[slot] ?? 1;
    const model = this.buildings.modelOf(id);
    const spots = model === null ? { roof: [], openings: [] } : this.spotsOf(model.key, model.geometry, w * h);
    const turns = headingOf(grid, buildings, slot);
    const c = turns === 0 ? 1 : turns === 2 ? -1 : 0;
    const s = turns === 1 ? 1 : turns === 3 ? -1 : 0;
    const midX = x + w / 2;
    const midZ = field.height - y - h / 2;
    // The same turn as the building's own instance.
    const place = (spot: Spot): Spot => ({
      x: midX + spot.x * c + spot.z * s, y: spot.y, z: midZ - spot.x * s + spot.z * c, outX: spot.outX * c + spot.outZ * s, outZ: -spot.outX * s + spot.outZ * c,
    });
    this.troubles.push({
      id, kind, x, y, w, h, midX, midZ, height: this.buildings.heightOf(id), burnDays, tick, sootThen, amounts: noFire(),
      place: { seed: seedOf(x, y), ground: footprintTop(field, x, y, w, h), scale: Math.sqrt((w * h) / 4), middle: { x: midX, z: midZ }, roof: spots.roof.map(place), openings: spots.openings.map(place) },
    });
  }

  private spotsOf(key: string, geometry: Parameters<typeof modelSpots>[0], tiles: number): ModelSpots {
    let spots = this.spots.get(key);
    if (spots === undefined) {
      spots = modelSpots(geometry, Math.max(2, Math.min(18, tiles * this.look.tongues.perTile)), OPENINGS_MOST);
      this.spots.set(key, spots);
    }
    return spots;
  }

  private topOf(id: number): Spot | null {
    const { buildings } = this.view;
    const slot = buildings.slotOf(id);
    if (slot < 0) return null;
    const x = buildings.x[slot] ?? 0;
    const y = buildings.y[slot] ?? 0;
    const w = buildings.w[slot] ?? 1;
    const h = buildings.h[slot] ?? 1;
    return { x: x + w / 2, y: footprintTop(this.field, x, y, w, h) + this.buildings.heightOf(id) * 0.9, z: this.field.height - y - h / 2, outX: 0, outZ: 0 };
  }

  /** Buildings and open tiles that lie in the light of a fire or in the soot of a ruin, each with the fire nearest to it. */
  private findNeighbours(): void {
    const { width, height } = this.field;
    const { occupant } = this.view.grid.layers;
    const best = new Map<number, { neighbour: Neighbour; away: number }>();
    for (const fire of this.troubles) {
      if (fire.kind === "out" || fire.kind === "fallen") continue;
      const own = fire.id;
      for (let y = Math.max(0, fire.y - LIGHT_TILES); y < Math.min(height, fire.y + fire.h + LIGHT_TILES); y++) {
        for (let x = Math.max(0, fire.x - LIGHT_TILES); x < Math.min(width, fire.x + fire.w + LIGHT_TILES); x++) {
          const id = occupant[y * width + x] ?? -1;
          if (id === own) continue;
          // The ruin's own ground is under its rubble; only a fire lights up the houses.
          if (id >= 0 && fire.kind !== "fire") continue;
          const away = Math.hypot(x + 0.5 - fire.midX, height - y - 0.5 - fire.midZ);
          if (away > LIGHT_TILES + 0.5) continue;
          const key = id >= 0 ? -1 - id : y * width + x;
          const before = best.get(key);
          if (before === undefined || away < before.away) best.set(key, { neighbour: { id, x, y, fire }, away });
        }
      }
    }
    this.neighbours = [...best.values()].map(({ neighbour }) => neighbour).filter(({ id, fire }) => id < 0 || fire.kind === "fire" && !this.troubles.some((trouble) => trouble.id === id));
  }

  // ------------------------------------------------------------------ a frame

  private shareOf(trouble: Trouble): number {
    const dayTick = this.options.still ? this.ticksPerDay / 2 : Math.max(0, this.frame.clock - this.dayStart);
    return fireShare(trouble.burnDays, dayTick, this.content.risk.fireBurnDays, this.ticksPerDay);
  }

  /** `alpha`: how far the frame lies between the last two ticks. */
  update(alpha: number, pixelsPerTile: number): void {
    const { frame, view, options } = this;
    const started = performance.now();
    // The first tick of a day is when the simulation counts a fire down and houses eat.
    if (this.dayOf(Math.max(0, view.tick - 1)) !== this.dayStart) this.refresh(true);
    const size = sizeAt(this.look, pixelsPerTile);
    if (size !== this.lastSize) this.placeHomes(size);
    const clock = Math.max(0, view.tick - 1 + alpha);
    if (clock === this.lastClock && size === this.lastSize) return;
    this.lastSize = size;
    this.lastClock = clock;
    frame.clock = clock;
    frame.size = size;
    frame.light = options.light || this.burningNow >= this.look.lightFromFires;
    const { pieces, stains, stained } = this;
    pieces.begin();
    stains.begin();
    for (let i = 0; i < this.sunk.length; i++) this.buildings.sink(this.sunk[i] ?? -1, 0);
    this.sunk.length = 0;

    for (let i = 0; i < this.troubles.length; i++) {
      const trouble = this.troubles[i];
      if (trouble !== undefined) this.drawTrouble(trouble, clock);
    }
    for (let i = 0; i < this.neighbours.length; i++) {
      const neighbour = this.neighbours[i];
      if (neighbour === undefined) continue;
      const { fire } = neighbour;
      this.stainBy(fire);
      stained.soot = neighbour.id < 0 ? fire.amounts.soot : 0;
      if (neighbour.id < 0) stains.addTile(neighbour.x + 0.5, tileTop(this.field, neighbour.x, neighbour.y), this.field.height - neighbour.y - 0.5, stained);
      else if (stained.light > 0.02) this.stainBuilding(neighbour.id);
    }
    for (let i = 0; i < this.leaps.length; i++) {
      const leap = this.leaps[i];
      if (leap !== undefined && (options.still || clock - leap.tick < this.look.leap.ticks * 2)) drawLeap(leap.from, leap.to, leap.seed, clock - leap.tick, frame, pieces);
    }
    stained.light = 0;
    stained.soot = 0;
    for (let i = 0; i < this.dusty.length; i++) {
      const home = this.dusty[i];
      if (home === undefined) continue;
      stained.dust = home.dust;
      stained.own = (home.seed * 0.618) % 1;
      this.stainBuilding(home.id);
    }
    stained.dust = 0;
    for (let i = 0; i + 3 < this.hearths.length; i += 4) {
      drawHearth(this.hearths[i] ?? 0, this.hearths[i + 1] ?? 0, this.hearths[i + 2] ?? 0, this.hearths[i + 3] ?? 0, frame, pieces);
    }
    pieces.end();
    stains.end();
    this.buildings.commitSunk();
    this.ms = performance.now() - started;
  }

  private drawTrouble(trouble: Trouble, clock: number): void {
    const { frame, pieces, look, stained } = this;
    const { amounts, place } = trouble;
    const since = trouble.tick === null ? 0 : clock - trouble.tick;
    const days = Math.max(0, frame.still ? Math.floor(since / this.ticksPerDay) : since / this.ticksPerDay);
    if (trouble.kind === "fire") {
      fireAmounts(look, this.shareOf(trouble), amounts);
      drawFire(place, amounts, trouble.tick, frame, pieces);
      if (amounts.sink > 0) {
        this.buildings.sink(trouble.id, amounts.sink);
        this.sunk.push(trouble.id);
      }
    } else if (trouble.kind === "ruin" && trouble.tick !== null) {
      const cooling = look.rubble.smokeDays <= 0 ? 0 : Math.max(0, 1 - days / look.rubble.smokeDays);
      amounts.soot = Math.min(1, cooling * 1.6);
      amounts.glow = 0.55 * (look.rubble.emberDays <= 0 ? 0 : Math.max(0, 1 - days / look.rubble.emberDays));
      drawLastSmoke(place, 1, trouble.tick, frame, pieces);
      drawFall(place, since, frame, pieces);
      drawRubble(place, days, trouble.tick, frame, pieces);
    } else if (trouble.kind === "fallen") {
      drawFall(place, since, frame, pieces);
    } else if (trouble.tick !== null) {
      amounts.soot = look.putOut.sootDays <= 0 ? 0 : trouble.sootThen * Math.max(0, 1 - days / look.putOut.sootDays);
      amounts.glow = 0;
      drawLastSmoke(place, 0.5 + 0.5 * trouble.sootThen, trouble.tick, frame, pieces);
      drawSteam(place, trouble.tick, frame, pieces);
    }
    if (amounts.soot <= 0.01 && amounts.glow <= 0) return;
    this.stainBy(trouble);
    // Its own walls are lit from within: less than the wall across the street.
    stained.light *= 0.5;
    stained.soot = amounts.soot;
    this.stainBuilding(trouble.id);
  }

  /** The light of a fire, breathing slowly with its flames. */
  private stainBy(fire: Trouble): void {
    const { stained, frame, look } = this;
    const turn = frame.still ? 0 : Math.sin((frame.clock / (look.tongues.swayTicks * 2) + fire.place.seed * 0.37) * 2 * Math.PI);
    stained.light = (look.glow.strength / 100) * fire.amounts.glow * (1 + 0.1 * turn);
    stained.dust = 0;
    stained.own = (fire.place.seed * 0.618) % 1;
    stained.fireX = fire.midX;
    stained.fireY = fire.place.ground + fire.height * 0.7;
    stained.fireZ = fire.midZ;
  }

  private readonly takeStain = (set: InstanceSet, slot: number): void => {
    this.stains.addModel(set, slot, Math.max(0.1, this.stainHeight), this.stained);
  };
  private stainHeight = 0;

  private stainBuilding(id: number): void {
    this.stainHeight = this.buildings.heightOf(id);
    this.buildings.visit(id, this.takeStain);
  }

  // ------------------------------------------------------------------ yards and gates

  private placeHomes(size: number): void {
    const { things } = this;
    for (const name of HOME_THINGS) things[name].clear();
    this.hearths.length = 0;
    for (const { slot, tier, look } of this.homes) {
      const at = HEARTH_BY_TIER[Math.min(tier, HEARTH_BY_TIER.length - 1)] ?? GATE;
      if (look.hearth !== null) this.put(look.hearth === "lit" ? "hearthLit" : "hearthCold", slot, at, size, look.hearth === "lit");
      if (look.jars !== null) this.put(look.jars === "full" ? "jarFull" : "jarsDry", slot, GATE, size, false);
      if (look.barred) this.put("barred", slot, GATE, 1, false);
      if (look.bed) this.put("bed", slot, BED, size, false);
    }
    for (const name of HOME_THINGS) things[name].flush();
  }

  private put(name: HomeThing, slot: number, at: readonly [number, number, number], size: number, smokes: boolean): void {
    const { buildings, grid } = this.view;
    const x = buildings.x[slot] ?? 0;
    const y = buildings.y[slot] ?? 0;
    const w = buildings.w[slot] ?? 1;
    const h = buildings.h[slot] ?? 1;
    const turns = headingOf(grid, buildings, slot);
    const [right, up, front] = at;
    const c = turns === 0 ? 1 : turns === 2 ? -1 : 0;
    const s = turns === 1 ? 1 : turns === 3 ? -1 : 0;
    const height = footprintTop(this.field, x, y, w, h) + up;
    // The recipe's front (+z) is the south, the world's z is the north.
    const wx = x + w / 2 + right * c - front * s;
    const wz = this.field.height - y - h / 2 - right * s - front * c;
    const set = this.things[name];
    const i = set.add(buildings.idAt(slot), 0, wx, height, wz, turns);
    const m = set.instancer.matrices;
    for (let k = 0; k < 11; k++) if (k % 4 !== 3) m[i * 16 + k] = (m[i * 16 + k] ?? 0) * size;
    if (smokes) this.hearths.push(wx, height + 0.2 * size, wz, seedOf(x, y));
  }
}

/** A number of its own for a place on the map: ruins keep that of the building they were. */
function seedOf(x: number, y: number): number {
  return x * 733 + y * 1217 + 11;
}
