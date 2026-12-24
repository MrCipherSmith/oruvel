// What a fire looks like at a moment: pure functions from the simulation's facts and the game's
// own time to a list of tongues of flame, sparks and puffs of smoke. No clock, no engine type and no
// memory: the same building in the same tick always looks the same, a pause stops everything,
// and a faster speed hurries it.
//
// Whatever rises (smoke, steam, sparks) is sent out one piece after another. Piece number n is
// born at tick n * everyTicks and lives lifeTicks; where it stands is worked out from its age.
// So a fire that has just begun has no old smoke over it, and the smoke of one that is out
// drifts away instead of vanishing.

import type { FireCurve, LookCurve, RisingDef, TroubleLookDef } from "@rc/content";

import type { Rgb } from "./look.js";
import type { Spot } from "./modelSpots.js";

export const FIRE_STAGES = ["smoulder", "catching", "blaze", "falling"] as const;
export type FireStage = (typeof FIRE_STAGES)[number];

/** The value of a curve at a percent of its course, 0 to 1. */
export function curveAt(curve: LookCurve, percent: number): number {
  let before = curve[0];
  if (before === undefined) return 0;
  if (percent <= before.at) return before.amount / 100;
  for (const point of curve) {
    if (percent < point.at) return (before.amount + ((point.amount - before.amount) * (percent - before.at)) / (point.at - before.at)) / 100;
    before = point;
  }
  return before.amount / 100;
}

/**
 * How far a fire is, 0 to 1, from the simulation's own count: `burnDays` day changes are left,
 * and `dayTick` ticks of this day have passed. A fire that starts in the middle of a day starts
 * a little way into its first stage.
 */
export function fireShare(burnDays: number, dayTick: number, fireDays: number, ticksPerDay: number): number {
  const left = burnDays * ticksPerDay - dayTick;
  return Math.min(1, Math.max(0, 1 - left / (Math.max(1, fireDays) * ticksPerDay)));
}

export function fireStage(look: TroubleLookDef, share: number): FireStage {
  const reached = look.stageFrom.filter((from) => share * 100 >= from).length;
  return FIRE_STAGES[Math.max(0, reached - 1)] ?? "smoulder";
}

export type FireAmounts = Record<FireCurve, number>;

/** All amounts at a moment of a fire, into `out`. */
export function fireAmounts(look: TroubleLookDef, share: number, out: FireAmounts): void {
  const percent = share * 100;
  const { curves } = look;
  out.openings = curveAt(curves.openings, percent);
  out.roof = curveAt(curves.roof, percent);
  out.smoke = curveAt(curves.smoke, percent);
  out.dark = curveAt(curves.dark, percent);
  out.soot = curveAt(curves.soot, percent);
  out.glow = curveAt(curves.glow, percent);
  out.sparks = curveAt(curves.sparks, percent);
  out.sink = curveAt(curves.sink, percent);
}

export const noFire = (): FireAmounts => ({ openings: 0, roof: 0, smoke: 0, dark: 0, soot: 0, glow: 0, sparks: 0, sink: 0 });

/** How much larger than life things are drawn at a scale of the view. */
export function sizeAt(look: TroubleLookDef, pixelsPerTile: number): number {
  return curveAt(look.sizes.map(({ pixelsPerTile: at, percent }) => ({ at, amount: percent })), pixelsPerTile);
}

/** A number from 0 up to 1 that depends on the place, the piece and what it is for, and on nothing else. */
export function chance(seed: number, piece: number, what: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(piece + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(what + 1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Where the pieces go: the renderer's buffers, or a list in a test. */
export interface LookSink {
  /** A tongue of flame, or a spark: foot, width, height, how far its tip leans, and how hot it is (0 red to 1). */
  flame(x: number, y: number, z: number, width: number, height: number, leanX: number, leanZ: number, heat: number): void;
  /** A puff of smoke, steam or dust. The object is used again for the next one: read it at once. */
  puff(puff: Puff): void;
}

export interface Puff {
  x: number;
  y: number;
  z: number;
  /** Half its width; its height is `stretch` times that. */
  radius: number;
  stretch: number;
  /** A number of its own, 0 to 1: the shape of its edge. */
  own: number;
  /** How far it has come apart, 0 to 1. */
  torn: number;
  /** How much it hides, 0 to 1. */
  thick: number;
  colour: Rgb;
  mix: Rgb;
  /** From `colour` (0) to `mix` (1). */
  share: number;
}

/** A place that burns, smokes or steams, in the world's frame. */
export interface FirePlace {
  readonly seed: number;
  /** Ground under it, and how high the model stands. */
  readonly ground: number;
  /** Its size against a house of 2 by 2 tiles. */
  readonly scale: number;
  /** The middle of its footprint. */
  readonly middle: { readonly x: number; readonly z: number };
  readonly roof: readonly Spot[];
  readonly openings: readonly Spot[];
}

export interface FireTones { readonly pale: Rgb; readonly dark: Rgb; readonly ash: Rgb; readonly steam: Rgb; readonly hearth: Rgb; readonly dust: Rgb; readonly ember: Rgb }

/** How everything is drawn in a frame. */
export interface FrameLook {
  readonly look: TroubleLookDef;
  readonly tones: FireTones;
  /** The game's own time in ticks, with the part of the tick that has passed. */
  clock: number;
  /** Size against life at this zoom. */
  size: number;
  /** Nothing moves: every piece stands where it is at one fixed moment. */
  still: boolean;
  light: boolean;
}

/** In the still form all pieces stand as they do at this tick; any tick would do. */
const STILL_CLOCK = 100_000;
const ALWAYS = -1e9;
const NEVER_ENDS = 1e9;

/**
 * The age (0 to 1) of a piece that was born from `from` until `until` and is still in the air, or
 * -1. The youngest piece is `floor(clock / everyTicks)`; those before it are older, one by one.
 */
export function ageOf(def: RisingDef, piece: number, clock: number, from: number, until: number): number {
  const born = piece * def.everyTicks;
  return piece < 0 || born < from || born >= until || clock - born >= def.lifeTicks ? -1 : (clock - born) / def.lifeTicks;
}
const youngest = (def: RisingDef, clock: number): number => Math.floor(clock / def.everyTicks);
const inTheAir = (def: RisingDef): number => Math.ceil(def.lifeTicks / def.everyTicks);

/** How much of its thickness a puff has at an age: it gathers, holds, and thins out to nothing. */
export function puffThick(age: number): number {
  const old = 1 - age;
  return Math.min(1, age / 0.07) * Math.min(1, old * (0.55 + 0.75 * old));
}

/** The one puff that is handed to the sink again and again, so that a frame allocates nothing. */
const BLACK: Rgb = [0, 0, 0];
const puff: Puff = { x: 0, y: 0, z: 0, radius: 0, stretch: 1, own: 0, torn: 0, thick: 0, colour: BLACK, mix: BLACK, share: 0 };

const NOWHERE: Spot = { x: 0, y: 0, z: 0, outX: 0, outZ: 0 };
const spotOf = (spots: readonly Spot[], share: number): Spot => spots[Math.min(spots.length - 1, Math.floor(share * spots.length))] ?? NOWHERE;

/** In the light form only a percent of the pieces is drawn, always the same ones and evenly spread, so that a column of smoke has no holes. */
export const kept = (light: boolean, percent: number, piece: number): boolean => !light || Math.floor((piece * percent) / 100) !== Math.floor(((piece - 1) * percent) / 100);

function drawTongue(place: FirePlace, spot: Spot, i: number, amount: number, bulk: number, out: number, stand: number, clock: number, frame: FrameLook, sink: LookSink): void {
  const { tongues } = frame.look;
  const { seed } = place;
  // Tongues do not grow all at once: each has its own moment on the way up.
  const grown = Math.min(1, Math.max(0, amount * 1.6 - chance(seed, i, 1) * 0.6));
  if (grown <= 0.05) return;
  const turn = (clock / tongues.swayTicks + chance(seed, i, 2)) * 2 * Math.PI;
  const own = 0.75 + 0.5 * chance(seed, i, 3);
  const large = bulk * frame.size;
  const height = (tongues.height / 100) * own * large * (1 + (tongues.breathe / 100) * Math.sin(turn)) * (0.35 + 0.65 * grown);
  const width = (tongues.width / 100) * (1.15 - 0.25 * own) * large * (0.5 + 0.5 * grown);
  const sway = (tongues.sway / 100) * large;
  const leanX = sway * (Math.sin(turn * 0.5 + i) + 0.5) + spot.outX * out * height;
  const leanZ = sway * Math.cos(turn * 0.5 + i * 2) + spot.outZ * out * height;
  sink.flame(spot.x + spot.outX * 0.05, place.ground + spot.y * stand, spot.z + spot.outZ * 0.05, width, height, leanX, leanZ, 0.55 + 0.45 * amount);
}

/** The flames, sparks and smoke of a burning building. `from`: the tick it caught fire, or null when that is not known. */
export function drawFire(place: FirePlace, amounts: FireAmounts, from: number | null, frame: FrameLook, sink: LookSink): void {
  const { look, tones, size, light } = frame;
  const { sparks } = look;
  const clock = frame.still ? STILL_CLOCK : frame.clock;
  const born = frame.still || from === null ? ALWAYS : from;
  const { seed, ground, roof, openings } = place;
  const stand = 1 - amounts.sink;
  for (let i = 0; i < openings.length; i++) drawTongue(place, openings[i] ?? NOWHERE, i, amounts.openings, 0.62, 0.35, stand, clock, frame, sink);
  const tongues = light ? Math.ceil((roof.length * look.light.tongues) / 100) : roof.length;
  for (let i = 0; i < tongues; i++) drawTongue(place, roof[i] ?? NOWHERE, 16 + i, amounts.roof, 1, 0, stand, clock, frame, sink);
  if (amounts.sparks > 0) {
    const last = youngest(sparks, clock);
    for (let piece = last; piece > last - inTheAir(sparks); piece--) {
      const age = ageOf(sparks, piece, clock, born, NEVER_ENDS);
      if (age < 0 || chance(seed, piece, 11) > amounts.sparks || !kept(light, look.light.sparks, piece)) continue;
      const spot = spotOf(roof, chance(seed, piece, 13));
      const wide = (chance(seed, piece, 14) - 0.5) * 1.1 * age;
      const deep = (chance(seed, piece, 15) - 0.5) * 1.1 * age;
      const edge = (sparks.size / 100) * size * (1 - 0.6 * age);
      sink.flame(spot.x + wide + 0.35 * age, ground + spot.y * stand + 0.3 + (sparks.rise / 100) * age, spot.z + deep, edge, edge * 1.5, 0, 0, 1);
    }
  }
  drawSmoke(place, amounts.smoke, amounts.dark, amounts.roof, stand, born, NEVER_ENDS, frame, sink, tones.pale, tones.dark, SMOKE);
}

/** What the smoke of a fire draws its lots with, so that it drifts on as it was once the fire is over. */
const SMOKE = 20;

/** The smoke that was already in the air when a fire ended at tick `until`. */
export function drawLastSmoke(place: FirePlace, thick: number, until: number, frame: FrameLook, sink: LookSink): void {
  if (frame.still || frame.clock - until >= frame.look.smoke.lifeTicks) return;
  drawSmoke(place, thick, 1, 0, 1, ALWAYS, until, frame, sink, frame.tones.pale, frame.tones.dark, SMOKE);
}

/** The one wind of the valley: how the drift is shared between east and north. */
const WIND_X = 1;
const WIND_Z = 0.45;

/**
 * A column of smoke or steam from the roof. `thick` 0 to 1 is how much of it there is. Puffs that
 * follow each other stay close: the column meanders as a whole, and only a small part of each
 * puff's place is its own. The oldest are drawn first, the young dark ones in front of them.
 */
export function drawSmoke(
  place: FirePlace, thick: number, dark: number, fire: number, stand: number, from: number, until: number, frame: FrameLook, sink: LookSink, pale: Rgb, deep: Rgb, what: number,
): void {
  if (thick <= 0) return;
  const { look, size, tones } = frame;
  const { smoke } = look;
  const { seed, ground, middle } = place;
  const clock = frame.still ? STILL_CLOCK : frame.clock;
  const top = place.roof[0]?.y ?? 0;
  const last = youngest(smoke, clock);
  const tall = (smoke.rise / 100) * (0.35 + 0.65 * thick) * (0.55 + 0.45 * place.scale);
  const wind = (smoke.drift / 100) * (0.35 + 0.65 * thick);
  const phase = chance(seed, 0, what) * 6.28;
  for (let piece = last - inTheAir(smoke) + 1; piece <= last; piece++) {
    const age = ageOf(smoke, piece, clock, from, until);
    if (age < 0 || !kept(frame.light, look.light.smoke, piece)) continue;
    const own = chance(seed, piece, what + 1);
    const spot = spotOf(place.roof, chance(seed, piece, what + 2));
    // From all over the roof, but one column: the hot air draws it together, and it widens again as it cools.
    const together = 0.8 * (1 - Math.min(1, age * 4)) + 0.12;
    const wide = (smoke.to / 100) * 0.55 * age * size;
    const bend = Math.sin(piece * 0.23 + phase) * wide;
    const drift = wind * age * (0.35 + 0.65 * age);
    // Small ones among large ones; squared, so that the small are more.
    const bulk = 0.55 + (smoke.uneven / 100) * own * own;
    const swollen = (smoke.from + (smoke.to - smoke.from) * Math.sqrt(age)) / 100;
    puff.radius = swollen * bulk * (0.55 + 0.45 * thick) * place.scale * size;
    puff.stretch = 1;
    puff.x = middle.x + (spot.x - middle.x) * together + drift * WIND_X + bend + (own - 0.5) * wide;
    // Out of the flames where it burns, out of the roof where it does not. Quick over the heat, slower as it cools.
    puff.y = ground + (spot.y + (top - spot.y) * fire) * stand + 0.05 + fire * 0.45 * size + tall * age * (1.45 - 0.45 * age);
    puff.z = middle.z + (spot.z - middle.z) * together + drift * WIND_Z - bend * 0.6 + (chance(seed, piece, what + 3) - 0.5) * wide;
    puff.own = own;
    puff.torn = Math.max(0, age * 1.15 - 0.3);
    puff.thick = (smoke.density / 100) * (0.4 + 0.6 * thick) * puffThick(age);
    // Lit from below where it leaves the flames, then dark, then paler and paler.
    const lit = dark * fire * Math.max(0, 1 - age / 0.13) * 0.38;
    puff.colour = lit > 0 ? deep : pale;
    puff.mix = lit > 0 ? tones.ember : deep;
    puff.share = lit > 0 ? lit : dark * Math.max(0, 1 - 0.85 * age) * (0.8 + 0.2 * own);
    sink.puff(puff);
  }
}

/** The brands that carry a fire from one building to the next. `since`: ticks since it leapt. */
export function drawLeap(from: Spot, to: Spot, seed: number, since: number, frame: FrameLook, sink: LookSink): void {
  const { leap } = frame.look;
  const { size } = frame;
  for (let i = 0; i < leap.brands; i++) {
    // One behind the other; the last lands as the first smoke rises.
    const start = (i / leap.brands) * 0.9;
    const way = frame.still ? (i + 1) / (leap.brands + 1) : since / leap.ticks - start;
    if (way <= 0 || way >= 1) continue;
    const wide = (chance(seed, i, 41) - 0.5) * 0.5;
    const deep = (chance(seed, i, 42) - 0.5) * 0.5;
    const edge = (leap.size / 100) * (0.7 + 0.6 * chance(seed, i, 43)) * size;
    const x = from.x + (to.x - from.x) * way + wide * way;
    const y = from.y + (to.y - from.y) * way + (leap.rise / 100) * 4 * way * (1 - way);
    const z = from.z + (to.z - from.z) * way + deep * way;
    // The tail points back along the way.
    sink.flame(x, y, z, edge * 0.8, edge * 1.7, (from.x - to.x) * 0.25, (from.z - to.z) * 0.25, 1);
    // And a trail of smoke behind it.
    puff.stretch = 1;
    puff.colour = frame.tones.pale;
    puff.mix = frame.tones.dark;
    puff.share = 0.6;
    for (let k = 3; k >= 1; k--) {
      const past = way - k * 0.055;
      if (past <= 0) continue;
      puff.x = from.x + (to.x - from.x) * past + wide * past;
      puff.y = from.y + (to.y - from.y) * past + (leap.rise / 100) * 4 * past * (1 - past) + 0.1;
      puff.z = from.z + (to.z - from.z) * past + deep * past;
      puff.radius = edge * (0.45 + 0.17 * k);
      puff.own = chance(seed, i * 4 + k, 44);
      puff.torn = 0.15 * k;
      puff.thick = 0.6 - 0.14 * k;
      sink.puff(puff);
    }
  }
}

/** Dust that is thrown out when the walls come down: it runs out along the ground, billows and settles. `since`: ticks since then. */
export function drawFall(place: FirePlace, since: number, frame: FrameLook, sink: LookSink): void {
  const { fall } = frame.look;
  const { seed, middle, scale, ground } = place;
  const { size, tones } = frame;
  const age = since / fall.ticks;
  if (frame.still || age < 0 || age >= 1) return;
  const far = 1 - (1 - age) * (1 - age);
  puff.colour = tones.dust;
  puff.mix = tones.dark;
  for (let i = 0; i < fall.puffs; i++) {
    const own = chance(seed, i, 52);
    const angle = chance(seed, i, 51) * 2 * Math.PI;
    // No ring: the root spreads the puffs evenly over the whole ground, the middle too.
    const out = scale * (0.12 + 1.05 * far) * Math.sqrt(chance(seed, i, 54));
    puff.radius = (0.24 + 0.42 * own * own + 0.3 * far) * scale * size;
    puff.stretch = 0.72;
    puff.x = middle.x + Math.cos(angle) * out + 0.25 * age * age;
    puff.y = ground + 0.15 + (0.2 + 0.55 * chance(seed, i, 55)) * far;
    puff.z = middle.z + Math.sin(angle) * out + 0.1 * age * age;
    puff.own = own;
    puff.torn = age * 0.85;
    puff.thick = 0.62 * puffThick(age);
    puff.share = 0.28 * (1 - age);
    sink.puff(puff);
  }
}

/** Ruins: smoke that thins from day to day, and embers in the first days. `days` since it burnt down. */
export function drawRubble(place: FirePlace, days: number, from: number, frame: FrameLook, sink: LookSink): void {
  const { rubble } = frame.look;
  const { tones, size } = frame;
  const thick = rubble.smokeDays <= 0 ? 0 : 0.62 * Math.max(0, 1 - days / rubble.smokeDays);
  drawSmoke(place, thick, 0.55 * Math.max(0, 1 - (2 * days) / Math.max(1, rubble.smokeDays)), 0, 1, frame.still ? ALWAYS : from, NEVER_ENDS, frame, sink, tones.ash, tones.dark, 60);
  const hot = rubble.emberDays <= 0 ? 0 : Math.max(0, 1 - days / rubble.emberDays);
  if (hot <= 0) return;
  const clock = frame.still ? STILL_CLOCK : frame.clock;
  for (let i = 0; i < place.roof.length; i += 2) {
    if (chance(place.seed, i, 61) > 0.35 + hot) continue;
    const spot = place.roof[i] ?? NOWHERE;
    const turn = (clock / (frame.look.tongues.swayTicks * 1.7) + chance(place.seed, i, 62)) * 2 * Math.PI;
    const edge = 0.2 * (0.5 + 0.5 * hot) * size * (1 + 0.18 * Math.sin(turn));
    sink.flame(spot.x, place.ground + spot.y * 0.8, spot.z, edge * 1.2, edge * 1.3, 0, 0, 0.35 * hot);
  }
}

/** Steam where a warden has put a fire out. `from` is the tick it went out. */
export function drawSteam(place: FirePlace, from: number, frame: FrameLook, sink: LookSink): void {
  const { steamTicks } = frame.look.putOut;
  if (frame.still ? frame.clock - from >= steamTicks : frame.clock - from >= steamTicks + frame.look.smoke.lifeTicks) return;
  drawSmoke(place, 0.8, 0, 0, 1, frame.still ? ALWAYS : from, frame.still ? NEVER_ENDS : from + steamTicks, frame, sink, frame.tones.steam, frame.tones.steam, 70);
}

/**
 * How strongly a hearth smokes at a tick, 0 to 1. Nobody cooks all day: each house has its own hours,
 * so that at any time only some hearths of a street show a thread.
 */
export function hearthStrength(look: TroubleLookDef, seed: number, tick: number): number {
  const { smokingTicks, smokingPercent } = look.home;
  const hour = (tick / smokingTicks + chance(seed, 0, 82)) % 1;
  const share = smokingPercent / 100;
  if (hour >= share) return 0;
  const middle = 1 - Math.abs((2 * hour) / share - 1);
  return Math.min(1, middle * 3) * (0.65 + 0.35 * chance(seed, 0, 83));
}

/** The thread of smoke over the hearth of a house that has eaten: thin, wavering, gone before it is high. */
export function drawHearth(x: number, y: number, z: number, seed: number, frame: FrameLook, sink: LookSink): void {
  const { home } = frame.look;
  const { size } = frame;
  const clock = frame.still ? STILL_CLOCK : frame.clock;
  const last = youngest(home, clock);
  const phase = chance(seed, 0, 80) * 6.28;
  puff.colour = frame.tones.hearth;
  puff.mix = frame.tones.hearth;
  puff.share = 0;
  puff.stretch = 2.1;
  for (let piece = last - inTheAir(home) + 1; piece <= last; piece++) {
    const age = ageOf(home, piece, clock, ALWAYS, NEVER_ENDS);
    if (age < 0 || !kept(frame.light, frame.look.light.smoke, piece)) continue;
    const strength = hearthStrength(frame.look, seed, piece * home.everyTicks);
    if (strength <= 0) continue;
    // The thread waves as a whole: neighbours in it are at nearly the same point of the wave.
    const wave = Math.sin(piece * 0.33 + phase) + 0.5 * Math.sin(piece * 0.13 + phase * 2);
    const waver = (home.waver / 100) * age * wave;
    puff.radius = ((home.from + (home.to - home.from) * age) / 100) * size;
    puff.x = x + (home.drift / 100) * WIND_X * age * age + waver;
    puff.y = y + (home.rise / 100) * age * (0.75 + 0.25 * strength);
    puff.z = z + (home.drift / 100) * WIND_Z * age * age - waver * 0.6;
    puff.own = chance(seed, piece, 81);
    puff.torn = age * 0.5;
    puff.thick = (home.density / 100) * strength * puffThick(age);
    sink.puff(puff);
  }
}
