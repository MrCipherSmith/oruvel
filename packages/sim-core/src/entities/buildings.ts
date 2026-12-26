// BuildingStore: one row per placed building instance.
import { SimInvariantError } from "../kernel/errors";
import { NO_ENTITY, allocSlot, freeSlot } from "./stores";
import type { SlotStore } from "./stores";

export interface BuildingStore extends SlotStore {
  /** Index into ContentDb.buildings. */
  kind: Uint16Array;
  /** Tile of the footprint's north-west corner. */
  x: Uint16Array;
  y: Uint16Array;
  /** Kind-specific state code; 0 = normal. A plot's PLOT_*; a producer's recipe, an index into its kind's list. */
  state: Uint8Array;
  /** Days until the building may send its next patrol walker; for a site that wears tools, what the one in hand is still good for (systems/hills/upkeep.ts). */
  timer: Int32Array;
  /** Id of the walker this building has out, stored PLUS ONE so that a zeroed slot means none. */
  walkerPlusOne: Int32Array;
  /** Size of this instance's footprint. A drawn plot has its own; other kinds have their kind's, with the sides changed over when `turnPlusOne` is an odd quarter turn. */
  w: Uint8Array;
  h: Uint8Array;
  /** Day (counted from the city's first) on which the building was placed: the refund window and the order of staffing. */
  builtDay: Uint16Array;
  /** Workers it has now (labour.assign). */
  staff: Uint8Array;
  /** Destination walkers it has out: carters, a buyer. */
  walkersOut: Uint8Array;
  /** What it last reported: 0 = nothing, else an index into BUILDING_REPORTS plus one. */
  report: Uint8Array;
  /** House: tier index, residents, and residents on their way to it. */
  tier: Uint8Array;
  residents: Uint8Array;
  arriving: Uint8Array;
  /** House: monthly checks in a row that met the next tier / failed the current one. */
  riseCount: Uint8Array;
  fallCount: Uint8Array;
  /** House: the need that fails, 0 = none, else an index into HOUSE_NEEDS plus one. */
  failCode: Uint8Array;
  /** House: monthly checks in a row without water and without food. */
  vacantMonths: Uint8Array;
  /** Plot: the crop's good index PLUS ONE. */
  cropPlusOne: Uint8Array;
  /** Plot: worker-days of the growing season worked so far. Producer: worker-days of the running cycle (systems/goods/production.ts). */
  work: Uint16Array;
  /** Fire risk, 0 up to the content's `risk.eventAt`. A warden's pass sets it to 0. */
  fireRisk: Uint8Array;
  /** Day changes the building still burns; 0 = it does not burn. */
  burnDays: Uint8Array;
  /** 0 = sound; 1 = rubble of its kind, keeping the footprint; 2 = rebuilt from rubble (systems/risk/fire.ts). */
  ruin: Uint8Array;
  /** 1 while the steward keeps the building switched off: it asks for no hands and does not work (systems/economy/orders.ts). */
  off: Uint8Array;
  /**
   * The heading the player gave the building, in quarter turns PLUS ONE: 1 its front to the south,
   * 2 west, 3 north, 4 east (each clockwise from the one before, seen from above). 0 = none chosen:
   * it is drawn with its front to a road beside it. No rule reads it but the size of the footprint.
   */
  turnPlusOne: Uint8Array;
  /** Wear, 0 up to the content's `risk.eventAt`. A mender's pass sets it to 0. Rubble left by a collapse keeps the full value (systems/risk/rubble.ts). */
  wear: Uint8Array;
  /** House: day changes its people are still sick; 0 = they are well (systems/risk/health.ts). */
  sickDays: Uint8Array;
  /** 1 while a pack animal lives in the yard of this store: it needs `storage.packAnimalHands` hands less (systems/mission/visitors.ts). */
  packAnimal: Uint8Array;
}

/** Values of the column `ruin`. */
export const RUIN_NONE = 0;
/** Rubble of the building's kind: it keeps the footprint and does nothing until it is rebuilt or cleared. */
export const RUIN_RUBBLE = 1;
/** Rebuilt from rubble: a working building that was paid for with the rebuilding share. */
export const RUIN_REBUILT = 2;

type BuildingColumn = Exclude<keyof BuildingStore, "capacity" | "highWater" | "count" | "firstFree">;

/** Every column in canonical order: serialisation, hashing, growth and freeing walk this list. */
export const BUILDING_COLUMN_NAMES = [
  "alive", "gen", "kind", "x", "y", "state", "timer", "walkerPlusOne",
  "w", "h", "builtDay", "staff", "walkersOut", "report", "tier", "residents", "arriving",
  "riseCount", "fallCount", "failCode", "vacantMonths", "cropPlusOne", "work",
  "fireRisk", "burnDays", "ruin", "off", "turnPlusOne", "wear", "sickDays", "packAnimal",
] as const;

// Compile-time check: the list above names every column of the store.
type MissingColumn = Exclude<BuildingColumn, (typeof BUILDING_COLUMN_NAMES)[number]>;
const allColumnsListed: MissingColumn extends never ? true : never = true;
void allColumnsListed;

export function createBuildingStore(capacity: number): BuildingStore {
  if (capacity < 1) throw new SimInvariantError("store capacity must be positive");
  return {
    capacity, highWater: 0, count: 0, firstFree: 0,
    alive: new Uint8Array(capacity),
    gen: new Uint16Array(capacity),
    kind: new Uint16Array(capacity),
    x: new Uint16Array(capacity),
    y: new Uint16Array(capacity),
    state: new Uint8Array(capacity),
    timer: new Int32Array(capacity),
    walkerPlusOne: new Int32Array(capacity),
    w: new Uint8Array(capacity),
    h: new Uint8Array(capacity),
    builtDay: new Uint16Array(capacity),
    staff: new Uint8Array(capacity),
    walkersOut: new Uint8Array(capacity),
    report: new Uint8Array(capacity),
    tier: new Uint8Array(capacity),
    residents: new Uint8Array(capacity),
    arriving: new Uint8Array(capacity),
    riseCount: new Uint8Array(capacity),
    fallCount: new Uint8Array(capacity),
    failCode: new Uint8Array(capacity),
    vacantMonths: new Uint8Array(capacity),
    cropPlusOne: new Uint8Array(capacity),
    work: new Uint16Array(capacity),
    fireRisk: new Uint8Array(capacity),
    burnDays: new Uint8Array(capacity),
    ruin: new Uint8Array(capacity),
    off: new Uint8Array(capacity),
    turnPlusOne: new Uint8Array(capacity),
    wear: new Uint8Array(capacity),
    sickDays: new Uint8Array(capacity),
    packAnimal: new Uint8Array(capacity),
  };
}

/** Adds a building and returns its slot index, or -1 when the store is full. */
export function addBuilding(store: BuildingStore, kind: number, x: number, y: number, w = 1, h = 1): number {
  const index = allocSlot(store, BUILDING_COLUMN_NAMES);
  if (index < 0) return -1;
  store.kind[index] = kind;
  store.x[index] = x;
  store.y[index] = y;
  store.w[index] = w;
  store.h[index] = h;
  return index;
}

export function removeBuilding(store: BuildingStore, index: number): void {
  freeSlot(store, BUILDING_COLUMN_NAMES, index);
}

/** True when a heading (as `turnPlusOne` keeps it) lays the kind's width along the north-south side: an odd quarter turn. */
export function swapsSides(turnPlusOne: number): boolean {
  return turnPlusOne === 2 || turnPlusOne === 4;
}

/** Id of the patrol walker a building sent last, while it is out, or NO_ENTITY. A kind with several `patrolWalkers` may have older ones out as well (systems/walkers/round.ts, `roundsOut`). */
export function buildingWalker(store: BuildingStore, index: number): number {
  return (store.walkerPlusOne[index] as number) - 1;
}

export function setBuildingWalker(store: BuildingStore, index: number, walkerId: number): void {
  store.walkerPlusOne[index] = walkerId === NO_ENTITY ? 0 : walkerId + 1;
}
