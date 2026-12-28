// The yearly flood (PRD 7.3; architecture.md, "Yearly flood cycle and floodplain farming").
//
// LEVEL. The river level of a tick is  low water + peak rise of the year's strength x
// the share the level curve gives for that moment of the year. The curve is an integer
// table from data (points by day of the year), read with linear interpolation in fixed
// point (SIM-X1: no float functions). The level is kept in 1/1024 of a height step so that the renderer can move
// the water smoothly; the rules use whole steps: a tile of floodable terrain is under
// water when its height is at or below the level's whole step, and the `flood` layer holds
// its depth step, level step - height + 1.
//
// The `flood` layer is DERIVED (MAP-M2, SIM-M14): at rest it always equals what
// `buildFloodLayer` gives for (state.tick, state.floodStrength). "flood.level", the last
// system of every tick, sets it for the tick that comes next, so commands and systems of
// a tick all see that tick's water.
//
// YEAR. Stored state is small: this year's strength, next year's strength once it is
// drawn, the last forecast, the weights of the draw, and the `fertility` layer.
//  - "flood.year", first tick of a year (not of the very first): the strength drawn at the
//    last Reading becomes this year's; every floodable tile keeps `fertilityCarryOverPercent`
//    of its fertility.
//  - "flood.silt", first tick of a day: every tile under water gains
//    `fertilityPerFloodedDay`, up to `fertilityCap`. A tile the water never reaches is thus
//    left with the carried-over share only.
//  - "flood.reading", first tick of the forecast day: next year's strength is drawn by
//    weight, and a forecast is announced that names it with the chance
//    `forecastAccuracyPercent` and is one step off otherwise (up or down by a coin toss,
//    inward at the two ends).
// All draws come from the "flood" random stream and from nothing else (SIM-M5).
import type { CalendarDef } from "@rc/content";
import type { Grid } from "../../grid/grid";
import { buildRegions } from "../../grid/regions";
import { ticksPerYear } from "../../kernel/calendar";
import { SimInvariantError } from "../../kernel/errors";
import { FP_ONE, FP_SHIFT, mulDiv } from "../../kernel/fixed";
import { nextInt, rngStreamIndex } from "../../kernel/rng";
import type { RngState } from "../../kernel/rng";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext, SimState } from "../../kernel/state";
import { readingAccuracy } from "../keepers/boons";
import { readLowYear, scripted } from "../works/low-year";
import { hasThinPair, readThinPair } from "../works/thin-pair";
import { forgetCrops, keepOfTile } from "../works/crops";
import type { FloodCurvePoint, FloodRules, FloodStrengthDef } from "./params";

const FLOOD_STREAM = rngStreamIndex("flood");
const CURVE_FULL = 100;

/**
 * River level at a tick for a strength, in 1/1024 of a height step, rounded down. The
 * value is computed in one exact division, so its whole step is exactly the whole step of
 * the true level: a tile goes under on the very tick the straight line reaches its height.
 */
export function floodLevelFp(rules: FloodRules, calendar: CalendarDef, tick: number, strength: number): number {
  const params = rules.params;
  const def = params.strengths[strength];
  if (def === undefined) throw new SimInvariantError(`no flood strength ${String(strength)}`);
  const curve = params.curve;
  const perDay = calendar.ticksPerDay;
  const tickOfYear = tick % ticksPerYear(calendar);
  // The pair of points around this tick. Before the first and after the last: low water.
  // The share of the peak is the fraction shareOver / (100 * span).
  let shareOver = 0;
  let span = 1;
  for (let i = 0; i + 1 < curve.length; i++) {
    const from = curve[i] as FloodCurvePoint;
    const to = curve[i + 1] as FloodCurvePoint;
    const fromTick = from.dayOfYear * perDay;
    const toTick = to.dayOfYear * perDay;
    if (tickOfYear < fromTick) break;
    if (tickOfYear > toTick) continue;
    span = toTick - fromTick;
    shareOver = from.percentOfPeak * span + (to.percentOfPeak - from.percentOfPeak) * (tickOfYear - fromTick);
    break;
  }
  return rules.lowWaterLevel * FP_ONE + mulDiv(def.peakLevelSteps * FP_ONE, shareOver, CURVE_FULL * span);
}

/** The whole height step of a fixed-point level. */
export function floodLevelSteps(levelFp: number): number {
  return levelFp >> FP_SHIFT;
}

/** Writes the depth step of every tile for a level in whole steps into `out`. */
export function buildFloodLayer(grid: Grid, rules: FloodRules | null, levelSteps: number, out: Uint8Array): void {
  if (rules === null) {
    out.fill(0);
    return;
  }
  const { terrain, height } = grid.layers;
  const floodable = rules.floodable;
  for (let t = 0; t < out.length; t++) {
    const depth = levelSteps - (height[t] as number) + 1;
    out[t] = floodable[terrain[t] as number] === 1 && depth > 0 ? (depth > 255 ? 255 : depth) : 0;
  }
}

/** The level step the `flood` layer must show at rest: that of the state's tick and strength. */
export function restingLevelSteps(state: SimState, rules: FloodRules | null, calendar: CalendarDef): number {
  return rules === null ? 0 : floodLevelSteps(floodLevelFp(rules, calendar, state.tick, state.floodStrength));
}

/** Tiles under water at the peak of a year of the given strength: 1 or 0 per tile. */
export function buildFloodReach(grid: Grid, rules: FloodRules, strength: number, out: Uint8Array): void {
  const def = rules.params.strengths[strength] as FloodStrengthDef | undefined;
  if (def === undefined) throw new SimInvariantError(`no flood strength ${String(strength)}`);
  buildFloodLayer(grid, rules, rules.lowWaterLevel + def.peakLevelSteps, out);
  for (let t = 0; t < out.length; t++) if (out[t] !== 0) out[t] = 1;
}

/**
 * Brings the `flood` layer to the level of `tick`. When tiles fall dry or go under, the
 * road version is raised if a road tile is among them, the regions are rebuilt, and a
 * "floodChanged" event reports the new level step.
 */
export function refreshFlood(ctx: SimContext, tick: number): void {
  const derived = ctx.derived;
  const rules = derived.flood;
  if (rules === null) return;
  const state = ctx.state;
  const steps = floodLevelSteps(floodLevelFp(rules, ctx.content.calendar, tick, state.floodStrength));
  if (steps === derived.floodLevelSteps) return;
  derived.floodLevelSteps = steps;
  const grid = state.grid;
  const { terrain, height, road, flood } = grid.layers;
  const floodable = rules.floodable;
  let changed = false;
  let shoreMoved = false;
  let roadsTouched = false;
  for (let t = 0; t < flood.length; t++) {
    const depth = steps - (height[t] as number) + 1;
    const value = floodable[terrain[t] as number] === 1 && depth > 0 ? (depth > 255 ? 255 : depth) : 0;
    const old = flood[t] as number;
    if (value === old) continue;
    flood[t] = value;
    changed = true;
    if ((value === 0) !== (old === 0)) {
      shoreMoved = true;
      if (road[t] !== 0) roadsTouched = true;
    }
  }
  if (roadsTouched) derived.roads.roadVersion += 1;
  if (shoreMoved) derived.regionCount = buildRegions(grid, derived.walkable, grid.layers.region, derived.stack);
  if (changed) ctx.events.push({ kind: "floodChanged", level: steps });
}

/** Draws a strength by the state's weights. */
export function drawStrength(rng: RngState, weights: Int32Array): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i] as number;
  if (total < 1) throw new SimInvariantError("flood: the strength weights sum to zero");
  let roll = nextInt(rng, FLOOD_STREAM, total);
  for (let i = 0; i < weights.length; i++) {
    const weight = weights[i] as number;
    if (roll < weight) return i;
    roll -= weight;
  }
  throw new SimInvariantError("flood: the weighted draw fell off the table");
}

/**
 * The strength a forecast names for a true strength: right with the given chance, else one step off. `better`: the chance in a
 * town that reads the river better (systems/keepers/boons.ts). The draws are those of the usual chance
 * either way, so that a boon never changes a flood to come.
 */
export function drawForecast(rng: RngState, truth: number, strengthCount: number, accuracyPercent: number, better = accuracyPercent): number {
  const roll = nextInt(rng, FLOOD_STREAM, 100);
  if (roll < accuracyPercent) return truth;
  const other = truth === 0 ? 1 : truth === strengthCount - 1 ? strengthCount - 2 : nextInt(rng, FLOOD_STREAM, 2) === 0 ? truth - 1 : truth + 1;
  return roll < better ? truth : other;
}

/** True when the year's water has gone by `tick`: the level curve has reached its last point. */
export function floodIsOver(rules: FloodRules, calendar: CalendarDef, tick: number): boolean {
  const curve = rules.params.curve;
  const last = curve[curve.length - 1];
  if (last === undefined) return false;
  const dayOfYear = ((tick % ticksPerYear(calendar)) / calendar.ticksPerDay) | 0;
  return dayOfYear >= last.dayOfYear;
}

/**
 * Sets the flood fields of a new city: the weights of the yearly draw, and the first
 * year's strength, drawn now unless the mission names it. A city founded after the year's
 * water has gone meets its first flood in the next year: the strength the mission names is
 * then kept for that one (`floodPresetPlusOne`).
 */
export function startFlood(state: SimState, rules: FloodRules | null, calendar: CalendarDef): void {
  if (rules === null) return;
  state.floodWeights = rules.startWeights.slice();
  state.floodStrength = rules.startStrength >= 0 ? rules.startStrength : drawStrength(state.rng, state.floodWeights);
  if (rules.startStrength >= 0 && floodIsOver(rules, calendar, state.tick)) state.floodPresetPlusOne = rules.startStrength + 1;
}

/** The strength of the next flood to be decided: the one kept for it, else a draw. */
function nextStrength(state: SimState): number {
  const preset = state.floodPresetPlusOne;
  if (preset === 0) return drawStrength(state.rng, state.floodWeights);
  state.floodPresetPlusOne = 0;
  return preset - 1;
}

function turnYear(ctx: SimContext): void {
  const rules = ctx.derived.flood;
  const state = ctx.state;
  // The year a city is founded in has its strength already (startFlood).
  if (rules === null || state.tick === state.startTick) return;
  state.floodStrength = state.floodNextPlusOne > 0 ? state.floodNextPlusOne - 1 : nextStrength(state);
  state.floodNextPlusOne = 0;
  const { terrain, fertility } = state.grid.layers;
  const keep = rules.params.fertilityCarryOverPercent;
  // A crop that rests the soil leaves more of it (systems/works/crops.ts).
  const rested = state.works.on === 1;
  for (let t = 0; t < fertility.length; t++) {
    const value = fertility[t] as number;
    if (value !== 0 && rules.floodable[terrain[t] as number] === 1) fertility[t] = ((value * (rested ? keepOfTile(ctx, t, keep) : keep)) / 100) | 0;
  }
  if (rested) forgetCrops(ctx);
  // The curve need not stand at low water when the year turns.
  refreshFlood(ctx, state.tick);
}

function leaveSilt(ctx: SimContext): void {
  const rules = ctx.derived.flood;
  if (rules === null) return;
  const { flood, fertility } = ctx.state.grid.layers;
  const gain = rules.params.fertilityPerFloodedDay;
  const cap = rules.params.fertilityCap;
  for (let t = 0; t < flood.length; t++) {
    if (flood[t] === 0) continue;
    const value = fertility[t] as number;
    if (value >= cap) continue;
    fertility[t] = value + gain > cap ? cap : value + gain;
  }
}

/** A forecast made for one strength, said of another: as right or as wrong as it was, and a step inward at the two ends. */
export function movedWord(said: number, of: number, truth: number, strengthCount: number): number {
  if (said === of) return truth;
  return truth === 0 ? 1 : truth === strengthCount - 1 ? strengthCount - 2 : truth + (said > of ? 1 : -1);
}

function readTheMarker(ctx: SimContext, _phase: number, period: number): void {
  const rules = ctx.derived.flood;
  if (rules === null) return;
  const state = ctx.state;
  const calendar = ctx.content.calendar;
  const day = (state.tick / period) | 0;
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;
  if (day % daysPerYear !== rules.forecastDayOfYear) return;
  const draw = nextStrength(state);
  const next = readThinPair(ctx, readLowYear(ctx, draw));
  // A wrong word about the weakest or the strongest flood takes one number less from the stream. Where a pair is scripted the word is drawn
  // for the flood chance gave and moved to the one that comes, so that later years do not depend on the script.
  const basis = hasThinPair(ctx) ? draw : next;
  const drawn = movedWord(drawForecast(state.rng, basis, rules.strengthCount, rules.params.forecastAccuracyPercent, readingAccuracy(ctx, rules.params.forecastAccuracyPercent)), basis, next, rules.strengthCount);
  // The Reading of a scripted flood is true; the draw was made all the same.
  const forecast = scripted.now ? next : drawn;
  state.floodNextPlusOne = next + 1;
  state.floodForecastPlusOne = forecast + 1;
  ctx.events.push({ kind: "floodForecast", strength: forecast, year: ((day / daysPerYear) | 0) + 1 });
}

function setNextLevel(ctx: SimContext): void {
  refreshFlood(ctx, ctx.state.tick + 1);
}

export const floodYearSystem: SystemDef<SimContext> = { id: "flood.year", cadence: "yearly", staggered: false, run: turnYear };
export const floodSiltSystem: SystemDef<SimContext> = { id: "flood.silt", cadence: "daily", staggered: false, run: leaveSilt };
export const floodReadingSystem: SystemDef<SimContext> = { id: "flood.reading", cadence: "daily", staggered: false, run: readTheMarker };
export const floodLevelSystem: SystemDef<SimContext> = { id: "flood.level", cadence: "tick", staggered: false, run: setNextLevel };
