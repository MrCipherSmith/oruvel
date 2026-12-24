// What stands where in the living valley of the title: the ground with its river, the town on
// the right bank, the fields, the palms and the reeds. Plain data, made once at the start from
// one seed; `valleyScene.ts` and `paintedValley.ts` draw it. One unit is one tile of the game; -z is away.

import { clamp, layered, noise, seeded, smooth } from "./paletteColours";

/** The middle of the river from the horizon to the viewer: x, z, half its width. */
const RIVER: readonly (readonly [number, number, number])[] = [
  [3, -150, 5], [5, -96, 4], [-7, -62, 3.4], [2.5, -39, 2.9], [-3.2, -23, 2.8], [1.2, -10, 3.4], [3.2, 2, 5.4], [1, 14, 8], [-2, 34, 11],
];

/** The town's terraces: from which distance to the river, how high. */
const TERRACES: readonly (readonly [number, number])[] = [[2.8, 0.5], [5.6, 1.2], [8.6, 2.0], [11.8, 2.9]];
export const TOWN = { x0: 6, x1: 27, z0: -23, z1: -3 } as const;

interface Reach {
  readonly x: number;
  readonly half: number;
}

/** The ground asks for the same rows of the river again and again. */
const reaches = new Map<number, Reach>();

function riverAt(z: number): Reach {
  let reach = reaches.get(z);
  if (reach === undefined) {
    reach = reachAt(z);
    reaches.set(z, reach);
  }
  return reach;
}

function reachAt(z: number): Reach {
  for (let i = 1; i < RIVER.length; i++) {
    const [x0, z0, w0] = RIVER[i - 1] ?? [0, 0, 1];
    const [x1, z1, w1] = RIVER[i] ?? [0, 0, 1];
    if (z <= z1 || i === RIVER.length - 1) {
      const t = smooth(0, 1, (z - z0) / (z1 - z0));
      return { x: x0 + (x1 - x0) * t, half: w0 + (w1 - w0) * t };
    }
  }
  return { x: 0, half: 1 };
}

/** Distance from the water's edge: under 0 in the river, positive on both banks. */
export function fromWater(x: number, z: number): number {
  const river = riverAt(z);
  const slope = (riverAt(z + 0.5).x - riverAt(z - 0.5).x) / 1;
  return (Math.abs(x - river.x) - river.half) / Math.hypot(1, slope) + (noise(x * 0.9, z * 0.9) - 0.5) * 0.5;
}

const onRight = (x: number, z: number): boolean => x > riverAt(z).x;

function townShare(x: number, z: number): number {
  if (!onRight(x, z)) return 0;
  return smooth(TOWN.z0 - 2.5, TOWN.z0, z) * smooth(TOWN.z1 + 2.5, TOWN.z1, z);
}

/** Height of the ground, and how much of it is bare rock. */
export function groundAt(x: number, z: number): { readonly y: number; readonly edge: number; readonly rock: number } {
  const edge = fromWater(x, z);
  if (edge < 0) return { y: Math.max(-0.9, edge * 0.5), edge, rock: 0 };
  let y = 0.3 * smooth(0, 1.1, edge) + 0.05 * noise(x * 0.5, z * 0.5);
  y += smooth(9, 30, edge) * (0.5 + 1.5 * layered(x * 0.06, z * 0.06));
  const town = townShare(x, z);
  if (town > 0) {
    let step = 0.3;
    for (const [from, height] of TERRACES) if (edge > from) step = height + 0.3;
    y += (step - y) * town;
  }
  // The near bank at the viewer's left: a dark rise that carries the menu.
  if (!onRight(x, z)) y += smooth(2, 9, z) * smooth(0.2, 6, edge) * 1.5;
  // Table lands behind everything: steps of rock with flat tops.
  const away = smooth(26, 44, edge + Math.max(0, -z - 70) * 0.35);
  let rock = 0;
  if (away > 0) {
    const mass = layered(x * 0.022 + 9, z * 0.022 + 4) + (noise(x * 0.16, z * 0.16) - 0.5) * 0.10;
    const tall = smooth(0.40, 0.44, mass) * 5.2 + smooth(0.53, 0.56, mass) * 4.6 + smooth(0.64, 0.665, mass) * 4;
    y += tall * away;
    rock = clamp(tall * away * 0.6, 0, 1);
  }
  return { y, edge, rock };
}

/** Model file, x, y, z, size, turn in radians, light in the doorways, sway. */
export interface Placed {
  readonly model: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  readonly turn: number;
  readonly light: number;
  readonly sway: number;
}

/** A walker of the title: one of `titlePeople.ts`, a single person or a family. */
export interface Walk {
  readonly walker: string;
  /** Where on the round they are when the picture begins, 0 up to 1. */
  readonly offset: number;
  /** They leave: along the bank and out of the picture, without turning back. */
  readonly away?: boolean;
}

/**
 * Which valley is drawn: the one of the title, in the first hour of a day; or the evening after
 * a town was left, for its last screen (docs/planning/town-lost.md).
 */
export type ValleyHour = "morning" | "leftEvening";

/** Somebody's place on the round, and how far they have come since the picture began. */
export interface Step extends Omit<Placed, "model"> {
  /** In heights of an adult, to be laid over the stride of their steps. */
  readonly way: number;
}

/** Height of an adult: the kit's walker, a little larger so that people are seen beside the houses. */
const PERSON = 0.52;
/** Tiles a second: a little over one loop of two steps with a load. Everybody keeps this pace, so nobody walks through anybody. */
const PACE = 0.3;
/** The round on the quay: away along the water, back along the houses. From z, to z, and how far from the river's curve each way lies; the quay is level there, and no palm and no rock stands on it. */
const ROUND = { near: -5.4, far: -11.4, water: 1.25, houses: 2.1 } as const;
const ROUND_STEP = 0.1;

interface Round {
  readonly length: number;
  /** x and z of a place on the round; any distance, also under 0 and beyond the length. */
  at(distance: number): readonly [number, number];
}

function makeRound(): Round {
  const line: (readonly [number, number])[] = [];
  const bank = (z: number, off: number): readonly [number, number] => {
    const river = reachAt(z);
    return [river.x + river.half + off, z];
  };
  const middle = (ROUND.water + ROUND.houses) / 2;
  const radius = (ROUND.houses - ROUND.water) / 2;
  for (let z = ROUND.near; z > ROUND.far; z -= ROUND_STEP) line.push(bank(z, ROUND.water));
  const turn = (z: number, side: number): void => {
    const [x] = bank(z, middle);
    for (let i = 0; i <= 12; i++) {
      const angle = (i / 12) * Math.PI;
      line.push([x - side * Math.cos(angle) * radius, z - side * Math.sin(angle) * radius]);
    }
  };
  turn(ROUND.far, 1);
  for (let z = ROUND.far; z < ROUND.near; z += ROUND_STEP) line.push(bank(z, ROUND.houses));
  turn(ROUND.near, -1);
  const from: number[] = [0];
  line.forEach(([x, z], i) => {
    const [nx, nz] = line[(i + 1) % line.length] ?? [x, z];
    from.push((from[i] ?? 0) + Math.hypot(nx - x, nz - z));
  });
  const length = from[line.length] ?? 1;
  // Even steps, so that a place is found without searching.
  const count = Math.round(length / ROUND_STEP);
  const even: (readonly [number, number])[] = [];
  for (let i = 0, k = 0; i < count; i++) {
    const wanted = (i / count) * length;
    while ((from[k + 1] ?? length) < wanted) k++;
    const [x0, z0] = line[k] ?? [0, 0];
    const [x1, z1] = line[(k + 1) % line.length] ?? [0, 0];
    const t = (wanted - (from[k] ?? 0)) / ((from[k + 1] ?? length) - (from[k] ?? 0) || 1);
    even.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
  }
  return {
    length,
    at(distance) {
      const place = (((distance / length) % 1) + 1) % 1 * count;
      const i = Math.floor(place) % count;
      const [x0, z0] = even[i] ?? [0, 0];
      const [x1, z1] = even[(i + 1) % count] ?? [0, 0];
      const t = place - Math.floor(place);
      return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
    },
  };
}

/** The way out of the valley, at the pace of people who carry their house with them: past the houses on the quay, then nearer to the river, between the palms and the rocks. */
const LEAVING = { from: -6, to: -26, houses: 2.4, river: 1.35, pace: 0.16 } as const;

function awayPlace(beside: { readonly right: number; readonly behind: number }, time: number): Step {
  const long = LEAVING.from - LEAVING.to;
  const gone = Math.min(time * LEAVING.pace, long);
  const z = LEAVING.from - gone + beside.behind * PERSON;
  const bank = (at: number): number => {
    const river = reachAt(at);
    return river.x + river.half + LEAVING.houses + (LEAVING.river - LEAVING.houses) * smooth(15.4, 20, -at);
  };
  const dx = bank(z - LOOK) - bank(z + LOOK);
  const dz = -2 * LOOK;
  const step = Math.hypot(dx, dz);
  const aside = beside.right * PERSON;
  const x = bank(z) - (dz / step) * aside;
  const at = z + (dx / step) * aside;
  return { x, y: groundAt(x, at).y, z: at, size: PERSON, turn: Math.atan2(dx, dz), light: 0, sway: 0, way: gone / PERSON };
}

let round: Round | null = null;
/** Half the way over which the direction is taken: it rounds the corners off. */
const LOOK = 0.15;

/** Where one person of a walker is at a time, in seconds. `beside` is their place in the family, in heights. */
export function walkPlace(walk: Walk, beside: { readonly right: number; readonly behind: number }, time: number): Step {
  if (walk.away === true) return awayPlace(beside, time);
  round ??= makeRound();
  const gone = time * PACE;
  const place = walk.offset * round.length + gone - beside.behind * PERSON;
  const [x, z] = round.at(place);
  const [bx, bz] = round.at(place - LOOK);
  const [ax, az] = round.at(place + LOOK);
  const long = Math.hypot(ax - bx, az - bz) || 1;
  const dx = (ax - bx) / long;
  const dz = (az - bz) / long;
  const aside = beside.right * PERSON;
  return { x: x - dz * aside, y: QUAY_LEVEL, z: z + dx * aside, size: PERSON, turn: Math.atan2(dx, dz), light: 0, sway: 0, way: gone / PERSON };
}

export interface ValleyPlan {
  readonly things: readonly Placed[];
  readonly walks: readonly Walk[];
  /** Tops of the hearths that smoke. */
  readonly smoke: readonly (readonly [number, number, number])[];
}

/** Height of the bank the town's people walk on. */
const QUAY_LEVEL = 0.3;
const QUARTER = Math.PI / 2;
const HOUSES = ["buildings/house_lot_tier4", "buildings/house_lot_tier2", "buildings/house_lot_tier2", "buildings/house_lot_tier4", "buildings/house_lot_tier2"] as const;

/** What is left of a kind when the town was left; a kind that is not named stands as it stood. */
const LEFT: Readonly<Record<string, string>> = {
  "buildings/granary_full": "buildings/rubble_2x3", "buildings/granary_half": "buildings/granary_empty",
  "buildings/food_stall_stocked": "buildings/food_stall_bare", "buildings/watch_post": "buildings/rubble_1x1",
  "ground/flood_plot_growing": "ground/flood_plot_bare", "ground/flood_plot_sown": "ground/flood_plot_bare", "ground/flood_plot_ripe": "ground/flood_plot_bare",
};
/** Where the one light burns: the herald's house, in the row by the water, clear of the words in every shape of the window. */
const LAST_LIGHT_Z = -16.5;

/** The same town on the evening after it was left: more than half of the houses are rubble, one door is lit, one family walks away. */
function leftValley(plan: ValleyPlan): ValleyPlan {
  const random = seeded(31);
  const isHouse = (thing: Placed): boolean => thing.model.startsWith("buildings/house");
  const lightX = riverAt(LAST_LIGHT_Z).x + riverAt(LAST_LIGHT_Z).half + 4.1;
  const off = (thing: Placed): number => Math.hypot(thing.x - lightX, thing.z - LAST_LIGHT_Z);
  const herald = plan.things.filter(isHouse).reduce((best, thing) => (off(thing) < off(best) ? thing : best));
  const things = plan.things.map((thing): Placed => {
    if (!isHouse(thing)) return { ...thing, model: LEFT[thing.model] ?? thing.model, light: 0 };
    if (thing === herald) return { ...thing, model: "buildings/house_lot_tier2", turn: 0, light: 1.25 };
    return { ...thing, model: random() < (thing.model.endsWith("tier4") ? 0.86 : 0.6) ? "buildings/rubble_1x1" : thing.model, light: 0 };
  });
  const walks: Walk[] = [{ walker: "leaving_family", offset: 0, away: true }];
  return { things, walks, smoke: [[herald.x + 0.3, herald.y + 1.4, herald.z]] };
}

export function planValley(hour: ValleyHour = "morning"): ValleyPlan {
  return hour === "morning" ? livedValley() : leftValley(livedValley());
}

function livedValley(): ValleyPlan {
  const random = seeded(20);
  const things: Placed[] = [];
  const smoke: [number, number, number][] = [];
  const taken: (readonly [number, number, number])[] = [];
  const free = (x: number, z: number, r: number): boolean => taken.every(([tx, tz, tr]) => Math.max(Math.abs(tx - x), Math.abs(tz - z)) >= r + tr - 0.01);
  const put = (model: string, x: number, z: number, more: Partial<Placed> = {}): void => {
    things.push({ model, x, z, y: groundAt(x, z).y - 0.01, size: 1, turn: 0, light: 0, sway: 0, ...more });
  };

  // The town: rows along the terraces, facing the water; the great houses stand highest.
  const special: Readonly<Record<string, string>> = { "0:2": "buildings/granary_full", "1:4": "buildings/watch_post", "0:5": "buildings/food_stall_stocked", "2:3": "buildings/granary_half", "1:1": "buildings/well", "3:3": "buildings/watch_post" };
  TERRACES.forEach(([from], row) => {
    let step = 0;
    for (let z = TOWN.z1 - 0.6; z > TOWN.z0; z -= 2.15) {
      for (let deep = 0; deep < (row === 3 ? 4 : 1); deep++) {
        const river = riverAt(z);
        const x = river.x + river.half + from + 1.3 + deep * 2.3 + (row === 3 ? 0.2 : 0);
        const model = deep === 0 ? special[`${String(row)}:${String(step)}`] ?? HOUSES[Math.floor(random() * HOUSES.length)] : HOUSES[Math.floor(random() * HOUSES.length)];
        if (model === undefined || (random() < 0.1 && deep > 0)) continue;
        const wide = model.includes("granary") ? 1.5 : 1;
        if (!free(x, z, wide)) continue;
        taken.push([x, z, wide]);
        const turn = model.includes("granary") ? -QUARTER : random() < 0.3 ? -QUARTER : 0;
        put(model, x, z, { turn, light: random() < 0.75 ? 0.9 + random() * 0.8 : 0 });
        if (random() < 0.24) smoke.push([x + 0.3, groundAt(x, z).y + 1.4, z]);
      }
      step++;
    }
  });

  // Palms: a few in the town's gaps, groves along both banks, and the near grove at the left.
  const palm = (x: number, z: number, size: number): void => {
    put(random() < 0.5 ? "props/palm_a" : "props/palm_b", x, z, { size, turn: random() * 6.28, sway: 0.006 / size });
  };
  for (let i = 0; i < 520; i++) {
    const z = -92 + random() * 96;
    const side = random() < 0.5 ? -1 : 1;
    const river = riverAt(z);
    const x = river.x + side * (river.half + 0.9 + random() ** 1.6 * 13);
    if (noise(x * 0.22 + 3, z * 0.22) < 0.6) continue;
    if (side < 0 && z > -9) continue;
    if (side > 0 && z > TOWN.z0 - 2 && z < TOWN.z1 + 1.5 && (!free(x, z, 0.45) || random() < 0.55)) continue;
    palm(x, z, 1.05 + random() * 0.6);
  }
  // Fields between the water and the dry ground, on the left bank and beyond the town.
  const plots = ["ground/flood_plot_growing", "ground/flood_plot_sown", "ground/flood_plot_ripe", "ground/flood_plot_growing"] as const;
  for (let z = -40; z < 0; z += 1) {
    for (let x = -26; x < 22; x += 1) {
      const edge = fromWater(x, z);
      if (edge < 1.5 || edge > 7 || townShare(x, z) > 0) continue;
      const block = Math.floor((x + 60) / 4) * 7 + Math.floor((z + 60) / 5) * 13;
      if ((x + 60) % 4 === 0 || (z + 60) % 5 === 0 || block % 5 === 0) continue;
      const model = plots[block % 4];
      if (model !== undefined) things.push({ model, x, z, y: groundAt(x, z).y + 0.03, size: 1, turn: 0, light: 0, sway: 0 });
    }
  }
  // Reeds at the water's edge, thick near the viewer.
  for (let i = 0; i < 2600; i++) {
    const near = random();
    const z = 15 - near * near * 60;
    const side = random() < 0.5 ? -1 : 1;
    const river = riverAt(z);
    const x = river.x + side * (river.half - 0.15 + random() * 1.0);
    const edge = fromWater(x, z);
    if (edge < -0.35 || edge > 0.9 || noise(x * 0.6, z * 0.45 + 8) < 0.5) continue;
    if (side > 0 && z > TOWN.z0 && z < TOWN.z1 && random() < 0.7) continue;
    put(random() < 0.5 ? "props/reed_clump_a" : "props/reed_clump_b", x, z, { y: Math.max(-0.1, groundAt(x, z).y - 0.05), size: 0.9 + random() * 0.8, turn: random() * 6.28, sway: 0.03 });
  }
  for (let i = 0; i < 24; i++) {
    const side = random() < 0.5 ? -1 : 1;
    const z = -30 + random() * 40;
    const river = riverAt(z);
    put(random() < 0.5 ? "props/rock_a" : "props/rock_b", river.x + side * (river.half + 0.3 + random() * 1.4), z, { size: 0.5 + random() * 0.6, turn: random() * 6.28 });
  }

  // The people on the bank, the ones who are drawn in every load first (`figures` of a setting).
  const walks: Walk[] = [
    { walker: "vendor", offset: 0.71 },
    { walker: "carter", offset: 0.35 },
    { walker: "migrant_family", offset: 0.59 },
    { walker: "buyer", offset: 0.05 },
    { walker: "field_hand", offset: 0.9 },
  ];
  return { things, walks, smoke };
}

export interface Land {
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
}

/** The ground as one mesh, fine near the viewer and coarse far away. */
export function buildLand(columns: number, rows: number): Land {
  const xs = Array.from({ length: columns + 1 }, (_, i) => {
    const t = (i / columns) * 2 - 1;
    return t * 26 + Math.sign(t) * Math.abs(t) ** 4 * 130;
  });
  const zs = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    return 22 - t * 58 - t ** 4 * 150;
  });
  const stride = 8;
  const vertices = new Float32Array((columns + 1) * (rows + 1) * stride);
  zs.forEach((z, row) => {
    xs.forEach((x, column) => {
      const at = (row * (columns + 1) + column) * stride;
      const here = groundAt(x, z);
      vertices[at] = x;
      vertices[at + 1] = here.y;
      vertices[at + 2] = z;
      vertices[at + 6] = here.edge;
      vertices[at + 7] = here.rock;
    });
  });
  // Which way the ground faces, from the heights beside each corner.
  const corner = (row: number, column: number): number => (clamp(row, 0, rows) * (columns + 1) + clamp(column, 0, columns)) * stride;
  const between = (from: number, to: number, axis: number): number => ((vertices[to + 1] ?? 0) - (vertices[from + 1] ?? 0)) / ((vertices[to + axis] ?? 0) - (vertices[from + axis] ?? 0));
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const at = corner(row, column);
      const dx = between(corner(row, column - 1), corner(row, column + 1), 0);
      const dz = between(corner(row - 1, column), corner(row + 1, column), 2);
      const length = Math.hypot(dx, 1, dz);
      vertices[at + 3] = -dx / length;
      vertices[at + 4] = 1 / length;
      vertices[at + 5] = -dz / length;
    }
  }
  const indices = new Uint32Array(columns * rows * 6);
  let next = 0;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const a = row * (columns + 1) + column;
      const c = a + columns + 1;
      indices.set([a, a + 1, c, a + 1, c + 1, c], next);
      next += 6;
    }
  }
  return { vertices, indices };
}
