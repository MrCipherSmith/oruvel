// Generator stages 1 to 4: the ground. Whole-number arithmetic only (MAP-M3).
//
//   1 height      dry ground from layered value noise, rising a little away from the river
//   2 river       a centre line through control points, a bed cut to the low-water level
//   3 floodplain  height bands that climb one step at a time away from the water
//   4 terrain     rock on steep and high ground, dunes at the margin, marsh pockets, and
//                 the flat rectangle kept for a monument
import { DISTANCE_UNIT, chamferDistance } from "../grid-ops";
import { TERRAIN } from "../model";
import type { MapPoint, MapRect } from "../model";
import { layeredNoise2, valueNoise1, valueNoise2 } from "../noise";
import type { GeneratorParams, RiverParams } from "../params";
import type { Rng } from "../rng";
import { dryLevel, growPatch, plainBands } from "./state";
import type { GenState, Stage } from "./state";

/** Positions are kept in 1/256 of a tile where a fraction is needed. */
const FP = 256;
/** How much the far margin counts towards "high ground" when rock is placed, against 255 for the relief itself. */
const ROCK_MARGIN_LEAN = 200;
/** Rows to each side over which the width of the floodplain is averaged. */
const SMOOTH_ROWS = 6;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

// Stage 1 ------------------------------------------------------------------------------

export const stageHeight: Stage = (state, params, rng) => {
  const { frame } = state;
  const tiles = frame.width * frame.height;
  const salt = rng.u32();
  const raw = new Uint8Array(tiles);
  let low = 255;
  let high = 0;
  for (let i = 0; i < tiles; i++) {
    const n = layeredNoise2(salt, i % frame.width, Math.floor(i / frame.width), params.relief.cells);
    raw[i] = n;
    if (n < low) low = n;
    if (n > high) high = n;
  }
  // Stretch to the full 0..255 so that `relief.steps` means what it says on every seed.
  const span = Math.max(1, high - low);
  const relief = new Uint8Array(tiles);
  const height = new Uint8Array(tiles);
  const dry = dryLevel(params);
  const acrossSpan = Math.max(1, frame.across - 1);
  for (let i = 0; i < tiles; i++) {
    const r = Math.floor((((raw[i] as number) - low) * 255) / span);
    relief[i] = r;
    const fromNoise = r * params.relief.steps;
    const fromTilt = Math.floor(((frame.uOf[i] as number) * params.relief.tilt * FP) / acrossSpan);
    height[i] = clamp(dry + ((fromNoise + fromTilt + 128) >> 8), 0, 255);
  }
  return { ...state, relief, height };
};

// Stage 2 ------------------------------------------------------------------------------

/**
 * A point of the smooth curve through four evenly spaced control values, `k / spacing` of
 * the way from p1 to p2 (the cubic that passes through its control points).
 */
function curvePoint(p0: number, p1: number, p2: number, p3: number, k: number, spacing: number): number {
  const s2 = spacing * spacing;
  const s3 = s2 * spacing;
  const numerator = 2 * p1 * s3
    + (p2 - p0) * k * s2
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k * spacing
    + (3 * p1 - p0 - 3 * p2 + p3) * k * k * k;
  return Math.floor(numerator / (2 * s3));
}

/**
 * How far the great bend pushes the centre line on row `v`, in 1/256 of a tile: a smooth hill,
 * `reach` high at its middle and level at both ends.
 */
function bendPush(river: RiverParams, along: number, v: number): number {
  const { bend } = river;
  if (bend === undefined) return 0;
  const d = Math.abs(v - Math.floor(((along - 1) * bend.atPercent) / 100));
  if (d >= bend.halfLength) return 0;
  const hh = bend.halfLength * bend.halfLength;
  const rest = hh - d * d;
  return Math.floor((bend.reach * FP * rest * rest) / (hh * hh));
}

export const stageRiver: Stage = (state, params, rng) => {
  const { frame } = state;
  const { river } = params;
  const tiles = frame.width * frame.height;
  const spacing = river.controlSpacing;
  const phase = rng.int(spacing);
  const count = Math.ceil((frame.along + phase) / spacing) + 3;
  // Control points swing to alternate sides, now and then twice to the same one, so the
  // line reads as a row of bends and not as jitter.
  const control: number[] = [];
  let direction = rng.chance(1, 2) ? 1 : -1;
  for (let k = 0; k < count; k++) {
    const swing = river.meander === 0 ? 0 : rng.range(Math.floor((river.meander * FP * 2) / 5), river.meander * FP);
    control.push(river.offset * FP + direction * swing);
    if (!rng.chance(1, 5)) direction = -direction;
  }
  const widthSalt = rng.u32();
  const riverMin = new Int16Array(frame.along);
  const riverMax = new Int16Array(frame.along);
  for (let v = 0; v < frame.along; v++) {
    const along = v + phase + spacing;
    const k = Math.floor(along / spacing);
    const push = bendPush(river, frame.along, v);
    const centre = push + curvePoint(
      control[k - 1] as number, control[k] as number, control[k + 1] as number, control[k + 2] as number,
      along - k * spacing, spacing,
    );
    let half = river.width * (FP / 2) + (valueNoise1(widthSalt, v, 16) - 128) * river.widthVariation;
    if (push > 0) {
      // Where the water runs across the rows a row must hold more of it, or the bend would be
      // a thread: the length of (1, slope), with 3/8 of the shorter side as in chamferDistance.
      const slope = Math.abs(bendPush(river, frame.along, v + 1) - bendPush(river, frame.along, v - 1)) >> 1;
      half = Math.floor((half * (Math.max(FP, slope) + Math.floor((Math.min(FP, slope) * 3) / 8))) / FP);
    }
    // Tile u is river when its centre (u + 1/2) lies within `half` of the centre line.
    let first = Math.ceil((centre - half - FP / 2) / FP);
    let last = Math.floor((centre + half - FP / 2) / FP);
    first = clamp(first, 0, frame.across - 1);
    last = clamp(last, first, frame.across - 1);
    if (v > 0) {
      // Rows must overlap, so the water is one four-connected body from edge to edge.
      if (first > (riverMax[v - 1] as number)) first = riverMax[v - 1] as number;
      if (last < (riverMin[v - 1] as number)) last = riverMin[v - 1] as number;
    }
    riverMin[v] = first;
    riverMax[v] = last;
  }
  const terrain = state.terrain.slice();
  const water = new Uint8Array(tiles);
  const ground = new Uint8Array(tiles).fill(1);
  for (let v = 0; v < frame.along; v++) {
    for (let u = riverMin[v] as number; u <= (riverMax[v] as number); u++) {
      const i = frame.index(u, v);
      terrain[i] = TERRAIN.river;
      water[i] = 1;
      ground[i] = 0;
    }
  }
  // The bed: level with low water at the banks, one step deeper per tile towards the middle.
  const toBank = chamferDistance(frame.width, frame.height, ground);
  const height = state.height.slice();
  for (let i = 0; i < tiles; i++) {
    if (water[i] === 0) continue;
    const depth = Math.floor(((toBank[i] as number) - DISTANCE_UNIT) / DISTANCE_UNIT);
    height[i] = params.lowWaterLevel - clamp(depth, 0, params.lowWaterLevel);
  }
  const controlPoints: MapPoint[] = control.map((u, k) => frame.point((u + FP / 2) >> 8, (k - 1) * spacing - phase));
  return { ...state, terrain, height, riverMin, riverMax, controlPoints, riverDistance: chamferDistance(frame.width, frame.height, water) };
};

// Stage 3 ------------------------------------------------------------------------------

export const stageFloodplain: Stage = (state, params, rng) => {
  const { frame } = state;
  const { floodplain, river, bank } = params;
  const tiles = frame.width * frame.height;
  const edgeSalt = rng.u32();
  const farEdgeSalt = rng.u32();
  const wobbleSalt = rng.u32();
  const bands = plainBands(params);
  const dry = dryLevel(params);
  const wildTop = dry - 1;
  const nominal = floodplain.width * FP;
  const plainEnd = Math.min(floodplain.width * 10, bands * floodplain.slopeTenths);
  const lowBank = bank.lowBankWidth * 10;
  const height = state.height.slice();
  const terrain = state.terrain.slice();
  // Width of the plain on each row: from the water's edge to an outer edge that wanders on
  // its own, so the plain is wider inside a bend that swings away and narrower outside it.
  const { riverMin, riverMax } = state;
  const nearWidth = new Int32Array(frame.along);
  const farWidth = new Int32Array(frame.along);
  const rawNear = new Int32Array(frame.along);
  const rawFar = new Int32Array(frame.along);
  const least = Math.floor((nominal * 55) / 100);
  const most = Math.floor((nominal * 160) / 100);
  // Around the bend the river cuts into the dry ground, so the plain may be narrower there.
  const leastInBend = river.bend === undefined ? least : Math.floor((nominal * river.bend.plainPercent) / 100);
  for (let v = 0; v < frame.along; v++) {
    const nearOuter = river.offset * FP + river.width * (FP / 2) + nominal + (valueNoise1(edgeSalt, v, 24) - 128) * floodplain.widthVariation * 2;
    const farOuter = river.offset * FP - river.width * (FP / 2) - nominal + (valueNoise1(farEdgeSalt, v, 24) - 128) * floodplain.widthVariation * 2;
    rawNear[v] = clamp(nearOuter - ((riverMax[v] as number) + 1) * FP, bendPush(river, frame.along, v) > 0 ? leastInBend : least, most);
    rawFar[v] = clamp((riverMin[v] as number) * FP - farOuter, least, most);
  }
  // The water's edge moves a whole tile at a time from row to row. Averaged over a few rows
  // the width changes smoothly, so the band edges run as long lines and not as a comb.
  for (let v = 0; v < frame.along; v++) {
    let near = 0;
    let far = 0;
    for (let d = -SMOOTH_ROWS; d <= SMOOTH_ROWS; d++) {
      const row = clamp(v + d, 0, frame.along - 1);
      near += rawNear[row] as number;
      far += rawFar[row] as number;
    }
    nearWidth[v] = Math.floor(near / (2 * SMOOTH_ROWS + 1));
    farWidth[v] = Math.floor(far / (2 * SMOOTH_ROWS + 1));
  }
  for (let i = 0; i < tiles; i++) {
    if (terrain[i] === TERRAIN.river) continue;
    const u = frame.uOf[i] as number;
    const v = frame.vOf[i] as number;
    const fromRiver = (state.riverDistance[i] as number) - DISTANCE_UNIT;
    const near = u > (riverMax[v] as number);
    if (!near && river.banks === "one") {
      // The far bank of a one-bank map: a cliff straight out of the water.
      // It starts above every flood, so no flood rule ever has to ask about it.
      const cliff = dry + Math.floor((fromRiver * 2) / DISTANCE_UNIT);
      height[i] = Math.min(cliff, (height[i] as number) + 2);
      continue;
    }
    const local = (near ? nearWidth[v] : farWidth[v]) as number;
    // Distance from the water in tenths of a tile, stretched to the local width of the plain.
    let reach = Math.floor((fromRiver * 10 * nominal) / (DISTANCE_UNIT * local));
    reach += ((valueNoise2(wobbleSalt, i % frame.width, Math.floor(i / frame.width), 8) - 128) * floodplain.wobbleTenths) >> 7;
    if (reach < 0) reach = 0;
    if (reach < plainEnd) {
      height[i] = params.lowWaterLevel + 1 + Math.min(bands - 1, Math.floor(reach / floodplain.slopeTenths));
      terrain[i] = TERRAIN.floodplain;
      continue;
    }
    const beyond = reach - plainEnd;
    if (beyond < lowBank) {
      height[i] = wildTop;
    } else if (bank.shelfWidth !== undefined) {
      // Behind the low bank, in tenths of a true tile: first the level shelf, then the rise.
      const behind = Math.floor(((beyond - lowBank) * local) / nominal) - bank.shelfWidth * 10;
      height[i] = Math.min(height[i] as number, dry + (behind < 0 ? 0 : Math.floor(behind / bank.riseTenths)));
    } else {
      height[i] = Math.min(height[i] as number, dry + Math.floor((beyond - lowBank) / bank.riseTenths));
    }
  }
  return { ...state, height, terrain };
};

// Stage 4 ------------------------------------------------------------------------------

function markRock(state: GenState, params: GeneratorParams, terrain: Uint8Array): void {
  const { frame, height } = state;
  const { width } = frame;
  const tiles = width * frame.height;
  // Steep ground: a step of two or more to a neighbour.
  for (let i = 0; i < tiles; i++) {
    if (terrain[i] !== TERRAIN.land) continue;
    const h = height[i] as number;
    const x = i % width;
    let steep = false;
    if (i >= width && Math.abs(h - (height[i - width] as number)) >= 2) steep = true;
    if (x > 0 && Math.abs(h - (height[i - 1] as number)) >= 2) steep = true;
    if (x < width - 1 && Math.abs(h - (height[i + 1] as number)) >= 2) steep = true;
    if (i < tiles - width && Math.abs(h - (height[i + width] as number)) >= 2) steep = true;
    if (steep) terrain[i] = TERRAIN.rock;
  }
  // High ground: the top share of the dry land by relief, leaning towards the far margin.
  const dry = dryLevel(params);
  const rockiness = (i: number): number => (state.relief[i] as number) + Math.floor(((frame.uOf[i] as number) * ROCK_MARGIN_LEAN) / frame.across);
  const histogram = new Int32Array(256 + ROCK_MARGIN_LEAN);
  let land = 0;
  for (let i = 0; i < tiles; i++) {
    if (terrain[i] !== TERRAIN.land || (height[i] as number) < dry) continue;
    histogram[rockiness(i)] = (histogram[rockiness(i)] as number) + 1;
    land++;
  }
  const wanted = Math.floor((land * params.terrain.rockPercent) / 100);
  if (wanted === 0) return;
  let threshold = histogram.length;
  for (let sum = 0; threshold > 0 && sum < wanted;) {
    threshold--;
    sum += histogram[threshold] as number;
  }
  for (let i = 0; i < tiles; i++) {
    if (terrain[i] === TERRAIN.land && (height[i] as number) >= dry && rockiness(i) >= threshold) terrain[i] = TERRAIN.rock;
  }
}

function markDunes(state: GenState, params: GeneratorParams, rng: Rng, terrain: Uint8Array): void {
  const { frame } = state;
  const tiles = frame.width * frame.height;
  const beltSalt = rng.u32();
  const grainSalt = rng.u32();
  const both = params.river.banks === "both";
  for (let i = 0; i < tiles; i++) {
    if (terrain[i] !== TERRAIN.land) continue;
    const u = frame.uOf[i] as number;
    const v = frame.vOf[i] as number;
    if (!both && u < (state.riverMin[v] as number)) {
      terrain[i] = TERRAIN.dune;
      continue;
    }
    const belt = params.terrain.duneWidth
      + (((valueNoise1(beltSalt, v, 16) - 128) * params.terrain.duneWobble) >> 7)
      + (((valueNoise2(grainSalt, i % frame.width, Math.floor(i / frame.width), 5) - 128) * 2) >> 7);
    const margin = both ? Math.min(u, frame.across - 1 - u) : frame.across - 1 - u;
    if (margin < belt) terrain[i] = TERRAIN.dune;
  }
}

function markMarsh(state: GenState, params: GeneratorParams, rng: Rng, terrain: Uint8Array): void {
  const { frame, height } = state;
  const tiles = frame.width * frame.height;
  const lowBand = params.lowWaterLevel + 2;
  const taken = new Uint8Array(tiles);
  const spacing = Math.floor((frame.along * DISTANCE_UNIT) / (params.terrain.marshPockets + 1));
  for (let pocket = 0; pocket < params.terrain.marshPockets; pocket++) {
    const apart = chamferDistance(frame.width, frame.height, taken);
    const seeds: number[] = [];
    for (let i = 0; i < tiles; i++) {
      if (terrain[i] !== TERRAIN.floodplain || (height[i] as number) !== params.lowWaterLevel + 1) continue;
      if ((state.riverDistance[i] as number) > 2 * DISTANCE_UNIT) continue;
      if (pocket > 0 && (apart[i] as number) < spacing) continue;
      seeds.push(i);
    }
    if (seeds.length === 0) break;
    const seed = seeds[rng.int(seeds.length)] as number;
    const size = rng.range(params.terrain.marshTiles[0], params.terrain.marshTiles[1]);
    const patch = growPatch(frame, rng, seed, size, (j) => terrain[j] === TERRAIN.floodplain && (height[j] as number) <= lowBand);
    for (const j of patch) {
      terrain[j] = TERRAIN.marsh;
      taken[j] = 1;
    }
  }
}

/** Backwaters: marsh at the outer edge of the plain, each touching dry ground, where a camp can stand. */
function markBackMarsh(state: GenState, params: GeneratorParams, rng: Rng, terrain: Uint8Array): void {
  const spec = params.terrain.backMarsh;
  if (spec === undefined) return;
  const { frame, height } = state;
  const { width } = frame;
  const tiles = width * frame.height;
  const topBand = params.lowWaterLevel + plainBands(params);
  const taken = new Uint8Array(tiles);
  const spacing = Math.floor((frame.along * DISTANCE_UNIT) / (spec.pockets + 1));
  const besideLand = (i: number): boolean => {
    const x = i % width;
    return (i >= width && terrain[i - width] === TERRAIN.land) || (x > 0 && terrain[i - 1] === TERRAIN.land)
      || (x < width - 1 && terrain[i + 1] === TERRAIN.land) || (i < tiles - width && terrain[i + width] === TERRAIN.land);
  };
  for (let pocket = 0; pocket < spec.pockets; pocket++) {
    const apart = chamferDistance(width, frame.height, taken);
    const seeds: number[] = [];
    for (let i = 0; i < tiles; i++) {
      if (terrain[i] !== TERRAIN.floodplain || (height[i] as number) !== topBand || !besideLand(i)) continue;
      if (pocket > 0 && (apart[i] as number) < spacing) continue;
      seeds.push(i);
    }
    if (seeds.length === 0) break;
    const seed = seeds[rng.int(seeds.length)] as number;
    const size = rng.range(spec.tiles[0], spec.tiles[1]);
    for (const j of growPatch(frame, rng, seed, size, (t) => terrain[t] === TERRAIN.floodplain && (height[t] as number) >= topBand - 1)) {
      terrain[j] = TERRAIN.marsh;
      taken[j] = 1;
    }
  }
}

function wetMask(terrain: Uint8Array): Uint8Array {
  const wet = new Uint8Array(terrain.length);
  for (let i = 0; i < terrain.length; i++) {
    if (terrain[i] === TERRAIN.river || terrain[i] === TERRAIN.floodplain || terrain[i] === TERRAIN.marsh) wet[i] = 1;
  }
  return wet;
}

/** Finds the flattest place for the monument rectangle and returns it with its ground level. */
function placeMonument(
  state: GenState, params: GeneratorParams, rng: Rng, terrain: Uint8Array, wetDistance: Uint16Array,
): { rect: MapRect; level: number } | null {
  const spec = params.monument;
  if (spec === null) return null;
  const { frame, height } = state;
  const { width } = frame;
  const dry = dryLevel(params);
  const counts = new Int32Array(256);
  let bestCost = -1;
  const best: { rect: MapRect; level: number }[] = [];
  for (let y = 2; y + spec.h + 2 <= frame.height; y++) {
    for (let x = 2; x + spec.w + 2 <= width; x++) {
      const centre = (y + (spec.h >> 1)) * width + x + (spec.w >> 1);
      const wet = Math.floor((wetDistance[centre] as number) / DISTANCE_UNIT);
      if (wet < spec.wetDistance[0] || wet > spec.wetDistance[1]) continue;
      counts.fill(0);
      let fits = true;
      // One tile of plain land is kept around the rectangle as well.
      for (let ty = y - 1; ty <= y + spec.h && fits; ty++) {
        for (let tx = x - 1; tx <= x + spec.w; tx++) {
          const i = ty * width + tx;
          if (terrain[i] !== TERRAIN.land || (height[i] as number) < dry) {
            fits = false;
            break;
          }
          if (tx >= x && tx < x + spec.w && ty >= y && ty < y + spec.h) counts[height[i] as number] = (counts[height[i] as number] as number) + 1;
        }
      }
      if (!fits) continue;
      let level = 0;
      for (let h = 1; h < 256; h++) if ((counts[h] as number) > (counts[level] as number)) level = h;
      const cost = spec.w * spec.h - (counts[level] as number);
      if (bestCost === -1 || cost < bestCost) {
        bestCost = cost;
        best.length = 0;
      }
      if (cost === bestCost) best.push({ rect: { x, y, w: spec.w, h: spec.h }, level });
    }
  }
  return best.length === 0 ? null : (best[rng.int(best.length)] as { rect: MapRect; level: number });
}

export const stageTerrain: Stage = (state, params, rng) => {
  const terrain = state.terrain.slice();
  markRock(state, params, terrain);
  markDunes(state, params, rng, terrain);
  markMarsh(state, params, rng, terrain);
  markBackMarsh(state, params, rng, terrain);
  const wetDistance = chamferDistance(state.frame.width, state.frame.height, wetMask(terrain));
  const height = state.height.slice();
  const placed = placeMonument(state, params, rng, terrain, wetDistance);
  if (placed !== null) {
    const { rect, level } = placed;
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      for (let x = rect.x; x < rect.x + rect.w; x++) height[y * state.frame.width + x] = level;
    }
  }
  return { ...state, terrain, height, wetDistance, monument: placed === null ? null : placed.rect };
};
