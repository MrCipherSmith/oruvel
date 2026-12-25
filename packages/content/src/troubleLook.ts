// The tunables of how a trouble looks on the map (data/trouble-look.json): fire, rubble, a fire
// put out, homes without food, water or people. For the picture only, so they are kept apart
// from ContentDb, like street life and the signs of work.

import raw from "../data/trouble-look.json";
import { asArray, asInt, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

/** What changes over the days of a fire; each is a curve over its course. */
export const FIRE_CURVES = ["openings", "roof", "smoke", "dark", "soot", "glow", "sparks", "sink"] as const;
export type FireCurve = (typeof FIRE_CURVES)[number];

/** Rising by `at` (percent of the fire's days), straight lines between, level outside. */
export type LookCurve = readonly { readonly at: number; readonly amount: number }[];

/** Things sent out one after another that rise and are gone: puffs of smoke, sparks. */
export interface RisingDef { readonly everyTicks: number; readonly lifeTicks: number; readonly rise: number }

export interface TroubleLookDef {
  /** Percent of the fire's days at which its four stages begin; the first is 0. */
  readonly stageFrom: readonly number[];
  readonly curves: Readonly<Record<FireCurve, LookCurve>>;
  readonly tongues: { readonly perTile: number; readonly height: number; readonly width: number; readonly swayTicks: number; readonly sway: number; readonly breathe: number };
  readonly smoke: RisingDef & { readonly drift: number; readonly from: number; readonly to: number; readonly uneven: number; readonly density: number };
  readonly sparks: RisingDef & { readonly size: number };
  readonly glow: { readonly reach: number; readonly strength: number };
  readonly leap: { readonly ticks: number; readonly brands: number; readonly rise: number; readonly size: number };
  readonly fall: { readonly ticks: number; readonly puffs: number };
  readonly rubble: { readonly smokeDays: number; readonly emberDays: number };
  readonly putOut: { readonly steamTicks: number; readonly sootDays: number };
  readonly home: RisingDef & {
    readonly drift: number; readonly from: number; readonly to: number; readonly waver: number; readonly density: number;
    readonly smokingTicks: number; readonly smokingPercent: number;
    readonly dustHungry: number; readonly dustWanting: number; readonly dustEmpty: number; readonly closedDays: number };
  /** Dust on a building with worn walls, percent: at the mark of wear, and when it may fall in. */
  readonly worn: { readonly from: number; readonly to: number };
  /** Rising by `pixelsPerTile`: how much larger than life things are drawn at that scale. */
  readonly sizes: readonly { readonly pixelsPerTile: number; readonly percent: number }[];
  /** Percent of the full number that the light form draws. */
  readonly light: { readonly tongues: number; readonly smoke: number; readonly sparks: number };
  /** From this many fires on everybody gets the light form. */
  readonly lightFromFires: number;
}

/** Ticks of a second at the fastest speed (4x of 100 ms ticks), and the most changes a second may bring. */
const FASTEST_TICKS = 40;
const MOST_CHANGES = 3;
const LEAST_SWAY = Math.ceil(FASTEST_TICKS / MOST_CHANGES);

export function compileTroubleLook(value: unknown): TroubleLookDef {
  const path = "trouble-look";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, [
    "_note", "stageFrom", "curves", "tongues", "smoke", "sparks", "glow", "leap", "fall", "rubble", "putOut", "home", "worn", "sizes", "light", "lightFromFires",
  ]);
  /** One group of whole numbers, each with its least and greatest value. */
  const group = <K extends string>(name: string, ranges: Readonly<Record<K, readonly [number, number]>>): Readonly<Record<K, number>> => {
    const at = `${path}.${name}`;
    const from = asObject(doc[name], at);
    const keys = Object.keys(ranges) as K[];
    rejectUnknownKeys(from, at, keys);
    return Object.fromEntries(keys.map((key) => [key, asInt(from[key], `${at}.${key}`, ranges[key][0], ranges[key][1])])) as Record<K, number>;
  };
  const rising = (values: readonly number[], at: string): void => {
    values.forEach((now, i) => {
      if (i > 0 && now <= (values[i - 1] ?? 0)) throw new ContentError(`${at}[${String(i)}]`, "values must rise");
    });
  };
  const stageFrom = asArray(doc["stageFrom"], `${path}.stageFrom`, 4).map((entry, i) => asInt(entry, `${path}.stageFrom[${String(i)}]`, 0, 99));
  if (stageFrom.length !== 4 || stageFrom[0] !== 0) throw new ContentError(`${path}.stageFrom`, "expected four stages, the first from 0");
  rising(stageFrom, `${path}.stageFrom`);

  const rawCurves = asObject(doc["curves"], `${path}.curves`);
  rejectUnknownKeys(rawCurves, `${path}.curves`, FIRE_CURVES);
  const curves = Object.fromEntries(FIRE_CURVES.map((name) => {
    const at = `${path}.curves.${name}`;
    const points = asArray(rawCurves[name], at, 1).map((entry, i) => {
      const pair = asArray(entry, `${at}[${String(i)}]`, 2);
      return { at: asInt(pair[0], `${at}[${String(i)}][0]`, 0, 100), amount: asInt(pair[1], `${at}[${String(i)}][1]`, 0, 100) };
    });
    rising(points.map((point) => point.at), at);
    return [name, points];
  })) as unknown as Record<FireCurve, LookCurve>;

  const sizes = asArray(doc["sizes"], `${path}.sizes`, 1).map((entry, i) => {
    const at = `${path}.sizes[${String(i)}]`;
    const size = asObject(entry, at);
    rejectUnknownKeys(size, at, ["pixelsPerTile", "percent"]);
    return { pixelsPerTile: asInt(size["pixelsPerTile"], `${at}.pixelsPerTile`, 1, 1000), percent: asInt(size["percent"], `${at}.percent`, 10, 400) };
  });
  rising(sizes.map((size) => size.pixelsPerTile), `${path}.sizes`);

  const ticks = [1, 400] as const;
  const length = [0, 1000] as const;
  const percent = [0, 100] as const;
  return {
    stageFrom,
    curves,
    // Never a flash: a tongue of flame sways at most three times a second at the fastest speed.
    tongues: group("tongues", { perTile: [1, 6], height: length, width: length, swayTicks: [LEAST_SWAY, 400], sway: length, breathe: percent }),
    smoke: group("smoke", { everyTicks: ticks, lifeTicks: [LEAST_SWAY, 400], rise: length, drift: length, from: length, to: length, uneven: length, density: percent }),
    sparks: group("sparks", { everyTicks: ticks, lifeTicks: [LEAST_SWAY, 400], rise: length, size: length }),
    glow: group("glow", { reach: length, strength: percent }),
    leap: group("leap", { ticks: [LEAST_SWAY, 400], brands: [1, 20], rise: length, size: length }),
    fall: group("fall", { ticks: [LEAST_SWAY, 400], puffs: [0, 40] }),
    rubble: group("rubble", { smokeDays: [0, 240], emberDays: [0, 240] }),
    putOut: group("putOut", { steamTicks: [LEAST_SWAY, 400], sootDays: [0, 240] }),
    home: group("home", {
      everyTicks: ticks, lifeTicks: [LEAST_SWAY, 400], rise: length, drift: length, from: length, to: length, waver: length, density: percent, smokingTicks: [LEAST_SWAY, 4000], smokingPercent: [1, 100],
      dustHungry: percent, dustWanting: percent, dustEmpty: percent, closedDays: [0, 240] }),
    worn: group("worn", { from: percent, to: percent }),
    sizes,
    light: group("light", { tongues: percent, smoke: percent, sparks: percent }),
    lightFromFires: asInt(doc["lightFromFires"], `${path}.lightFromFires`, 1, 1000),
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawTroubleLook: unknown = raw;

export function loadTroubleLook(): TroubleLookDef {
  return compileTroubleLook(raw);
}
