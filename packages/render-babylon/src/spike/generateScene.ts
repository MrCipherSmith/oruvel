// Seeded, deterministic generator of the S1 scene description (M0-17). Pure TypeScript: no
// engine, no DOM, no Node API, no wall clock, no Math.random. All shapes, numbers and colours
// here are this project's own grey-box stand-ins.

import { countTriangles } from "./primitives.js";
import {
  SPIKE_SCENE_FORMAT,
  SPIKE_SCENE_VERSION,
  type BuildingMeshDescription,
  type CameraDescription,
  type FigureDescription,
  type MeshPart,
  type SpikeSceneDescription,
  type Vec3,
  type WalkerPath,
} from "./sceneDescription.js";

export interface SpikeSceneOptions {
  readonly name: string;
  readonly seed: number;
  readonly buildings: number;
  readonly walkers: number;
}

/** The S1 contract scene. */
export const BASE_SCENE: SpikeSceneOptions = { name: "base", seed: 61_237, buildings: 1000, walkers: 300 };
/** Headroom scene: twice the instances on the same terrain. */
export const STRESS_SCENE: SpikeSceneOptions = { name: "stress", seed: 61_237, buildings: 2000, walkers: 600 };

const SIZE = 160;
const CHUNK = 32;
const HEIGHT_STEP = 0.25;
const TERRACE = 4; // height integer of the town terrace (1.0 world unit)
const STREET = 8; // one street every 8 tiles
const STREET_WIDTH = 2; // tiles
const MESH_COUNT = 20;

// Stand-in palette in the direction of the art notes: sun-dried brick, lime wash, pale stone,
// river blues, floodplain green, dune ochre, and a few meaning-carrying accents.
const COLOR = {
  brickLight: "#d9b98a",
  brickMid: "#c49a6c",
  brickDark: "#a67c52",
  limeWash: "#efe6d2",
  chalk: "#e2d6bc",
  granite: "#b79c98",
  wood: "#8a5a3a",
  reed: "#c9b46a",
  linen: "#e8dcc0",
  shade: "#5b4330",
  clay: "#b9825a",
  turquoise: "#2fb5a8",
  saffron: "#e8a628",
  madder: "#b8402f",
  indigo: "#3d4c8f",
  gold: "#d8b23c",
  copperGreen: "#4f9a7a",
} as const;

const WALL_COLORS = [COLOR.brickLight, COLOR.brickMid, COLOR.brickDark, COLOR.limeWash, COLOR.chalk] as const;
const ACCENTS = [COLOR.turquoise, COLOR.saffron, COLOR.madder, COLOR.indigo, COLOR.gold, COLOR.copperGreen] as const;

const KIND = { riverbed: 0, silt: 1, floodplain: 2, crop: 3, earth: 4, road: 5, dune: 6, rock: 7 } as const;
const KIND_NAMES = ["riverbed", "silt", "floodplain", "crop", "earth", "road", "dune", "rock"] as const;
const KIND_COLORS = ["#6f6248", "#9a8558", "#7fa35a", "#d6b74a", "#cfae80", "#e3d0aa", "#d8b06a", "#8a6a4c"] as const;

/** Small seeded generator (32-bit state). Returns values in [0, 1). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) {
    throw new Error("pick: empty list");
  }
  return item;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function v3(x: number, y: number, z: number): Vec3 {
  return [round3(x), round3(y), round3(z)];
}

// ---------------------------------------------------------------------------------------------
// Terrain

function riverCentre(gy: number): number {
  return 80 + 13 * Math.sin((gy * 2 * Math.PI) / 118 + 0.6) + 5 * Math.sin((gy * 2 * Math.PI) / 47 + 2.1);
}

function hashNoise(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 362437);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Bilinear value noise with a cell of `cell` tiles. */
function valueNoise(x: number, y: number, cell: number, seed: number): number {
  const fx = x / cell;
  const fy = y / cell;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hashNoise(ix, iy, seed);
  const b = hashNoise(ix + 1, iy, seed);
  const c = hashNoise(ix, iy + 1, seed);
  const d = hashNoise(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function ramp(d: number, from: number, to: number, low: number, high: number): number {
  const t = Math.min(1, Math.max(0, (d - from) / (to - from)));
  return low + (high - low) * t;
}

function cornerHeight(gx: number, gy: number, seed: number): number {
  const d = Math.abs(gx - riverCentre(gy));
  let h: number;
  if (d <= 4.5) {
    h = -4;
  } else if (d < 7) {
    h = ramp(d, 4.5, 7, -4, 1);
  } else if (d < 11) {
    h = 1;
  } else if (d < 15) {
    h = 2;
  } else if (d < 17) {
    h = ramp(d, 15, 17, 2, TERRACE);
  } else {
    h = TERRACE;
  }
  const edge = Math.min(gx, gy, SIZE - gx, SIZE - gy);
  if (edge < 12 && d >= 17) {
    const rise = (12 - edge) / 12;
    h += rise * (2 + 9 * valueNoise(gx, gy, 9, seed));
  }
  return Math.round(h);
}

interface Terrain {
  readonly heights: number[];
  readonly kinds: number[];
  /** True where a tile is flat town ground at terrace height (buildable or road). */
  readonly town: boolean[];
}

function makeTerrain(seed: number): Terrain {
  const side = SIZE + 1;
  const heights: number[] = new Array<number>(side * side).fill(0);
  for (let gy = 0; gy < side; gy++) {
    for (let gx = 0; gx < side; gx++) {
      heights[gy * side + gx] = cornerHeight(gx, gy, seed);
    }
  }
  const kinds: number[] = new Array<number>(SIZE * SIZE).fill(0);
  const town: boolean[] = new Array<boolean>(SIZE * SIZE).fill(false);
  for (let gy = 0; gy < SIZE; gy++) {
    for (let gx = 0; gx < SIZE; gx++) {
      const h00 = heights[gy * side + gx] ?? 0;
      const h10 = heights[gy * side + gx + 1] ?? 0;
      const h01 = heights[(gy + 1) * side + gx] ?? 0;
      const h11 = heights[(gy + 1) * side + gx + 1] ?? 0;
      const low = Math.min(h00, h10, h01, h11);
      const high = Math.max(h00, h10, h01, h11);
      const d = Math.abs(gx + 0.5 - riverCentre(gy + 0.5));
      let kind: number;
      if (high <= -2) {
        kind = KIND.riverbed;
      } else if (low < 1) {
        kind = KIND.silt;
      } else if (high <= 2) {
        const field = (Math.floor(gx / 6) + Math.floor(gy / 5)) % 3 === 0 && d > 8 && d < 14;
        kind = field ? KIND.crop : KIND.floodplain;
      } else if (low > TERRACE + 6) {
        kind = KIND.rock;
      } else if (high > TERRACE) {
        kind = KIND.dune;
      } else {
        kind = KIND.earth;
      }
      const flatTown = low === TERRACE && high === TERRACE && d >= 18;
      if (flatTown && (gx % STREET < STREET_WIDTH || gy % STREET < STREET_WIDTH)) {
        kind = KIND.road;
      }
      kinds[gy * SIZE + gx] = kind;
      town[gy * SIZE + gx] = flatTown;
    }
  }
  return { heights, kinds, town };
}

// ---------------------------------------------------------------------------------------------
// Building meshes (grey-box stand-ins, 300 to 1,200 triangles each)

const FOOTPRINTS = [1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3] as const;
const FEATURES = ["domes", "chimney", "awning", "mast", "upper"] as const;

function box(parts: MeshPart[], center: Vec3, size: Vec3, color: string, topScale = 1): void {
  parts.push(topScale === 1 ? { shape: "box", center, size, color } : { shape: "box", center, size, topScale: round3(topScale), color });
}

function cylinder(parts: MeshPart[], base: Vec3, sides: number, bottomRadius: number, topRadius: number, height: number, color: string): void {
  parts.push({ shape: "cylinder", base, sides, bottomRadius: round3(bottomRadius), topRadius: round3(topRadius), height: round3(height), color });
}

function dome(parts: MeshPart[], x: number, y: number, z: number, radius: number, color: string): void {
  cylinder(parts, v3(x, y, z), 10, radius, radius * 0.87, radius * 0.42, color);
  cylinder(parts, v3(x, y + radius * 0.42, z), 10, radius * 0.87, radius * 0.5, radius * 0.36, color);
  cylinder(parts, v3(x, y + radius * 0.78, z), 10, radius * 0.5, 0, radius * 0.22, color);
}

function jar(parts: MeshPart[], x: number, y: number, z: number, radius: number, color: string): void {
  cylinder(parts, v3(x, y, z), 8, radius * 0.7, radius, radius * 1.1, color);
  cylinder(parts, v3(x, y + radius * 1.1, z), 8, radius, radius * 0.55, radius * 0.8, color);
}

function makeBuildingMesh(index: number, random: () => number): BuildingMeshDescription {
  const footprint = FOOTPRINTS[index] ?? 1;
  const feature = FEATURES[index % FEATURES.length] ?? "upper";
  const parts: MeshPart[] = [];
  const half = footprint / 2 - 0.1;
  const wall = pick(random, WALL_COLORS);
  const trim = pick(random, [COLOR.brickDark, COLOR.granite, COLOR.chalk] as const);
  const accent = ACCENTS[index % ACCENTS.length] ?? COLOR.saffron;
  const plinth = 0.08;
  const frontYard = feature === "awning" ? 0.32 * footprint : 0;
  const depth = 2 * half - frontYard;
  const bodyZ = frontYard / 2;
  const bodyHeight = 0.5 + 0.28 * footprint + random() * 0.3;
  const taper = 0.9;
  const roofY = plinth + bodyHeight;
  const roofHalfX = half * taper;
  const roofHalfZ = (depth / 2) * taper;

  box(parts, v3(0, plinth / 2, 0), v3(2 * half + 0.12, plinth, 2 * half + 0.12), trim);
  box(parts, v3(0, plinth + bodyHeight / 2, bodyZ), v3(2 * half, bodyHeight, depth), wall, taper);
  // Low parapet around the flat roof.
  const rail = 0.07;
  const railHeight = 0.12;
  box(parts, v3(0, roofY + railHeight / 2, bodyZ - roofHalfZ + rail / 2), v3(2 * roofHalfX, railHeight, rail), wall);
  box(parts, v3(0, roofY + railHeight / 2, bodyZ + roofHalfZ - rail / 2), v3(2 * roofHalfX, railHeight, rail), wall);
  box(parts, v3(-roofHalfX + rail / 2, roofY + railHeight / 2, bodyZ), v3(rail, railHeight, 2 * roofHalfZ - 2 * rail), wall);
  box(parts, v3(roofHalfX - rail / 2, roofY + railHeight / 2, bodyZ), v3(rail, railHeight, 2 * roofHalfZ - 2 * rail), wall);
  // Deep-set doorway on the south face and a painted band.
  const doorHeight = Math.min(0.42, bodyHeight * 0.6);
  box(parts, v3(0, plinth + doorHeight / 2, bodyZ - depth / 2 + 0.03), v3(0.2, doorHeight, 0.1), COLOR.shade);
  box(parts, v3(0, roofY - 0.1, bodyZ), v3(2 * half * 0.925, 0.06, depth * 0.925), accent);

  if (feature === "domes") {
    const count = footprint === 1 ? 1 : footprint + 1;
    const radius = Math.min(roofHalfX / count, roofHalfZ) * 0.8;
    for (let i = 0; i < count; i++) {
      const x = -roofHalfX + (roofHalfX * 2 * (i + 0.5)) / count;
      dome(parts, x, roofY, bodyZ + roofHalfZ * 0.25, radius, COLOR.limeWash);
    }
  } else if (feature === "chimney") {
    const x = roofHalfX * 0.5;
    const z = bodyZ + roofHalfZ * 0.4;
    cylinder(parts, v3(x, roofY, z), 8, 0.16, 0.11, 0.55 + 0.15 * footprint, COLOR.brickDark);
    cylinder(parts, v3(x, roofY + 0.55 + 0.15 * footprint, z), 8, 0.14, 0.14, 0.05, COLOR.shade);
    // Timber frame beside it.
    box(parts, v3(-roofHalfX * 0.45, roofY + 0.2, bodyZ - roofHalfZ * 0.3), v3(0.05, 0.4, 0.05), COLOR.wood);
    box(parts, v3(-roofHalfX * 0.45, roofY + 0.2, bodyZ + roofHalfZ * 0.3), v3(0.05, 0.4, 0.05), COLOR.wood);
    box(parts, v3(-roofHalfX * 0.45, roofY + 0.42, bodyZ), v3(0.05, 0.05, roofHalfZ * 0.6 + 0.1), COLOR.wood);
  } else if (feature === "awning") {
    const z0 = -half + 0.06;
    const z1 = bodyZ - depth / 2;
    const awningHeight = plinth + doorHeight + 0.12;
    box(parts, v3(0, awningHeight, (z0 + z1) / 2), v3(2 * half * 0.9, 0.04, z1 - z0 + 0.06), accent);
    for (const x of [-half * 0.82, half * 0.82]) {
      cylinder(parts, v3(x, plinth, z0 + 0.04), 6, 0.03, 0.03, awningHeight - plinth, COLOR.wood);
    }
    for (let i = 0; i < footprint + 1; i++) {
      const x = -half * 0.6 + (half * 1.2 * i) / Math.max(1, footprint);
      jar(parts, x, plinth, z0 + 0.22, 0.07, COLOR.clay);
    }
  } else if (feature === "mast") {
    const mastHeight = 1.1 + 0.3 * footprint;
    cylinder(parts, v3(0, roofY, bodyZ), 8, 0.05, 0.035, mastHeight, COLOR.wood);
    box(parts, v3(0, roofY + mastHeight - 0.14, bodyZ + 0.02), v3(0.3, 0.2, 0.03), accent);
    cylinder(parts, v3(0, roofY + mastHeight, bodyZ), 8, 0.07, 0, 0.12, COLOR.gold);
    cylinder(parts, v3(0, roofY, bodyZ), 10, 0.2, 0.16, 0.08, COLOR.chalk);
  } else {
    const upperHeight = 0.38 + random() * 0.2;
    const ux = roofHalfX * 0.5;
    const uz = roofHalfZ * 0.5;
    box(parts, v3(ux * 0.7, roofY + upperHeight / 2, bodyZ + uz * 0.7), v3(2 * ux, upperHeight, 2 * uz), wall, 0.92);
    box(parts, v3(ux * 0.7, roofY + upperHeight + 0.03, bodyZ + uz * 0.7), v3(2 * ux * 0.95, 0.06, 2 * uz * 0.95), trim);
    // Outside stair on the west side.
    for (let i = 0; i < 5; i++) {
      const stepHeight = (bodyHeight * (i + 1)) / 5;
      box(parts, v3(-half + 0.01, plinth + stepHeight / 2, bodyZ - depth / 2 + 0.2 + i * 0.11), v3(0.12, stepHeight, 0.11), trim);
    }
  }

  // Detail until the triangle target is met: parapet blocks first, then roof jars.
  const target = footprint === 1 ? 300 + random() * 140 : footprint === 2 ? 450 + random() * 330 : 800 + random() * 300;
  const pads: Array<() => void> = [];
  const spacing = 0.16;
  const along = Math.floor((2 * roofHalfX) / spacing);
  for (let i = 0; i < along; i++) {
    const x = -roofHalfX + spacing * (i + 0.5) + (2 * roofHalfX - along * spacing) / 2;
    for (const z of [bodyZ - roofHalfZ + rail / 2, bodyZ + roofHalfZ - rail / 2]) {
      pads.push(() => {
        box(parts, v3(x, roofY + railHeight + 0.03, z), v3(0.08, 0.06, rail), wall);
      });
    }
  }
  const columns = Math.max(1, Math.floor((2 * roofHalfX - 0.2) / 0.2));
  const rows = Math.max(1, Math.floor((roofHalfZ - 0.1) / 0.2));
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = -roofHalfX + 0.2 + column * 0.2;
      const z = bodyZ - roofHalfZ + 0.2 + row * 0.2;
      pads.push(() => {
        jar(parts, x, roofY, z, 0.055, (row + column) % 3 === 0 ? COLOR.reed : COLOR.clay);
      });
    }
  }
  for (const pad of pads) {
    if (countTriangles(parts) >= target) {
      break;
    }
    pad();
  }
  const triangles = countTriangles(parts);
  if (triangles < 300 || triangles > 1200) {
    throw new Error(`Building mesh ${index} has ${triangles} triangles; the S1 scene needs 300 to 1,200.`);
  }
  return { name: `standin-${String(index).padStart(2, "0")}-${feature}-${footprint}x${footprint}`, footprint, triangles, parts };
}

// ---------------------------------------------------------------------------------------------
// Town layout

interface Lot {
  readonly gx: number;
  readonly gy: number;
  readonly footprint: number;
  readonly distance: number;
}

/** `plaza` is the south-west tile of one block that stays empty (the walker check row stands there). */
function makeLots(town: readonly boolean[], random: () => number, plaza: { gx: number; gy: number }): Lot[] {
  const taken: boolean[] = new Array<boolean>(SIZE * SIZE).fill(false);
  for (let y = plaza.gy; y < plaza.gy + STREET; y++) {
    for (let x = plaza.gx; x < plaza.gx + STREET; x++) {
      taken[y * SIZE + x] = true;
    }
  }
  const free = (gx: number, gy: number, footprint: number): boolean => {
    for (let y = gy; y < gy + footprint; y++) {
      for (let x = gx; x < gx + footprint; x++) {
        if (x >= SIZE || y >= SIZE || x % STREET < STREET_WIDTH || y % STREET < STREET_WIDTH) {
          return false;
        }
        if (town[y * SIZE + x] !== true || taken[y * SIZE + x] === true) {
          return false;
        }
      }
    }
    return true;
  };
  const lots: Lot[] = [];
  for (let gy = 1; gy < SIZE; gy++) {
    for (let gx = 1; gx < SIZE; gx++) {
      if (!free(gx, gy, 1)) {
        continue;
      }
      const roll = random();
      if (roll < 0.04) {
        taken[gy * SIZE + gx] = true; // an empty yard
        continue;
      }
      let footprint = roll < 0.16 ? 3 : roll < 0.7 ? 2 : 1;
      while (footprint > 1 && !free(gx, gy, footprint)) {
        footprint--;
      }
      for (let y = gy; y < gy + footprint; y++) {
        for (let x = gx; x < gx + footprint; x++) {
          taken[y * SIZE + x] = true;
        }
      }
      const cx = gx + footprint / 2 - SIZE / 2;
      const cy = gy + footprint / 2 - SIZE / 2;
      lots.push({ gx, gy, footprint, distance: cx * cx + cy * cy });
    }
  }
  // Nearest to the map centre first; ties keep scan order (stable sort).
  return lots.sort((a, b) => a.distance - b.distance);
}

interface StreetLoop {
  readonly points: number[];
  readonly distance: number;
  /** South-west tile of the block the loop goes around (street tiles included). */
  readonly gx: number;
  readonly gy: number;
}

function makeWalkerLoops(kinds: readonly number[]): StreetLoop[] {
  const road = (gx: number, gy: number): boolean => gx >= 0 && gy >= 0 && gx < SIZE && gy < SIZE && kinds[gy * SIZE + gx] === KIND.road;
  const loops: StreetLoop[] = [];
  for (let by = 0; by + STREET < SIZE; by += STREET) {
    for (let bx = 0; bx + STREET < SIZE; bx += STREET) {
      // The loop runs along the middle of the streets around one block.
      let complete = true;
      for (let i = 0; i < STREET + STREET_WIDTH && complete; i++) {
        for (let w = 0; w < STREET_WIDTH && complete; w++) {
          complete = road(bx + i, by + w) && road(bx + i, by + STREET + w) && road(bx + w, by + i) && road(bx + STREET + w, by + i);
        }
      }
      if (!complete) {
        continue;
      }
      const x0 = bx + STREET_WIDTH / 2;
      const y0 = by + STREET_WIDTH / 2;
      const x1 = x0 + STREET;
      const y1 = y0 + STREET;
      const cx = bx + STREET / 2 - SIZE / 2;
      const cy = by + STREET / 2 - SIZE / 2;
      loops.push({ points: [x0, y0, x1, y0, x1, y1, x0, y1], distance: cx * cx + cy * cy, gx: bx, gy: by });
    }
  }
  return loops.sort((a, b) => a.distance - b.distance);
}

// ---------------------------------------------------------------------------------------------
// Stand-in walker figure: 9 bones, 12 rigid boxes (144 triangles), 2 clips

/** The stand-in walker figure; the game view draws the simulation's walkers with it as well. */
export function standInFigure(): FigureDescription {
  return makeFigure();
}

function makeFigure(): FigureDescription {
  return {
    name: "standin-figure-v0",
    // The figure is 1.025 units tall: 0.44 gives the style guide's walker height of 0.45 tiles.
    scale: 0.44,
    bones: [
      { name: "hips", parent: -1, pivot: [0, 0.5, 0] },
      { name: "chest", parent: 0, pivot: [0, 0.6, 0] },
      { name: "head", parent: 1, pivot: [0, 0.84, 0] },
      { name: "arm.l", parent: 1, pivot: [-0.17, 0.8, 0] },
      { name: "arm.r", parent: 1, pivot: [0.17, 0.8, 0] },
      { name: "thigh.l", parent: 0, pivot: [-0.07, 0.5, 0] },
      { name: "thigh.r", parent: 0, pivot: [0.07, 0.5, 0] },
      { name: "shin.l", parent: 5, pivot: [-0.07, 0.27, 0] },
      { name: "shin.r", parent: 6, pivot: [0.07, 0.27, 0] },
    ],
    parts: [
      { bone: 0, center: [0, 0.47, 0], size: [0.24, 0.16, 0.14], color: COLOR.linen },
      { bone: 1, center: [0, 0.69, 0], size: [0.28, 0.28, 0.15], color: "tint" },
      { bone: 2, center: [0, 0.91, 0], size: [0.15, 0.15, 0.15], color: COLOR.clay },
      { bone: 2, center: [0, 1.0, 0], size: [0.18, 0.05, 0.18], color: "tint" },
      { bone: 3, center: [-0.17, 0.66, 0], size: [0.07, 0.32, 0.08], color: COLOR.clay },
      { bone: 4, center: [0.17, 0.66, 0], size: [0.07, 0.32, 0.08], color: COLOR.clay },
      { bone: 5, center: [-0.07, 0.385, 0], size: [0.1, 0.25, 0.11], color: COLOR.linen },
      { bone: 6, center: [0.07, 0.385, 0], size: [0.1, 0.25, 0.11], color: COLOR.linen },
      { bone: 7, center: [-0.07, 0.15, 0], size: [0.08, 0.26, 0.09], color: COLOR.clay },
      { bone: 8, center: [0.07, 0.15, 0], size: [0.08, 0.26, 0.09], color: COLOR.clay },
      { bone: 7, center: [-0.07, 0.02, 0.03], size: [0.09, 0.04, 0.16], color: COLOR.wood },
      { bone: 8, center: [0.07, 0.02, 0.03], size: [0.09, 0.04, 0.16], color: COLOR.wood },
    ],
    clips: [
      {
        name: "walk",
        frames: 24,
        framesPerSecond: 24,
        tracks: [
          { bone: 5, channel: "rx", amplitude: 34, offset: 0, phase: 0, cycles: 1 },
          { bone: 6, channel: "rx", amplitude: 34, offset: 0, phase: 0.5, cycles: 1 },
          { bone: 7, channel: "rx", amplitude: 24, offset: 24, phase: 0.2, cycles: 1 },
          { bone: 8, channel: "rx", amplitude: 24, offset: 24, phase: 0.7, cycles: 1 },
          { bone: 3, channel: "rx", amplitude: 30, offset: 0, phase: 0.5, cycles: 1 },
          { bone: 4, channel: "rx", amplitude: 30, offset: 0, phase: 0, cycles: 1 },
          { bone: 0, channel: "ty", amplitude: 0.018, offset: 0, phase: 0, cycles: 2 },
          { bone: 1, channel: "ry", amplitude: 7, offset: 0, phase: 0, cycles: 1 },
          { bone: 2, channel: "ry", amplitude: 5, offset: 0, phase: 0.5, cycles: 1 },
        ],
      },
      {
        name: "carry",
        frames: 32,
        framesPerSecond: 24,
        tracks: [
          { bone: 5, channel: "rx", amplitude: 22, offset: 0, phase: 0, cycles: 1 },
          { bone: 6, channel: "rx", amplitude: 22, offset: 0, phase: 0.5, cycles: 1 },
          { bone: 7, channel: "rx", amplitude: 16, offset: 18, phase: 0.2, cycles: 1 },
          { bone: 8, channel: "rx", amplitude: 16, offset: 18, phase: 0.7, cycles: 1 },
          { bone: 3, channel: "rx", amplitude: 5, offset: -168, phase: 0, cycles: 2 },
          { bone: 4, channel: "rx", amplitude: 5, offset: -168, phase: 0.5, cycles: 2 },
          { bone: 3, channel: "rz", amplitude: 0, offset: -8, phase: 0, cycles: 1 },
          { bone: 4, channel: "rz", amplitude: 0, offset: 8, phase: 0, cycles: 1 },
          { bone: 0, channel: "ty", amplitude: 0.012, offset: 0, phase: 0, cycles: 2 },
          { bone: 1, channel: "rz", amplitude: 4, offset: 0, phase: 0, cycles: 1 },
        ],
      },
    ],
    tints: [COLOR.turquoise, COLOR.saffron, COLOR.madder, COLOR.indigo, COLOR.limeWash, COLOR.copperGreen],
  };
}

// ---------------------------------------------------------------------------------------------
// Camera: fixed tilt, four headings, four zoom steps and the scripted 60 s path

function makeCamera(checkGx: number, checkGy: number): CameraDescription {
  const zoomSteps = [9, 14, 22, 36] as const;
  const [near, mid, far, widest] = zoomSteps;
  return {
    tiltDeg: 56,
    headingsDeg: [45, 135, 225, 315],
    zoomSteps,
    shot: { gx: 100, gy: 84, zoom: 12, headingDeg: 315 },
    check: { gx: checkGx, gy: checkGy, zoom: 3.2, headingDeg: 315 },
    path: {
      durationSeconds: 60,
      keys: [
        // Pan, three zoom steps and four 90-degree turns, ending in the starting pose.
        { t: 0, gx: 80, gy: 80, zoom: far, headingDeg: 45 },
        { t: 7, gx: 104, gy: 110, zoom: far, headingDeg: 45 },
        { t: 11, gx: 104, gy: 110, zoom: mid, headingDeg: 45 },
        { t: 14, gx: 104, gy: 110, zoom: mid, headingDeg: 135 },
        { t: 22, gx: 112, gy: 62, zoom: mid, headingDeg: 135 },
        { t: 26, gx: 112, gy: 62, zoom: near, headingDeg: 135 },
        { t: 29, gx: 112, gy: 62, zoom: near, headingDeg: 225 },
        { t: 36, gx: 84, gy: 48, zoom: near, headingDeg: 225 },
        { t: 41, gx: 56, gy: 60, zoom: widest, headingDeg: 225 },
        { t: 44, gx: 56, gy: 60, zoom: widest, headingDeg: 315 },
        { t: 51, gx: 52, gy: 104, zoom: widest, headingDeg: 315 },
        { t: 54, gx: 52, gy: 104, zoom: far, headingDeg: 405 },
        { t: 60, gx: 80, gy: 80, zoom: far, headingDeg: 405 },
      ],
    },
  };
}

// ---------------------------------------------------------------------------------------------

export function generateSpikeScene(options: SpikeSceneOptions): SpikeSceneDescription {
  // Independent streams, so that the stress scene keeps the base scene's terrain, meshes and
  // first lots, and only adds instances.
  const meshRandom = createRandom(options.seed ^ 0x51a7);
  const lotRandom = createRandom(options.seed ^ 0x10f5);
  const pickRandom = createRandom(options.seed ^ 0x7e11);
  const walkerRandom = createRandom(options.seed ^ 0x3a1c);

  const terrain = makeTerrain(options.seed);
  const buildingMeshes: BuildingMeshDescription[] = [];
  for (let i = 0; i < MESH_COUNT; i++) {
    buildingMeshes.push(makeBuildingMesh(i, meshRandom));
  }
  const meshesByFootprint = [1, 2, 3].map((footprint) =>
    buildingMeshes.map((mesh, index) => ({ mesh, index })).filter((entry) => entry.mesh.footprint === footprint).map((entry) => entry.index),
  );

  const loops = makeWalkerLoops(terrain.kinds);
  const plaza = loops[0];
  if (!plaza) {
    throw new Error("No street loop found.");
  }
  const lots = makeLots(terrain.town, lotRandom, plaza);
  if (options.buildings > lots.length) {
    throw new Error(`Only ${lots.length} lots for ${options.buildings} buildings.`);
  }
  const mesh: number[] = [];
  const gx: number[] = [];
  const gy: number[] = [];
  const turns: number[] = [];
  const height: number[] = [];
  for (let i = 0; i < options.buildings; i++) {
    const lot = lots[i];
    if (!lot) {
      break;
    }
    mesh.push(pick(pickRandom, meshesByFootprint[lot.footprint - 1] ?? []));
    gx.push(lot.gx);
    gy.push(lot.gy);
    turns.push(Math.floor(pickRandom() * 4));
    height.push(TERRACE * HEIGHT_STEP);
  }

  const figure = makeFigure();
  const loopCount = Math.ceil(options.walkers / 5);
  if (loops.length < loopCount) {
    throw new Error(`Only ${loops.length} street loops for ${loopCount} walker paths.`);
  }
  const paths: WalkerPath[] = [];
  for (let i = 0; i < loopCount; i++) {
    const loop = loops[i];
    if (!loop) {
      break;
    }
    const points = loop.points;
    // Every second loop runs the other way round.
    const ordered = i % 2 === 0 ? points : [points[6], points[7], points[4], points[5], points[2], points[3], points[0], points[1]];
    paths.push({ points: ordered.map((value) => value ?? 0), height: TERRACE * HEIGHT_STEP });
  }
  // The check row stands in the middle of the empty block (the plaza).
  const checkRow = {
    gx: plaza.gx + STREET_WIDTH + (STREET - STREET_WIDTH) / 2,
    gy: plaza.gy + STREET_WIDTH + (STREET - STREET_WIDTH) / 2,
    height: TERRACE * HEIGHT_STEP,
    spacing: 0.6,
    count: 16,
    scale: 2,
  };
  const path: number[] = [];
  const start: number[] = [];
  const speed: number[] = [];
  const clip: number[] = [];
  const frameOffset: number[] = [];
  const tint: number[] = [];
  for (let i = 0; i < options.walkers; i++) {
    const clipIndex = walkerRandom() < 0.4 ? 1 : 0;
    const frames = figure.clips[clipIndex]?.frames ?? 1;
    path.push(i % loopCount);
    start.push(round3(walkerRandom() * 4 * STREET));
    speed.push(round3(clipIndex === 1 ? 0.45 + walkerRandom() * 0.2 : 0.65 + walkerRandom() * 0.35));
    clip.push(clipIndex);
    frameOffset.push(Math.floor(walkerRandom() * frames));
    tint.push(Math.floor(walkerRandom() * figure.tints.length));
  }

  return {
    format: SPIKE_SCENE_FORMAT,
    version: SPIKE_SCENE_VERSION,
    name: options.name,
    seed: options.seed,
    terrain: {
      size: SIZE,
      chunkSize: CHUNK,
      heightStep: HEIGHT_STEP,
      heights: terrain.heights,
      kinds: terrain.kinds,
      kindNames: KIND_NAMES,
      kindColors: KIND_COLORS,
    },
    water: {
      baseLevel: 0.22,
      amplitude: 0.36,
      periodSeconds: 60,
      shallowColor: "#6fb3c4",
      deepColor: "#2f7f9c",
      siltColor: "#8f7a4e",
      foamColor: "#eef1e6",
    },
    sun: {
      direction: [-0.45, -1, 0.3],
      color: "#fff1d6",
      intensity: 1.05,
      skyColor: "#dfe9f2",
      groundColor: "#8f7a62",
      ambientIntensity: 0.62,
    },
    buildingMeshes,
    buildings: { count: mesh.length, mesh, gx, gy, turns, height },
    figure,
    walkers: { count: options.walkers, paths, path, start, speed, clip, frameOffset, tint, checkRow },
    camera: makeCamera(checkRow.gx, checkRow.gy),
  };
}

/** Canonical file text: stable key order, one line, trailing newline. */
export function serializeSpikeScene(scene: SpikeSceneDescription): string {
  return `${JSON.stringify(scene)}\n`;
}
