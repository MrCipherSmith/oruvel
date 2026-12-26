// Who is where in the streets at a tick (pure: no engine, no clock, no chance).
//
// The townspeople are picture only. Everything here is a function of what the simulation's view
// shows at this moment (the tick, the houses with their residents, the walkable ground, fire)
// and of the tunables in `street-life.json`; nothing is remembered that could make two
// looks at the same city differ. So a pause stops everybody, and a reload or a replay puts
// everybody back where they were. Nothing here writes to the simulation.
//
// How it works
// - A person is a number `k` in a house. How many a house shows follows from its residents.
// - A person's time is cut into outings of equal length, each house and person at an own
//   offset. A hash of (house, person, outing) picks the errand, the way and the pauses, so the
//   place at any tick is computed directly, without playing the ticks before it.
// - Ways are found per house by one bounded search over walkable tiles (roads are cheaper
//   than open ground) and kept in a plan. A plan only depends on the tiles its search has seen,
//   and is made anew when one of those changed.
// - Two adults who follow each other in a house share their hours, so that a talk in the street
//   always has two people.
// - Ways are found as if the yearly flood did not exist, and each knows the lowest ground on it.
//   An outing only takes a way that stays above the water, as it is drawn, from its first tick to
//   its last: the river's curve is known in advance. So people keep off the plain before the water
//   comes, nobody is caught by it, and a rising river changes no plan.
// - Who works a plot comes to it from the side with the road (`harvest.ts`). While a crop stands
//   ripe it has a crew of its own, as many as the plot has hands and however far it lies
//   (`crew.ts`): they leave the nearest houses in time to be there on the first day, reap for the
//   month at the edge of the standing grain, and carry a sheaf home when all is cut. They are named
//   first in `each`, so that others give way when the picture is full, and while they are out so
//   many fewer go about the streets. In that time nobody goes to a plot for an outing.
// - What people carry tells the truth about their house: a full jar only goes to a house a well
//   serves, food only to a house whose larder holds some and from a stall that has some.
// - Whoever stands still has a place of their own. The places of all outings with one number
//   are given out together, in a fixed order (`makeRound`). Outings with an even number
//   choose first and those with an odd number take what the even ones before and after leave
//   free.
//   So the choice never depends on anything earlier than that, and a city opened at any
//   tick finds everybody in the same place.
// - In a town that raises its own (D_families_street) a house shows its children, grown and old in the shares
//   they have in it: first the grown, then the old, then the children. The old walk slowly and to near places
//   only: to a garden to sit there, to a neighbour, to a talk. Who meets with one of them goes at their pace.
//   In any other town the shares are those of the data, and nothing is different by a bit.

import type { StreetErrand, StreetLifeDef, StreetWeights } from "@rc/content";

import { alongLegs, crewPosts, crewRoom, HEADLAND, legsBetween, legsLength, pointOf, standOn, type CrewPlot, type CrewPost, type Legs } from "./crew.js";
import { headingOf } from "./facing.js";
import type { LayerLike } from "./groundMath.js";
import { columnOf, plotColumns, plotDepth, plotFront } from "./harvest.js";
import { streetHash } from "./hash.js";

/** What the module reads of the simulation's view. */
export interface StreetWorld {
  readonly tick: number;
  readonly grid: {
    readonly width: number;
    readonly height: number;
    /** `region` 0: nobody can walk there now (water, cliffs). `occupant`: building id or -1. */
    readonly layers: { readonly road: LayerLike; readonly occupant: LayerLike; readonly region: LayerLike; readonly height: LayerLike };
  };
  readonly buildings: {
    readonly slots: number;
    readonly alive: LayerLike;
    readonly kind: LayerLike;
    readonly x: LayerLike;
    readonly y: LayerLike;
    readonly w: LayerLike;
    readonly h: LayerLike;
    readonly turnPlusOne: LayerLike;
    readonly residents: LayerLike;
    readonly tier: LayerLike;
    readonly burnDays: LayerLike;
    readonly ruin: LayerLike;
    idAt(slot: number): number;
    slotOf(id: number): number;
  };
  /** What the panels of the houses, wells and stalls say about them. */
  readonly homes: {
    /** The ground a water source serves (a house with a tile in it has water), or null. */
    reach(slot: number): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null;
    /** Whether a house's larder, or a stall, holds any food. */
    hasFood(slot: number): boolean;
    /** Whether a tile lies under water at low water too: the river as it always is, not a flooded field. */
    isWater(tile: number): boolean;
    /** How many of a house's people are children and how many are old; null in a town that counts no ages. */
    agesOf(slot: number): { readonly children: number; readonly old: number } | null;
  };
  readonly fields: {
    /** Whether a plot's crop stands. */
    isSown(slot: number): boolean;
    /** Whether cut grain lies on a plot and waits for its carters. */
    hasSheaves(slot: number): boolean;
    /** The hands a plot has today. */
    handsOf(slot: number): number;
    /** How many of them are on the road with its harvest. */
    cartersOf(slot: number): number;
  };
  readonly flood: {
    /** The height step of a tile that the yearly flood can cover; Infinity for any other ground. */
    stepOf(tile: number): number;
    /** The surface of the water as it is drawn, in height steps, at a tick: of this year's flood, or of the highest there can be. */
    surfaceAt(tick: number, highest: boolean): number;
  };
}

/** What a building kind is to a townsperson. */
export const PLACE_NONE = 0;
export const PLACE_HOUSE = 1;
export const PLACE_WELL = 2;
export const PLACE_STALL = 3;
export const PLACE_FIELD = 4;
/** Garden beds and palms: the old sit there. */
export const PLACE_GARDEN = 5;

export interface StreetCalendar {
  readonly ticksPerDay: number;
  readonly ticksPerMonth: number;
  readonly monthsPerYear: number;
  /** Months (0-based) in which a field is sown, and in which it is cut. */
  readonly sowMonths: readonly number[];
  readonly cutMonths: readonly number[];
}

/** What a person is doing: the index into `STREET_DOINGS`, whose names end the text keys. */
export const STREET_DOINGS = ["toWell", "fromWell", "toStall", "fromStall", "visit", "talk", "toField", "field", "fromField", "play", "waitWater", "fire", "homeward", "fromStallEmpty", "toBank", "bank", "fromBank", "reap", "gather", "toGarden", "garden"] as const;
export type StreetDoing = (typeof STREET_DOINGS)[number];
const DO = Object.fromEntries(STREET_DOINGS.map((name, i) => [name, i])) as Record<StreetDoing, number>;

export const CARRY_NONE = 0;
export const CARRY_JAR_DRY = 1;
export const CARRY_JAR_FULL = 2;
export const CARRY_BASKET_EMPTY = 3;
export const CARRY_BASKET_FOOD = 4;
export const CARRY_HOE = 5;
/** The hoe at work: the person stands and strikes the soil. */
export const CARRY_HOE_WORK = 6;
export const CARRY_SHEAF = 7;
export const CARRY_SICKLE = 8;
/** The sickle at work: the person bends to the grain and cuts it. */
export const CARRY_SICKLE_WORK = 9;
/** The person takes sheaves up from the stubble and stands them right. */
export const CARRY_SHEAF_WORK = 10;
/** The stick of somebody old, and the same while they sit. */
export const CARRY_STICK = 11;
export const CARRY_STICK_SIT = 12;

export const HAT_NONE = 0;
export const HAT_CLOTH = 1;
export const HAT_REED = 2;

/** One person as the drawing needs it. Reused between calls. */
export interface StreetPerson {
  /** Building id of the home, and the person's number in it. */
  house: number;
  index: number;
  /** Tile coordinates: x east, y south, a tile spans [x, x + 1]. */
  x: number;
  y: number;
  /** Facing in tile coordinates, unit length. */
  faceX: number;
  faceY: number;
  walking: boolean;
  child: boolean;
  old: boolean;
  doing: number;
  carry: number;
  hat: number;
  tier: number;
  /** Ticks of this person's own time, for the walk cycle and gestures. */
  time: number;
  /** 0 up to 1, the same for this person for ever: picks the cloth. */
  look: number;
}

export function emptyPerson(): StreetPerson {
  return { house: -1, index: 0, x: 0, y: 0, faceX: 0, faceY: 1, walking: false, child: false, old: false, doing: 0, carry: 0, hat: 0, tier: 0, time: 0, look: 0 };
}

/** A way from a house's exit tile (first) to a tile beside its goal (last). */
interface Way {
  readonly tiles: Int32Array;
  /** Building at the end, or -1. */
  readonly goal: number;
  /** From the last tile towards the goal; 0, 0 at a corner. */
  readonly towardX: number;
  readonly towardY: number;
  /** The height step of its lowest ground that a flood can cover; Infinity when it has none. */
  readonly low: number;
}

interface Plan {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The tiles the search has read, both ends included. */
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly doorX: number;
  readonly doorY: number;
  readonly gateX: number;
  readonly gateY: number;
  /** Out of the gate, one tile step. */
  readonly outX: number;
  readonly outY: number;
  /** No well serves the house. */
  readonly dry: boolean;
  /** Somebody old lives there: only then are gardens looked for. */
  readonly elders: boolean;
  /** The house burns or a fire is so near that its people have left it. */
  readonly flee: boolean;
  /** Where they stand then. */
  readonly refuge: readonly Way[];
  readonly well: readonly Way[];
  readonly stall: readonly Way[];
  readonly visit: readonly Way[];
  readonly talk: readonly Way[];
  readonly field: readonly Way[];
  readonly play: readonly Way[];
  /** To the river, for a house without water. */
  readonly bank: readonly Way[];
  /** To a garden, for the old. */
  readonly garden: readonly Way[];
}

type Errand = StreetErrand | "wait" | "bank" | "garden";

/** Who a house shows, by number: the grown come first, then the old, then the children. */
interface Mix {
  readonly grown: number;
  readonly old: number;
}

/** A way through the town from one house to another, for those who move. */
export interface Stroll {
  readonly ticks: number;
  /** Writes place and facing at so many ticks after they have left. */
  at(gone: number, out: { x: number; y: number; faceX: number; faceY: number }): void;
}

/** What one adult does in one outing, and the place where the person stands. */
interface Visit {
  readonly errand: Errand;
  readonly way: Way | null;
  readonly standX: number;
  readonly standY: number;
  /** Ticks from the start of the outing to the first step out of the door. */
  readonly delay: number;
  /** Ticks of one trip, of which each way takes `run`, and how many trips there are. */
  readonly span: number;
  readonly run: number;
  readonly rounds: number;
  /** On a plot: how far behind its front edge. */
  readonly behind?: number;
}

/** The door and the gate of a house. */
type Door = Pick<Plan, "doorX" | "doorY" | "gateX" | "gateY" | "outX" | "outY">;

/** A house near a plot, and the way from it to the plot's front. */
interface CrewHome {
  readonly house: number;
  readonly tier: number;
  readonly door: Door;
  readonly way: Way;
  /** The column of the plot at which the way ends. */
  readonly column: number;
}

/** What is known of a plot for its crew while the ground is as it was. */
interface CrewGround {
  readonly plot: CrewPlot;
  /** The nearest houses, the nearest first; none where no way leads to one. */
  readonly homes: readonly CrewHome[];
  /** The tiles the search has read. */
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** One of a crew. */
interface CrewMember {
  readonly house: number;
  readonly index: number;
  readonly tier: number;
  readonly post: CrewPost;
  readonly home: CrewHome | null;
  /** Ticks after the first of the crew. */
  readonly late: number;
}

/** The people of one plot at its harvest. */
interface Crew {
  readonly slot: number;
  readonly plot: CrewPlot;
  /** The first tick of the ripe month. */
  readonly ripeFrom: number;
  readonly members: readonly CrewMember[];
}

/** A place taken from one tick to another. */
interface Taken {
  readonly x: number;
  readonly y: number;
  readonly from: number;
  readonly until: number;
}

/** The outings with one number: per person of the roster what they do, and who stands where. */
interface Round {
  readonly visits: readonly (Visit | null)[];
  readonly taken: ReadonlyMap<number, readonly Taken[]>;
}

/** The rubble state of `buildings.ruin` (RUIN_RUBBLE of the simulation). */
const RUBBLE = 1;
const COST_ROAD = 2;
const COST_OPEN = 5;
const COST_CLIMB = 3;
const BUCKETS = COST_OPEN + COST_CLIMB + 1;
const STEP_X = [0, -1, 0, 1] as const;
const STEP_Y = [1, 0, -1, 0] as const;
/** A house model's door and gate, from the middle of its lot when it looks south (`house_lot.json`). */
const DOOR = [-0.45, 0.12] as const;
const GATE = [-0.45, 0.98] as const;
/** How many ways to one kind of place are kept, so that a crowd spreads out. */
const WAYS_KEPT = 4;
/** Plots a house's people choose from, how much farther than the nearest one another may lie, and the steps in which the other columns of the last one are looked for. */
const FIELD_PLOTS = 4;
const FIELDS_SPREAD = 10;
const FIELD_COLUMNS_SPREAD = 5;
const REFUGE_WAYS = 6;
/** How much farther than the nearest one another way may lead. */
const WAYS_SPREAD = 3;
const PLAY_WAYS = 5;
const PLAY_STEPS = 3;
/** Tiles from home at which a stretch of street without a crossing will do for a talk. */
const TALK_STEPS = 4;
/** Nobody walks farther than this many tiles for the sake of a choice of places to talk. */
const TALK_REACH = 10;
/** Places to stand on a tile, from its middle: towards the goal and aside of it, the front row first. */
const SPOTS: readonly (readonly [number, number])[] = [[0.24, -0.24], [0.24, 0.24], [-0.2, -0.24], [-0.2, 0.24]];
/** The same in a field: behind the front edge of the plot and aside of the column's middle. The first row stands on every plot, the others need depth. */
const FIELD_NEAR = 0.25;
const FIELD_SPOTS: readonly (readonly [number, number])[] = [[FIELD_NEAR, -0.24], [FIELD_NEAR, 0.24], [0.8, -0.24], [0.8, 0.24], [1.2, -0.24], [1.2, 0.24]];
/** Nobody goes to a field for a shorter stay than this, in ticks. */
const FIELD_STAY = 40;
/** Those of a crew have numbers from here on in their house, above those of the people of the streets. */
const CREW_INDEX = 256;
/** A crew comes from so many houses, at most so much farther than the nearest one. */
const CREW_HOMES = 4;
const CREW_HOMES_SPREAD = 8;
/** Ticks between two of a crew on the road: a step more than half a tile apart. */
const CREW_LATE = 7;
/** Days after the ripe month on which those of a crew go home who have no cart to push. */
const CREW_LEAVES = 2;
/** Two people in a talk stand this far to the sides of the street's middle, at one of these places along it. */
const TALK_ASIDE = 0.21;
const TALK_SPOTS = [-0.2, 0.24] as const;
/** A child at play runs around in a ring of this radius. */
const PLAY_RADIUS = 0.24;
/** Nobody goes to a garden or a neighbour at an old one's pace for a shorter stay than this, in ticks. */
const OLD_STAY = 60;
/** Reads beyond the search: a neighbour's footprint and the road before it. */
const SEEN_BEYOND = 4;
const TURN_REACH = 0.22;
/** Ticks no city reaches. */
const FOR_EVER = 1e12;
/** Height steps a way has to lie above the water, and the ticks between two looks at the river's curve (it moves far less in that time). */
const DRY_MARGIN = 0.1;
const RIVER_LOOK = 20;
/** How many rounds of outings are kept (four are in use at a time). */
const ROUNDS_KEPT = 8;
/** A trip for water or food is made at most this often in one outing. */
const ROUNDS_MAX = 3;

const SALT = { count: 1, phase: 2, child: 3, errand: 4, way: 5, home: 6, lane: 7, stand: 8, look: 9, hat: 10, talk: 11, wait: 12, meet: 13, crew: 14, ages: 15 } as const;

export { streetHash };

export class StreetLife {
  private readonly world: StreetWorld;
  private readonly places: readonly number[];
  private readonly tuning: StreetLifeDef;
  private readonly calendar: StreetCalendar;
  private readonly width: number;
  private readonly height: number;
  /** What the ways were found on: ground code and occupant per tile. */
  private readonly ground: Uint8Array;
  private readonly occupants: Int32Array;
  private readonly danger: Uint8Array;
  private dangerSet = false;
  private readonly plans = new Map<number, Plan>();
  private lastTick = Number.NaN;
  private dirty = true;
  // The roster: which houses show people, and how many.
  private houseSlots = new Int32Array(64);
  private houseCounts = new Int32Array(64);
  private houses = 0;
  /** Where a house's people begin in the lists of a round. */
  private houseFirst = new Int32Array(64);
  /** What the roster was made from, to notice a change: id, people and food or water per house. */
  private rosterIds = new Int32Array(64);
  private rosterSigns = new Int32Array(64);
  private rosterSize = -1;
  /** By house id: who of its people are grown and old; empty in a town that counts no ages. */
  private readonly mixes = new Map<number, Mix>();
  private grownShown = 0;
  /** Per slot at the last look: whether it is rubble (a well in rubble is no goal), and the chosen heading (its door) times two. */
  private stood = new Uint8Array(64);
  /** The ground the wells serve: slot, then x, y, w, h. */
  private readonly served: number[] = [];
  private readonly rounds = new Map<number, Round>();
  /** Who stands by a fire: the same all the time it burns. Per person of the roster. */
  private refugees: Round = { visits: [], taken: new Map() };
  /** People who live in the streets now, those indoors for a moment included. */
  population = 0;
  /** By plot: its ground, kept until something near it changes. */
  private readonly crewGrounds = new Map<number, CrewGround>();
  /**
   * By plot: the harvest, the hands it had last while its crop stood, so that they also go home, and how many
   * of them have gone with a cart since. The one thing here that is remembered: after a load in the days
   * of the carting somebody on the way home may be missing.
   */
  private readonly crewHands = new Map<number, { readonly ripeFrom: number; readonly hands: number; readonly carters: number }>();
  private crews: readonly Crew[] = [];
  /** The harvest `crews` belongs to, or NaN when they have to be looked at anew. */
  private crewsOf = Number.NaN;
  /** How many of the crews there are in the ripe month, every plot with a full crew. */
  private crewShare = 0;
  private inhabited = "";
  /** Plans made since creation (tests and the dev page). */
  plansMade = 0;
  // Search scratch.
  private readonly cost: Int32Array;
  private readonly stamp: Int32Array;
  private readonly closed: Int32Array;
  private readonly parent: Int32Array;
  private readonly steps: Uint8Array;
  private search = 0;
  private readonly buckets: number[][] = Array.from({ length: BUCKETS }, () => []);
  // Point scratch.
  private px = 0;
  private py = 0;
  /** How far the place to stand is from the middle of the way's last tile when it is reached straight from there; 0 where the way turns to it earlier. */
  private tail = 0;

  constructor(world: StreetWorld, places: readonly number[], tuning: StreetLifeDef, calendar: StreetCalendar) {
    this.world = world;
    this.places = places;
    this.tuning = tuning;
    this.calendar = calendar;
    this.width = world.grid.width;
    this.height = world.grid.height;
    const tiles = this.width * this.height;
    this.ground = new Uint8Array(tiles).fill(255);
    this.occupants = new Int32Array(tiles).fill(-2);
    this.danger = new Uint8Array(tiles);
    this.cost = new Int32Array(tiles);
    this.stamp = new Int32Array(tiles);
    this.closed = new Int32Array(tiles);
    this.parent = new Int32Array(tiles);
    this.steps = new Uint8Array(tiles);
  }

  /** The state may have changed without a new tick (a building placed while paused, a load). */
  markDirty(): void {
    this.dirty = true;
  }

  /**
   * Calls `put` for everybody who is outside at `time` (ticks, with the fraction of the frame).
   * The person is reused: copy what is to be kept. `put` answers false when it has had enough.
   */
  each(time: number, person: StreetPerson, put: (person: StreetPerson) => boolean): void {
    this.refresh();
    for (const crew of this.crewsAt(time)) {
      for (const member of crew.members) if (this.placeCrew(crew, member, time, person) && !put(person)) return;
    }
    for (let i = 0; i < this.houses; i++) {
      const slot = this.houseSlots[i] ?? 0;
      const count = this.houseCounts[i] ?? 0;
      const id = this.world.buildings.idAt(slot);
      const plan = this.plans.get(id);
      if (plan === undefined) continue;
      for (let k = 0; k < count; k++) {
        person.house = id;
        person.index = k;
        person.tier = this.world.buildings.tier[slot] ?? 0;
        if (this.place(plan, i, time, person) && !put(person)) return;
      }
    }
  }

  /** Writes where one person of a house is; false while they are indoors, or when the house shows no such person. */
  find(house: number, index: number, time: number, person: StreetPerson): boolean {
    this.refresh();
    if (index >= CREW_INDEX) {
      const found = this.crewMember(house, index, time);
      return found !== null && this.placeCrew(found.crew, found.member, time, person);
    }
    const plan = this.plans.get(house);
    if (plan === undefined) return false;
    for (let i = 0; i < this.houses; i++) {
      const slot = this.houseSlots[i] ?? 0;
      if (this.world.buildings.idAt(slot) !== house) continue;
      if (index >= (this.houseCounts[i] ?? 0)) return false;
      person.house = house;
      person.index = index;
      person.tier = this.world.buildings.tier[slot] ?? 0;
      return this.place(plan, i, time, person);
    }
    return false;
  }

  /** Whether a house still shows a person with this number, indoors or out. */
  has(house: number, index: number): boolean {
    this.refresh();
    if (index >= CREW_INDEX) return this.crewMember(house, index, this.world.tick) !== null;
    for (let i = 0; i < this.houses; i++) {
      if (this.world.buildings.idAt(this.houseSlots[i] ?? 0) === house) return index < (this.houseCounts[i] ?? 0);
    }
    return false;
  }

  // ------------------------------------------------------------------ what changed

  private refresh(): void {
    const { tick } = this.world;
    if (tick === this.lastTick && !this.dirty) return;
    this.lastTick = tick;
    this.dirty = false;
    this.markDanger();
    const { road, occupant, region } = this.world.grid.layers;
    const { flood } = this.world;
    const { ground, occupants, danger, width } = this;
    let x0 = width;
    let y0 = this.height;
    let x1 = -1;
    let y1 = -1;
    for (let t = 0; t < ground.length; t++) {
      // Ground under this year's flood counts as ground: who goes there when is the outing's question.
      const open = (region[t] ?? 0) !== 0 || Number.isFinite(flood.stepOf(t));
      const code = (open && !this.world.homes.isWater(t) ? 1 : 0) | ((road[t] ?? 0) !== 0 ? 2 : 0) | ((danger[t] ?? 0) !== 0 ? 4 : 0);
      const who = occupant[t] ?? -1;
      if (ground[t] === code && occupants[t] === who) continue;
      ground[t] = code;
      occupants[t] = who;
      const x = t % width;
      const y = (t - x) / width;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const { buildings } = this.world;
    if (this.stood.length < buildings.slots) {
      const grown = new Uint8Array(buildings.slots * 2);
      grown.set(this.stood);
      this.stood = grown;
    }
    for (let slot = 0; slot < buildings.slots; slot++) {
      const now = buildings.alive[slot] !== 1 ? 0 : (buildings.ruin[slot] === RUBBLE ? 1 : 0) + 2 * (buildings.turnPlusOne[slot] ?? 0);
      if (this.stood[slot] === now) continue;
      this.stood[slot] = now;
      const bx = buildings.x[slot] ?? 0;
      const by = buildings.y[slot] ?? 0;
      // With the ground around it, where its gate opens.
      x0 = Math.min(x0, bx - 1);
      y0 = Math.min(y0, by - 1);
      x1 = Math.max(x1, bx + (buildings.w[slot] ?? 1));
      y1 = Math.max(y1, by + (buildings.h[slot] ?? 1));
    }
    if (x1 >= 0) {
      this.rounds.clear();
      this.rosterSize = -1;
      for (const [id, plan] of this.plans) {
        if (plan.x0 <= x1 && plan.x1 >= x0 && plan.y0 <= y1 && plan.y1 >= y0) this.plans.delete(id);
      }
      for (const [id, ground] of this.crewGrounds) {
        if (ground.x0 <= x1 && ground.x1 >= x0 && ground.y0 <= y1 && ground.y1 >= y0) this.crewGrounds.delete(id);
      }
    }
    this.listWells();
    this.listHouses();
    // The hands of a plot can be others with every look.
    this.crewsOf = Number.NaN;
    let homes = "";
    for (let i = 0; i < this.houses; i++) homes += `${String(this.rosterIds[i])},`;
    if (homes === this.inhabited) return;
    this.inhabited = homes;
    this.crewGrounds.clear();
  }

  private listWells(): void {
    const { buildings, homes } = this.world;
    const { served } = this;
    served.length = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1 || this.places[buildings.kind[slot] ?? -1] !== PLACE_WELL) continue;
      const reach = homes.reach(slot);
      if (reach !== null) served.push(slot, reach.x, reach.y, reach.w, reach.h);
    }
  }

  /** Whether a well serves a footprint: any well, or the one in the slot `only`. */
  private hasWater(x: number, y: number, w: number, h: number, only = -1): boolean {
    const { served } = this;
    for (let i = 0; i < served.length; i += 5) {
      if (only >= 0 && served[i] !== only) continue;
      const rx = served[i + 1] ?? 0;
      const ry = served[i + 2] ?? 0;
      if (x < rx + (served[i + 3] ?? 0) && x + w > rx && y < ry + (served[i + 4] ?? 0) && y + h > ry) return true;
    }
    return false;
  }

  private markDanger(): void {
    const { buildings } = this.world;
    if (this.dangerSet) this.danger.fill(0);
    this.dangerSet = false;
    const reach = this.tuning.fireDistance;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1 || (buildings.burnDays[slot] ?? 0) <= 0) continue;
      this.dangerSet = true;
      const x = buildings.x[slot] ?? 0;
      const y = buildings.y[slot] ?? 0;
      for (let ty = Math.max(0, y - reach); ty < Math.min(this.height, y + (buildings.h[slot] ?? 1) + reach); ty++) {
        for (let tx = Math.max(0, x - reach); tx < Math.min(this.width, x + (buildings.w[slot] ?? 1) + reach); tx++) this.danger[ty * this.width + tx] = 1;
      }
    }
  }

  private listHouses(): void {
    const { buildings } = this.world;
    const { sharePercent, townspeopleMax } = this.tuning;
    if (this.houseSlots.length < buildings.slots) {
      this.houseSlots = new Int32Array(buildings.slots * 2);
      this.houseCounts = new Int32Array(buildings.slots * 2);
      this.houseFirst = new Int32Array(buildings.slots * 2);
      this.rosterIds = new Int32Array(buildings.slots * 2);
      this.rosterSigns = new Int32Array(buildings.slots * 2);
      this.rosterSize = -1;
    }
    let residents = 0;
    this.houses = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (!this.isHome(slot)) continue;
      residents += buildings.residents[slot] ?? 0;
      this.houseSlots[this.houses++] = slot;
    }
    const share = Math.min(sharePercent / 100, townspeopleMax / Math.max(1, residents));
    this.population = 0;
    this.mixes.clear();
    this.grownShown = 0;
    let changed = this.rosterSize !== this.houses;
    let fleeing = false;
    for (let i = 0; i < this.houses; i++) {
      const slot = this.houseSlots[i] ?? 0;
      const id = buildings.idAt(slot);
      // The hash rounds up or down, so that small houses are shown in the right share too.
      const count = Math.min(townspeopleMax - this.population, Math.floor((buildings.residents[slot] ?? 0) * share + streetHash(id, 0, 0, SALT.count)));
      const dry = !this.hasWater(buildings.x[slot] ?? 0, buildings.y[slot] ?? 0, buildings.w[slot] ?? 1, buildings.h[slot] ?? 1);
      this.houseCounts[i] = count;
      this.houseFirst[i] = this.population;
      this.population += count;
      let sign = count * 2 + (dry ? 1 : 0);
      let elders = false;
      const ages = this.world.homes.agesOf(slot);
      if (ages !== null) {
        // One hash for both cuts, so that over the town the shares come out as they are, in houses that show one person too.
        const part = count / Math.max(1, buildings.residents[slot] ?? 0);
        const draw = streetHash(id, 0, 0, SALT.ages);
        const children = Math.min(count, Math.floor(ages.children * part + draw));
        const old = Math.min(count, Math.floor((ages.children + ages.old) * part + draw)) - children;
        const grown = count - children - old;
        this.mixes.set(id, { grown, old });
        this.grownShown += grown;
        elders = old > 0;
        sign += 512 * (children + 256 * old);
      }
      if (this.rosterIds[i] !== id || this.rosterSigns[i] !== sign) changed = true;
      this.rosterIds[i] = id;
      this.rosterSigns[i] = sign;
      if (count === 0) continue;
      let plan = this.plans.get(id);
      if (plan === undefined || plan.dry !== dry || plan.elders !== elders) {
        plan = this.makePlan(slot, id, dry, elders);
        this.plans.set(id, plan);
        changed = true;
      }
      if (plan.flee) fleeing = true;
    }
    if (changed) {
      this.rosterSize = this.houses;
      this.rounds.clear();
      this.refugees = fleeing ? this.makeRefuge() : { visits: [], taken: new Map() };
    }
    if (this.plans.size > this.houses * 2 + 16) {
      for (const id of this.plans.keys()) if (buildings.slotOf(id) < 0) this.plans.delete(id);
    }
  }

  private isHome(slot: number): boolean {
    const { buildings } = this.world;
    return buildings.alive[slot] === 1 && this.places[buildings.kind[slot] ?? -1] === PLACE_HOUSE && (buildings.residents[slot] ?? 0) > 0 && buildings.ruin[slot] !== RUBBLE;
  }

  // ------------------------------------------------------------------ ways

  /** The tile before a building's gate, or -1 when nobody can stand there. */
  private exitTile(slot: number): number {
    const { buildings } = this.world;
    const turns = headingOf(this.world.grid, buildings, slot);
    const x = buildings.x[slot] ?? 0;
    const y = buildings.y[slot] ?? 0;
    const w = buildings.w[slot] ?? 1;
    const h = buildings.h[slot] ?? 1;
    const ex = Math.floor(x + w / 2 + turnX(GATE[0], GATE[1] + 0.4, turns));
    const ey = Math.floor(y + h / 2 + turnY(GATE[0], GATE[1] + 0.4, turns));
    const side = ex < 0 || ey < 0 || ex >= this.width || ey >= this.height ? -1 : ey * this.width + ex;
    return side >= 0 && this.canStand(side) ? side : -1;
  }

  private doorOf(slot: number): Door {
    const { buildings } = this.world;
    const turns = headingOf(this.world.grid, buildings, slot);
    const cx = (buildings.x[slot] ?? 0) + (buildings.w[slot] ?? 1) / 2;
    const cy = (buildings.y[slot] ?? 0) + (buildings.h[slot] ?? 1) / 2;
    return {
      doorX: cx + turnX(DOOR[0], DOOR[1], turns), doorY: cy + turnY(DOOR[0], DOOR[1], turns),
      gateX: cx + turnX(GATE[0], GATE[1], turns), gateY: cy + turnY(GATE[0], GATE[1], turns),
      outX: turnX(0, 1, turns), outY: turnY(0, 1, turns),
    };
  }

  private canStand(tile: number): boolean {
    return ((this.ground[tile] ?? 0) & 1) === 1 && (this.occupants[tile] ?? -1) === -1;
  }

  private makePlan(slot: number, id: number, dry: boolean, elders: boolean): Plan {
    this.plansMade++;
    const { buildings } = this.world;
    const { width, height } = this;
    const x = buildings.x[slot] ?? 0;
    const y = buildings.y[slot] ?? 0;
    const w = buildings.w[slot] ?? 1;
    const h = buildings.h[slot] ?? 1;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const exit = this.exitTile(slot);
    const flee = ((this.ground[y * width + x] ?? 0) & 4) !== 0 || (exit >= 0 && ((this.ground[exit] ?? 0) & 4) !== 0);
    const refuge: Way[] = [];
    const well: Way[] = [];
    const stall: Way[] = [];
    const visit: Way[] = [];
    const talk: Way[] = [];
    const field: Way[] = [];
    const play: Way[] = [];
    const bank: Way[] = [];
    const garden: Way[] = [];
    const { homes } = this.world;
    const { talkPlaces } = this.tuning;
    let x0 = x;
    let y0 = y;
    let x1 = x + w - 1;
    let y1 = y + h - 1;
    let lastRoad = -1;
    const plots = new Set<number>();
    let lastPlot = 0;
    if (exit >= 0) {
      const { reachTiles } = this.tuning;
      const { road, height: level } = this.world.grid.layers;
      const { cost, stamp, closed, parent, steps, buckets } = this;
      const search = ++this.search;
      cost[exit] = 0;
      stamp[exit] = search;
      parent[exit] = -1;
      steps[exit] = 0;
      buckets[0]?.push(exit);
      let waiting = 1;
      for (let now = 0; waiting > 0; now++) {
        const bucket = buckets[now % BUCKETS] as number[];
        while (bucket.length > 0) {
          const tile = bucket.pop() as number;
          waiting--;
          if (closed[tile] === search || cost[tile] !== now) continue;
          closed[tile] = search;
          const tx = tile % width;
          const ty = (tile - tx) / width;
          if (tx < x0) x0 = tx;
          if (tx > x1) x1 = tx;
          if (ty < y0) y0 = ty;
          if (ty > y1) y1 = ty;
          const far = steps[tile] ?? 0;
          if (flee) {
            // Only the nearest places out of danger matter.
            if (((this.ground[tile] ?? 0) & 4) === 0 && !Number.isFinite(this.world.flood.stepOf(tile)) && refuge.length < REFUGE_WAYS) {
              const overX = cx - tx - 0.5;
              const overY = cy - ty - 0.5;
              const alongX = Math.abs(overX) > Math.abs(overY);
              refuge.push(this.way(tile, id, alongX ? Math.sign(overX) : 0, alongX ? 0 : Math.sign(overY)));
            }
          } else {
            let joined = 0;
            for (let s = 0; s < 4; s++) {
              const nx = tx + (STEP_X[s] ?? 0);
              const ny = ty + (STEP_Y[s] ?? 0);
              if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
              const next = ny * width + nx;
              if ((road[next] ?? 0) !== 0) joined++;
              if (dry && homes.isWater(next) && wanted(bank, far, WAYS_KEPT) && !bank.some((known) => known.tiles[known.tiles.length - 1] === tile)) bank.push(this.way(tile, -1, STEP_X[s] ?? 0, STEP_Y[s] ?? 0));
              const who = this.occupants[next] ?? -1;
              if (who < 0 || who === id) continue;
              const other = buildings.slotOf(who);
              if (other < 0 || buildings.ruin[other] === RUBBLE || ((this.ground[next] ?? 0) & 4) !== 0) continue;
              const place = this.places[buildings.kind[other] ?? -1] ?? PLACE_NONE;
              if (place === PLACE_FIELD) {
                // Which side is its front goes by the roads on all of them.
                const px = buildings.x[other] ?? 0;
                const py = buildings.y[other] ?? 0;
                const pw = buildings.w[other] ?? 1;
                const ph = buildings.h[other] ?? 1;
                x0 = Math.min(x0, px);
                y0 = Math.min(y0, py);
                x1 = Math.max(x1, px + pw - 1);
                y1 = Math.max(y1, py + ph - 1);
                if ((!plots.has(who) && (plots.size >= FIELD_PLOTS || (plots.size > 0 && fieldsDone(field, far)))) || ((this.ground[next] ?? 0) & 1) === 0) continue; // always under water
                const front = plotFront(this.world.grid, px, py, pw, ph);
                if (turnX(0, 1, front) !== -(STEP_X[s] ?? 0) || turnY(0, 1, front) !== -(STEP_Y[s] ?? 0)) continue;
                if (!plots.has(who)) lastPlot = far;
                plots.add(who);
                field.push(this.way(tile, who, STEP_X[s] ?? 0, STEP_Y[s] ?? 0));
                continue;
              }
              const list = place === PLACE_WELL ? well : place === PLACE_STALL ? stall : place === PLACE_HOUSE ? visit : place === PLACE_GARDEN && elders ? garden : null;
              if (list === null || !wanted(list, far, WAYS_KEPT)) continue;
              if (place === PLACE_WELL && !this.hasWater(x, y, w, h, other)) continue; // serves other houses only
              if (place === PLACE_HOUSE) {
                const gate = this.exitTile(other);
                if (gate !== tile || list.some((known) => known.goal === who)) continue;
              } else if (list.some((known) => known.tiles[known.tiles.length - 1] === tile)) continue;
              list.push(this.way(tile, who, STEP_X[s] ?? 0, STEP_Y[s] ?? 0));
            }
            if ((road[tile] ?? 0) !== 0) {
              // A place to meet is a crossing, or any of some stretches of street spread over the town.
              const meet = joined >= 3 || streetHash(tile, 0, 0, SALT.meet) * 100 < this.tuning.talkTilePercent;
              if (meet && far >= 2 && (far <= TALK_REACH || talk.length === 0) && talk.length < talkPlaces) talk.push(this.way(tile, -1, 0, 0));
              if (far <= TALK_STEPS) lastRoad = lastRoad < 0 || far > (steps[lastRoad] ?? 0) ? tile : lastRoad;
            }
            if (far >= 1 && far <= PLAY_STEPS && play.length < PLAY_WAYS) play.push(this.way(tile, -1, 0, 0));
          }
          const enough = flee ? refuge.length >= REFUGE_WAYS : done(well, far) && done(stall, far) && done(visit, far) && (talk.length >= talkPlaces || far > TALK_REACH) && (!dry || done(bank, far)) && (!elders || done(garden, far)) && (fieldsDone(field, far) || (plots.size >= FIELD_PLOTS && far > lastPlot + FIELD_COLUMNS_SPREAD)) && play.length >= PLAY_WAYS;
          if (enough || far >= reachTiles) continue;
          for (let s = 0; s < 4; s++) {
            const nx = tx + (STEP_X[s] ?? 0);
            const ny = ty + (STEP_Y[s] ?? 0);
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const next = ny * width + nx;
            if (closed[next] === search || !this.canStand(next) || (!flee && ((this.ground[next] ?? 0) & 4) !== 0)) continue;
            const paved = (road[tile] ?? 0) !== 0 && (road[next] ?? 0) !== 0;
            const climb = Math.abs((level[next] ?? 0) - (level[tile] ?? 0));
            if (climb > 1 && !paved) continue;
            const price = now + (paved ? COST_ROAD : COST_OPEN + (climb > 0 ? COST_CLIMB : 0));
            if (stamp[next] === search && (cost[next] ?? 0) <= price) continue;
            stamp[next] = search;
            cost[next] = price;
            parent[next] = tile;
            steps[next] = far + 1;
            buckets[price % BUCKETS]?.push(next);
            waiting++;
          }
        }
      }
      // No crossing near: a talk on the open street, a little way from home.
      if (!flee && talk.length === 0 && lastRoad >= 0) talk.push(this.way(lastRoad, -1, 0, 0));
    }
    return {
      x, y, w, h,
      x0: x0 - SEEN_BEYOND, y0: y0 - SEEN_BEYOND, x1: x1 + SEEN_BEYOND, y1: y1 + SEEN_BEYOND,
      ...this.doorOf(slot),
      dry, elders, flee, refuge, well, stall, visit, talk, field, play, bank, garden,
    };
  }

  private way(end: number, goal: number, towardX: number, towardY: number): Way {
    const tiles = new Int32Array((this.steps[end] ?? 0) + 1);
    const { flood } = this.world;
    // Who works a plot stands on its first tile.
    const plot = goal >= 0 && this.places[this.world.buildings.kind[this.world.buildings.slotOf(goal)] ?? -1] === PLACE_FIELD;
    let low = plot ? flood.stepOf(end + towardX + towardY * this.width) : Infinity;
    for (let tile = end, i = tiles.length - 1; i >= 0; i--) {
      tiles[i] = tile;
      low = Math.min(low, flood.stepOf(tile));
      tile = this.parent[tile] ?? -1;
    }
    return { tiles, goal, towardX, towardY, low };
  }

  // ------------------------------------------------------------------ the river

  /**
   * The highest the water stands between two ticks, with a margin. The answer must not depend on
   * when it is asked: outings are planned up to two ahead, and a year's flood is only known once
   * the year has begun. So the first outings of a year, and whatever reaches into the next one,
   * reckon with the highest flood there can be.
   */
  private waterUntil(from: number, until: number): number {
    const year = this.calendar.ticksPerMonth * this.calendar.monthsPerYear;
    const begun = Math.floor(from / year) * year;
    const early = from < begun + 3 * this.tuning.outingTicks;
    let top = -Infinity;
    for (let tick = from; ; tick = Math.min(until, tick + RIVER_LOOK)) {
      top = Math.max(top, this.world.flood.surfaceAt(Math.max(0, tick), early || tick >= begun + year));
      if (tick >= until) return top + DRY_MARGIN;
    }
  }

  /** The ways that stay dry; the same list when all do. */
  private dryWays(ways: readonly Way[], water: number): readonly Way[] {
    return ways.every((way) => way.low > water) ? ways : ways.filter((way) => way.low > water);
  }

  // ------------------------------------------------------------------ who stands where

  /** The outings with one number, made when first asked for and kept until the town changes. */
  private round(outing: number): Round {
    const known = this.rounds.get(outing);
    if (known !== undefined) return known;
    // An odd round looks at the even ones beside it. An even one looks at none.
    const others = (outing & 1) !== 0 ? [this.round(outing - 1), this.round(outing + 1)] : [];
    const made = this.makeRound(outing, others);
    if (this.rounds.size > ROUNDS_KEPT) for (const old of this.rounds.keys()) if (Math.abs(old - outing) > 2) this.rounds.delete(old);
    this.rounds.set(outing, made);
    return made;
  }

  private makeRound(outing: number, others: readonly Round[]): Round {
    const visits: (Visit | null)[] = new Array<Visit | null>(this.population).fill(null);
    const taken = new Map<number, Taken[]>();
    const all = [this.refugees, ...others, { visits, taken }];
    // Pair by pair, the first of every house before the second of any: somebody who moves in
    // comes last and moves nobody who is there already.
    let most = 0;
    for (let i = 0; i < this.houses; i++) most = Math.max(most, this.houseCounts[i] ?? 0);
    for (let k = 0; k < most; k += 2) {
      for (let i = 0; i < this.houses; i++) {
        const count = this.houseCounts[i] ?? 0;
        if (k >= count) continue;
        const house = this.rosterIds[i] ?? -1;
        const plan = this.plans.get(house);
        if (plan === undefined || plan.flee) continue;
        const first = this.houseFirst[i] ?? 0;
        const paired = k + 1 < count && !this.isChild(house, k) && !this.isChild(house, k + 1);
        if (paired && visits[first + k] === null && visits[first + k + 1] === null && this.planTalk(plan, house, k, outing, visits, first + k, taken, all)) continue;
        for (let one = k; one < Math.min(count, k + 2); one++) {
          if (!this.isChild(house, one) && visits[first + one] === null) visits[first + one] = this.planErrand(plan, house, one, paired, outing, taken, all);
        }
      }
    }
    return { visits, taken };
  }

  /** The first tick of an outing. Two adults who follow each other in a house keep the same hours. */
  private outingStart(house: number, k: number, outing: number): number {
    const { outingTicks: period } = this.tuning;
    return outing * period - Math.floor(streetHash(house, k & ~1, 0, SALT.phase) * period);
  }

  private weightsAt(start: number): StreetWeights {
    const { weights } = this.tuning;
    const month = this.monthAt(start);
    return this.calendar.cutMonths.includes(month) || this.calendar.sowMonths.includes(month) ? weights.field : weights.usual;
  }

  /** The month before a harvest: the crop stands ripe and is reaped. */
  private isRipe(month: number): boolean {
    return this.calendar.cutMonths.includes((month + 1) % this.calendar.monthsPerYear);
  }

  private monthAt(start: number): number {
    return Math.floor(Math.max(0, start) / this.calendar.ticksPerMonth) % this.calendar.monthsPerYear;
  }

  /** Whether the crews are on the plots at some time of an outing. */
  private isCrewTime(start: number): boolean {
    const { ticksPerDay, ticksPerMonth } = this.calendar;
    const until = start + this.tuning.outingTicks;
    if (this.isRipe(this.monthAt(until))) return true;
    // They leave in the first days of the harvest month.
    const from = this.monthAt(start);
    return this.isRipe(from) || (this.calendar.cutMonths.includes(from) && start % ticksPerMonth < (CREW_LEAVES + 1) * ticksPerDay);
  }

  /** Whether an adult is one of those who are out with a crew in an outing, and so not in the streets. */
  private isWithCrew(house: number, k: number, outing: number, start: number): boolean {
    if (!this.isCrewTime(start) || this.isOld(house, k)) return false;
    this.crewsAt(start);
    const { atHomePercent, childPercent, reaping } = this.tuning;
    const grown = this.mixes.size > 0 ? this.grownShown : this.population * (1 - childPercent / 100);
    const out = grown * (1 - atHomePercent / 100);
    return streetHash(house, k, outing, SALT.crew) < Math.min(reaping.giveWayPercent / 100, this.crewShare / Math.max(1, out));
  }

  /** Lets two adults of a house meet in the street, if they feel like it and there is a place for both. */
  private planTalk(plan: Plan, house: number, keeper: number, outing: number, visits: (Visit | null)[], at: number, taken: Map<number, Taken[]>, all: readonly Round[]): boolean {
    const { tuning } = this;
    const start = this.outingStart(house, keeper, outing);
    const slow = this.isOld(house, keeper) || this.isOld(house, keeper + 1);
    const pace = slow ? tuning.old.ticksPerTile : tuning.ticksPerTile;
    const weights = this.weightsAt(start);
    const [wish, total] = slow
      ? [tuning.old.weights.talk, tuning.old.weights.garden + tuning.old.weights.visit + tuning.old.weights.talk]
      : [weights.talk, weights.well + weights.stall + weights.visit + weights.talk + weights.field];
    if (plan.talk.length === 0 || streetHash(house, keeper, outing, SALT.talk) * total >= wish) return false;
    if (this.isWithCrew(house, keeper, outing, start) || this.isWithCrew(house, keeper + 1, outing, start)) return false;
    const dry = this.dryWays(plan.talk, this.waterUntil(start, start + tuning.outingTicks + tuning.ticksPerTile));
    const talk = slow ? this.nearWays(dry, "talk", true) : dry;
    const first = Math.floor(streetHash(house, keeper, outing, SALT.way) * talk.length);
    for (let w = 0; w < talk.length; w++) {
      const way = talk[(first + w) % talk.length];
      if (way === undefined) continue;
      const tile = way.tiles[way.tiles.length - 1] ?? 0;
      const x = (tile % this.width) + 0.5;
      const y = Math.floor(tile / this.width) + 0.5;
      const times = this.timesOf("talk", way, true, pace);
      // The first of the two is there a little longer than the second: their place is kept for both.
      const from = start + times.delay + times.run;
      const until = start + times.delay + tuning.ticksPerTile + times.span - times.run + tuning.ticksPerTile;
      for (const along of TALK_SPOTS) {
        if (!this.isFree(all, x - TALK_ASIDE, y + along - 0.09, from, until, tuning.talkersPerTile, 2)) continue;
        if (!this.isFree(all, x + TALK_ASIDE, y + along + 0.09, from, until, tuning.talkersPerTile, 2)) continue;
        this.take(taken, x - TALK_ASIDE, y + along - 0.09, from, until);
        this.take(taken, x + TALK_ASIDE, y + along + 0.09, from, until);
        visits[at] = { errand: "talk", way, standX: x - TALK_ASIDE, standY: y + along - 0.09, ...times };
        // The second leaves a little later, so that they do not walk inside each other.
        visits[at + 1] = { errand: "talk", way, standX: x + TALK_ASIDE, standY: y + along + 0.09, ...times, delay: times.delay + tuning.ticksPerTile };
        return true;
      }
    }
    return false;
  }

  /** What one adult goes out for, or null for an outing spent at home. */
  private planErrand(plan: Plan, house: number, k: number, paired: boolean, outing: number, taken: Map<number, Taken[]>, all: readonly Round[]): Visit | null {
    const { tuning } = this;
    const start = this.outingStart(house, k, outing);
    const old = this.isOld(house, k);
    const pace = old ? tuning.old.ticksPerTile : tuning.ticksPerTile;
    if (plan.dry && k === 0 && !old && streetHash(house, k, outing, SALT.wait) < 0.5) {
      // No water at home and none to be had from a well: someone stands at the gate with an empty jar.
      const until = start + tuning.outingTicks;
      if (!this.isFree(all, plan.gateX, plan.gateY, start, until, tuning.standersPerTile, 1)) return null;
      this.take(taken, plan.gateX, plan.gateY, start, until);
      return { errand: "wait", way: null, standX: plan.gateX, standY: plan.gateY, delay: 0, span: tuning.outingTicks, run: 0, rounds: 1 };
    }
    if (streetHash(house, k, outing, SALT.home) * 100 < tuning.atHomePercent || this.isWithCrew(house, k, outing, start)) return null;
    const weights = this.weightsAt(start);
    // Water comes first; a house without it looks for some at the river.
    const errands: readonly Errand[] = old ? ["garden", "visit"] : [plan.dry ? "bank" : "well", "stall", "visit", "field"];
    const weigh = old ? [tuning.old.weights.garden, tuning.old.weights.visit] : [weights.well, weights.stall, weights.visit, weights.field];
    let total = 0;
    const water = this.waterUntil(start, start + tuning.outingTicks + tuning.ticksPerTile);
    const open = errands.map((errand) => {
      const ways = this.dryWays(this.waysFor(plan, errand), water);
      return old ? this.nearWays(ways, errand, paired) : ways;
    });
    // To a plot only while no crew is at the harvest, and where the way leaves time to work there.
    if (!old) open[3] = this.isCrewTime(start) ? [] : (open[3] ?? []).filter((way) => {
      const { span, run } = this.timesOf("field", way, paired, pace);
      return span - 2 * (run + (0.5 + FIELD_NEAR) * tuning.ticksPerTile) >= FIELD_STAY;
    });
    errands.forEach((_, i) => {
      if (open[i]?.length === 0) weigh[i] = 0;
      total += weigh[i] ?? 0;
    });
    let left = streetHash(house, k, outing, SALT.errand) * total;
    let drawn = 0;
    while (drawn < errands.length - 1 && (left -= weigh[drawn] ?? 0) >= 0) drawn++;
    const draw = streetHash(house, k, outing, SALT.way);
    // When every place there is taken, another errand will do.
    for (let e = 0; e < errands.length; e++) {
      const index = (drawn + e) % errands.length;
      if ((weigh[index] ?? 0) === 0) continue;
      const errand = errands[index] ?? "visit";
      const ways = open[index] ?? [];
      const first = Math.floor(draw * ways.length);
      for (let w = 0; w < ways.length; w++) {
        const way = ways[(first + w) % ways.length];
        if (way === undefined || (errand === "visit" && !this.isHome(this.world.buildings.slotOf(way.goal)))) continue;
        const times = this.timesOf(errand, way, paired, pace);
        const delay = times.delay + (paired && (k & 1) === 1 ? tuning.ticksPerTile : 0);
        const visit = errand === "field" ? this.findFieldPlace(way, house, k, { ...times, delay }, start, taken, all, water) : this.findPlace(errand, way, house, k, { ...times, delay }, start, taken, all);
        if (visit !== null) return visit;
      }
    }
    return null;
  }

  private waysFor(plan: Plan, errand: Errand): readonly Way[] {
    return errand === "wait" ? [] : plan[errand];
  }

  /** The ways an old one can go and come back and stay a while between. */
  private nearWays(ways: readonly Way[], errand: Errand, paired: boolean): readonly Way[] {
    return ways.filter((way) => {
      const { span, run } = this.timesOf(errand, way, paired, this.tuning.old.ticksPerTile);
      return span - 2 * run >= OLD_STAY;
    });
  }

  /** How long the parts of an outing last at a pace in ticks a tile. */
  private timesOf(errand: Errand, way: Way, paired: boolean, pace: number): { readonly delay: number; readonly span: number; readonly run: number; readonly rounds: number } {
    const { outingTicks, homeTicks, ticksPerTile, waitTicks } = this.tuning;
    const walk = (way.tiles.length + 0.9) * pace;
    let span = outingTicks - homeTicks - (paired ? ticksPerTile : 0);
    let rounds = 1;
    if (errand === "well" || errand === "stall") {
      const wait = waitTicks[errand];
      rounds = Math.max(1, Math.min(ROUNDS_MAX, Math.floor(span / (2 * walk + wait + homeTicks))));
      span = Math.min(span / rounds - homeTicks, 2 * walk + wait * 2);
    }
    return { delay: homeTicks / 2, span, run: Math.min(walk, span / 2), rounds };
  }

  /** A free place at the end of a way for all the trips of an outing, taken at once; null when there is none. */
  private findPlace(errand: Errand, way: Way, house: number, k: number, times: { readonly delay: number; readonly span: number; readonly run: number; readonly rounds: number }, start: number, taken: Map<number, Taken[]>, all: readonly Round[]): Visit | null {
    const { homeTicks, standersPerTile, ticksPerTile } = this.tuning;
    const last = way.tiles[way.tiles.length - 1] ?? 0;
    const x = (last % this.width) + 0.5;
    const y = Math.floor(last / this.width) + 0.5;
    // Two of a row beside each other: which of them is taken first.
    const turn = streetHash(house, k, 1, SALT.stand);
    for (let i = 0; i < SPOTS.length; i++) {
      const spot = SPOTS[i ^ (turn < 0.5 ? 0 : 1)] ?? [0, 0];
      const near = spot[0];
      const standX = x + way.towardX * near + way.towardY * spot[1];
      const standY = y + way.towardY * near + way.towardX * spot[1];
      let free = true;
      for (let round = 0; round < times.rounds && free; round++) {
        const from = start + times.delay + round * (times.span + homeTicks);
        free = this.isFree(all, standX, standY, from + times.run, from + times.span - times.run + ticksPerTile, standersPerTile, 1);
      }
      if (!free) continue;
      for (let round = 0; round < times.rounds; round++) {
        const from = start + times.delay + round * (times.span + homeTicks);
        this.take(taken, standX, standY, from + times.run, from + times.span - times.run + ticksPerTile);
      }
      return { errand, way, standX, standY, ...times };
    }
    return null;
  }

  /** A free place on a plot for the whole stay, or null. */
  private findFieldPlace(way: Way, house: number, k: number, times: { readonly delay: number; readonly span: number; readonly run: number; readonly rounds: number }, start: number, taken: Map<number, Taken[]>, all: readonly Round[], water: number): Visit | null {
    const { standersPerTile, ticksPerTile } = this.tuning;
    const { buildings } = this.world;
    const slot = buildings.slotOf(way.goal);
    if (slot < 0) return null;
    const last = way.tiles[way.tiles.length - 1] ?? 0;
    const front = way.towardY < 0 ? 0 : way.towardY > 0 ? 2 : way.towardX > 0 ? 1 : 3;
    const dry = this.dryDepth(way, last + way.towardX + way.towardY * this.width, plotDepth(front, buildings.w[slot] ?? 1, buildings.h[slot] ?? 1), water);
    const x = (last % this.width) + 0.5;
    const y = Math.floor(last / this.width) + 0.5;
    // In a row two beside each other: which of them is taken first, and which row.
    const rows = FIELD_SPOTS.length / 2;
    const row = Math.floor(streetHash(house, k, 2, SALT.stand) * rows);
    const turn = streetHash(house, k, 1, SALT.stand) < 0.5 ? 0 : 1;
    for (let i = 0; i < rows * 2; i++) {
      const [behind, aside] = FIELD_SPOTS[(2 * row + (i ^ turn)) % (rows * 2)] ?? [0, 0];
      if (behind > dry) continue;
      const near = 0.5 + behind;
      const run = Math.min(times.run + near * ticksPerTile, times.span / 2);
      const from = start + times.delay + run;
      const until = start + times.delay + times.span - run;
      if (until - from < FIELD_STAY) continue;
      const standX = x + way.towardX * near + way.towardY * aside;
      const standY = y + way.towardY * near + way.towardX * aside;
      if (!this.isFree(all, standX, standY, from, until + ticksPerTile, standersPerTile, 1)) continue;
      this.take(taken, standX, standY, from, until + ticksPerTile);
      return { errand: "field", way, standX, standY, ...times, run, behind };
    }
    return null;
  }

  /** Whether `more` people can stand here from one tick to another: apart from everybody else, and not too many on the tile. */
  private isFree(all: readonly Round[], x: number, y: number, from: number, until: number, most: number, more: number): boolean {
    const apart = this.tuning.standApart / 100;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    let here = 0;
    for (const { taken } of all) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const list = taken.get((ty + dy) * this.width + tx + dx);
          if (list === undefined) continue;
          for (const other of list) {
            if (other.until <= from || other.from >= until) continue;
            if (Math.hypot(other.x - x, other.y - y) < apart) return false;
            if (dx === 0 && dy === 0) here++;
          }
        }
      }
    }
    return here + more <= most;
  }

  private take(taken: Map<number, Taken[]>, x: number, y: number, from: number, until: number): void {
    const tile = Math.floor(y) * this.width + Math.floor(x);
    const list = taken.get(tile);
    if (list === undefined) taken.set(tile, [{ x, y, from, until }]);
    else list.push({ x, y, from, until });
  }

  /** Places for the people who have left their houses because of a fire. */
  private makeRefuge(): Round {
    const visits: (Visit | null)[] = new Array<Visit | null>(this.population).fill(null);
    const taken = new Map<number, Taken[]>();
    const all = [{ visits, taken }];
    for (let i = 0; i < this.houses; i++) {
      const house = this.rosterIds[i] ?? -1;
      const plan = this.plans.get(house);
      if (plan?.flee !== true) continue;
      for (let k = 0; k < (this.houseCounts[i] ?? 0); k++) {
        for (let w = 0; w < plan.refuge.length; w++) {
          const way = plan.refuge[(k + w) % plan.refuge.length];
          if (way === undefined) continue;
          const visit = this.findPlace("wait", way, house, k, { delay: -FOR_EVER, span: 2 * FOR_EVER, run: 0, rounds: 1 }, 0, taken, all);
          if (visit === null) continue;
          visits[(this.houseFirst[i] ?? 0) + k] = visit;
          break;
        }
      }
    }
    return { visits, taken };
  }

  // ------------------------------------------------------------------ one person

  private isOld(house: number, k: number): boolean {
    const mix = this.mixes.get(house);
    return mix !== undefined && k >= mix.grown && k < mix.grown + mix.old;
  }

  private isChild(house: number, k: number): boolean {
    const mix = this.mixes.get(house);
    if (mix !== undefined) return k >= mix.grown + mix.old;
    return k > 0 && streetHash(house, k, 0, SALT.child) * 100 < this.tuning.childPercent;
  }

  /** Writes where a person is at `time`; false while the person is indoors. */
  private place(plan: Plan, at: number, time: number, person: StreetPerson): boolean {
    const { tuning } = this;
    const { house, index: k } = person;
    person.child = this.isChild(house, k);
    person.old = this.isOld(house, k);
    person.look = streetHash(house, k, 0, SALT.look);
    person.hat = streetHash(house, k, 0, SALT.hat) * 100 < tuning.headclothPercent ? HAT_CLOTH : HAT_NONE;
    person.carry = person.old ? CARRY_STICK : CARRY_NONE;
    person.time = time + person.look * 97;
    const number = (this.houseFirst[at] ?? 0) + k;
    if (plan.flee) {
      const visit = this.refugees.visits[number] ?? null;
      if (visit === null) return false;
      person.x = visit.standX;
      person.y = visit.standY;
      this.face(person, plan.x + plan.w / 2 - person.x, plan.y + plan.h / 2 - person.y);
      person.walking = false;
      person.doing = DO.fire;
      return true;
    }
    return person.child ? this.placeChild(plan, time, person) : this.placeAdult(plan, at, number, time, person);
  }

  private placeChild(plan: Plan, time: number, person: StreetPerson): boolean {
    const { childOutingTicks: period, childTicksPerTile } = this.tuning;
    const { house, index: k } = person;
    const clock = time + Math.floor(streetHash(house, k, 0, SALT.phase) * period);
    const outing = Math.floor(clock / period);
    person.doing = DO.play;
    const draw = streetHash(house, k, outing, SALT.way);
    let way = pick(plan.play, draw);
    if (way !== null && way.low < Infinity) {
      const from = time - (clock - outing * period);
      way = pick(this.dryWays(plan.play, this.waterUntil(Math.round(from), Math.round(from) + period)), draw);
    }
    if (way === null) return false;
    // A child stays out: every run begins and ends at the gate.
    const start = distance(plan.doorX, plan.doorY, plan.gateX, plan.gateY);
    const run = (way.tiles.length + 0.5) * childTicksPerTile;
    const into = clock - outing * period;
    const last = way.tiles[way.tiles.length - 1] ?? 0;
    const angle = streetHash(house, k, outing, SALT.stand) * 2 * Math.PI;
    const middleX = (last % this.width) + 0.5;
    const middleY = Math.floor(last / this.width) + 0.5;
    if (this.walk(plan, way, into, period, run, start, middleX + Math.cos(angle) * PLAY_RADIUS, middleY + Math.sin(angle) * PLAY_RADIUS, person) === 0) {
      // And never stands still: round and round, a whole number of times.
      const still = period - 2 * run;
      const rounds = Math.max(1, Math.round(still / (2 * Math.PI * PLAY_RADIUS * childTicksPerTile)));
      const turned = angle + ((into - run) / still) * rounds * 2 * Math.PI;
      person.x = middleX + Math.cos(turned) * PLAY_RADIUS;
      person.y = middleY + Math.sin(turned) * PLAY_RADIUS;
      this.face(person, -Math.sin(turned), Math.cos(turned));
      person.walking = true;
    }
    return true;
  }

  private placeAdult(plan: Plan, at: number, number: number, time: number, person: StreetPerson): boolean {
    const { tuning } = this;
    const { house, index: k } = person;
    const outing = Math.floor((time - this.outingStart(house, k, 0)) / tuning.outingTicks);
    const visit = this.round(outing).visits[number] ?? null;
    if (visit === null) return false;
    const start = this.outingStart(house, k, outing);
    const { errand, way, span } = visit;
    if (way === null) {
      person.x = visit.standX;
      person.y = visit.standY;
      this.face(person, plan.outX, plan.outY);
      person.walking = false;
      person.doing = DO.waitWater;
      person.carry = CARRY_JAR_DRY;
      return true;
    }
    let into = time - start - visit.delay;
    const round = Math.floor(into / (span + tuning.homeTicks));
    if (round < 0 || round >= visit.rounds) return false;
    into -= round * (span + tuning.homeTicks);
    if (into >= span) return false;
    if (visit.behind !== undefined) this.tail = 0.5 + visit.behind;
    const part = this.walk(plan, way, into, span, visit.run, 0, visit.standX, visit.standY, person);
    this.tail = 0;
    switch (errand) {
      case "well":
        // Only a house a well serves has ways to a well (`makePlan`).
        person.doing = part > 0 ? DO.fromWell : DO.toWell;
        person.carry = part > 0 ? CARRY_JAR_FULL : CARRY_JAR_DRY;
        break;
      case "bank":
        person.doing = part < 0 ? DO.toBank : part > 0 ? DO.fromBank : DO.bank;
        person.carry = CARRY_JAR_DRY;
        break;
      case "stall": {
        const { homes } = this.world;
        const got = part > 0 && homes.hasFood(this.houseSlots[at] ?? 0) && homes.hasFood(this.world.buildings.slotOf(way.goal));
        person.doing = part <= 0 ? DO.toStall : got ? DO.fromStall : DO.fromStallEmpty;
        person.carry = got ? CARRY_BASKET_FOOD : CARRY_BASKET_EMPTY;
        break;
      }
      case "garden":
        person.doing = part < 0 ? DO.toGarden : part > 0 ? DO.homeward : DO.garden;
        if (part === 0) {
          // They sit with the green behind them and look at the street.
          this.face(person, -way.towardX, -way.towardY);
          person.carry = CARRY_STICK_SIT;
        }
        break;
      case "field":
        person.hat = HAT_REED;
        this.workField(way, part, time - into + span - visit.run, person);
        break;
      default:
        person.doing = part > 0 ? DO.homeward : errand === "visit" ? DO.visit : DO.talk;
        if (errand === "talk" && part === 0) this.face(person, (k & 1) === 0 ? 1 : -1, (k & 1) === 0 ? 0.35 : -0.35);
    }
    return true;
  }

  /** What somebody does on a plot and what they carry there and home. `left` is the tick at which they leave the plot. */
  private workField(way: Way, part: number, left: number, person: StreetPerson): void {
    const sheaves = this.world.fields.hasSheaves(this.world.buildings.slotOf(way.goal));
    if (part < 0) {
      person.doing = DO.toField;
      person.carry = sheaves ? CARRY_NONE : CARRY_HOE;
    } else if (part > 0) {
      person.doing = DO.fromField;
      person.carry = this.calendar.cutMonths.includes(this.monthAt(left)) ? CARRY_SHEAF : CARRY_HOE;
    } else {
      person.doing = sheaves ? DO.gather : DO.field;
      person.carry = sheaves ? CARRY_SHEAF_WORK : CARRY_HOE_WORK;
    }
  }

  // ------------------------------------------------------------------ the crews of the harvest

  /** The first tick of the ripe month whose crews may be out of doors at a time, their ways there and home included, or -1. */
  private harvestAt(time: number): number {
    const { ticksPerMonth, monthsPerYear, cutMonths } = this.calendar;
    const year = ticksPerMonth * monthsPerYear;
    const walk = this.tuning.reaping.reachTiles * this.tuning.ticksPerTile;
    for (const month of cutMonths) {
      for (let y = Math.max(0, Math.floor(time / year) - 1); y * year <= time + year; y++) {
        const cut = (y * monthsPerYear + month) * ticksPerMonth;
        if (time >= cut - ticksPerMonth - walk && time < cut + walk + ticksPerMonth) return cut - ticksPerMonth;
      }
    }
    return -1;
  }

  /** The crews of the harvest at a time: one for every plot whose crop stands and has hands, and for those just cut. */
  private crewsAt(time: number): readonly Crew[] {
    const ripeFrom = this.harvestAt(time);
    if (this.crewsOf === ripeFrom) return this.crews;
    this.crewsOf = ripeFrom;
    this.crews = [];
    this.crewShare = 0;
    if (ripeFrom < 0) return this.crews;
    const { buildings, fields } = this.world;
    const { peopleMax } = this.tuning.reaping;
    const wanted: { readonly slot: number; readonly id: number; readonly ground: CrewGround; readonly people: number; readonly carters: number }[] = [];
    let all = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1 || this.places[buildings.kind[slot] ?? -1] !== PLACE_FIELD || buildings.ruin[slot] === RUBBLE || (buildings.burnDays[slot] ?? 0) > 0) continue;
      const id = buildings.idAt(slot);
      const isSown = fields.isSown(slot);
      const known = this.crewHands.get(id);
      const isKnown = known?.ripeFrom === ripeFrom;
      const hands = isSown || (!isKnown && fields.hasSheaves(slot)) ? fields.handsOf(slot) : isKnown ? known.hands : 0;
      // The hands of a plot cart its harvest themselves: who has gone with a cart is a walker of the rules from then on.
      const carters = isSown ? 0 : Math.max(isKnown ? known.carters : 0, fields.cartersOf(slot));
      this.crewHands.set(id, { ripeFrom, hands, carters });
      if (hands <= 0) continue;
      const ground = this.crewGround(slot, id, ripeFrom);
      const people = Math.min(hands, crewRoom(ground.plot));
      wanted.push({ slot, id, ground, people, carters });
      all += people;
    }
    this.crewShare = Math.min(all, peopleMax);
    // Where there would be too many, every plot shows its share of them, and somebody everywhere.
    const share = Math.min(1, peopleMax / Math.max(1, all));
    const numbers = new Map<number, number>();
    this.crews = wanted.map(({ slot, id, ground, people, carters }) => ({
      slot, plot: ground.plot, ripeFrom,
      members: crewPosts(ground.plot, Math.max(1, Math.floor(people * share))).map((post, i) => {
        const home = ground.homes[i % Math.max(1, ground.homes.length)] ?? null;
        const house = home?.house ?? id;
        const index = numbers.get(house) ?? CREW_INDEX;
        numbers.set(house, index + 1);
        return { house, index, tier: home?.tier ?? 0, post, home, late: i * CREW_LATE };
      }).slice(carters),
    }));
    return this.crews;
  }

  private crewMember(house: number, index: number, time: number): { readonly crew: Crew; readonly member: CrewMember } | null {
    for (const crew of this.crewsAt(time)) {
      const member = crew.members.find((one) => one.house === house && one.index === index);
      if (member !== undefined) return { crew, member };
    }
    return null;
  }

  /** A plot's front and the ways to it from the nearest houses with people in them. */
  private crewGround(slot: number, id: number, ripeFrom: number): CrewGround {
    const known = this.crewGrounds.get(id);
    if (known !== undefined) return known;
    const { buildings } = this.world;
    const { width } = this;
    const x = buildings.x[slot] ?? 0;
    const y = buildings.y[slot] ?? 0;
    const w = buildings.w[slot] ?? 1;
    const h = buildings.h[slot] ?? 1;
    const front = plotFront(this.world.grid, x, y, w, h);
    const towardX = -turnX(0, 1, front);
    const towardY = -turnY(0, 1, front);
    const sources: number[] = [];
    const dry: number[] = [];
    const water = this.waterUntil(ripeFrom, ripeFrom + this.calendar.ticksPerMonth);
    for (let column = 0; column < plotColumns(front, w, h); column++) {
      const tx = front === 0 || front === 2 ? x + column : front === 1 ? x : x + w - 1;
      const ty = front === 0 ? y + h - 1 : front === 2 ? y : y + column;
      const first = ty * width + tx;
      dry.push(this.dryDepth({ towardX, towardY }, first, plotDepth(front, w, h), water));
      const bx = tx - towardX;
      const by = ty - towardY;
      if (bx >= 0 && by >= 0 && bx < width && by < this.height && this.canStand(by * width + bx)) sources.push(by * width + bx);
    }
    const plot: CrewPlot = { x, y, w, h, front, dry };
    const bounds = { x0: x, y0: y, x1: x + w - 1, y1: y + h - 1 };
    const homes = this.crewHomes(sources, towardX, towardY, id, bounds).map(({ house, tier, door, way }): CrewHome => {
      const last = way.tiles[way.tiles.length - 1] ?? 0;
      return { house, tier, door, way, column: columnOf(front, (last % width) + towardX - x, Math.floor(last / width) + towardY - y) };
    });
    const ground: CrewGround = { plot, homes, x0: bounds.x0 - SEEN_BEYOND, y0: bounds.y0 - SEEN_BEYOND, x1: bounds.x1 + SEEN_BEYOND, y1: bounds.y1 + SEEN_BEYOND };
    this.crewGrounds.set(id, ground);
    return ground;
  }

  /** Looks for the nearest houses from the tiles before a plot, along the ways everybody goes; widens `bounds` by what it has read. */
  private crewHomes(sources: readonly number[], towardX: number, towardY: number, plot: number, bounds: { x0: number; y0: number; x1: number; y1: number }): Omit<CrewHome, "column">[] {
    if (sources.length === 0) return [];
    const gates = new Map<number, number[]>();
    for (let i = 0; i < this.houses; i++) {
      const slot = this.houseSlots[i] ?? 0;
      const exit = this.exitTile(slot);
      if (exit < 0) continue;
      const at = gates.get(exit);
      if (at === undefined) gates.set(exit, [slot]);
      else at.push(slot);
    }
    const { buildings } = this.world;
    return this.waysTo(sources, gates, CREW_HOMES, this.tuning.reaping.reachTiles, { goal: plot, towardX, towardY }, bounds)
      .map(({ slot, way }) => ({ house: buildings.idAt(slot), tier: buildings.tier[slot] ?? 0, door: this.doorOf(slot), way }));
  }

  /** The way two people take who move from one house to another; null where none leads there, or where it is under water before they are through. */
  stroll(from: number, to: number, tick: number): Stroll | null {
    this.refresh();
    const { buildings } = this.world;
    const { ticksPerTile } = this.tuning;
    const [left, entered] = [buildings.slotOf(from), buildings.slotOf(to)];
    if (left < 0 || entered < 0) return null;
    const [exit, end] = [this.exitTile(left), this.exitTile(entered)];
    if (exit < 0 || end < 0) return null;
    const found = this.waysTo([end], new Map([[exit, [left]]]), 1, Infinity, { goal: to, towardX: 0, towardY: 0 }, { x0: 0, y0: 0, x1: 0, y1: 0 })[0];
    if (found === undefined) return null;
    const { way } = found;
    const door = this.doorOf(left);
    const { gateX, gateY } = this.doorOf(entered);
    const length = this.wayLength(door, way);
    const ticks = length * ticksPerTile;
    const water = this.waterUntil(tick, Math.ceil(tick + ticks));
    if (way.tiles.some((tile) => this.world.flood.stepOf(tile) <= water)) return null;
    const lane = (this.tuning.laneFrom + this.tuning.laneTo) / 2;
    const point = (at: number): readonly [number, number] => {
      this.pointAt(door, way, Math.max(0, Math.min(length, at)), lane, gateX, gateY);
      return [this.px, this.py];
    };
    return {
      ticks,
      at: (gone, out) => {
        const at = gone / ticksPerTile;
        const [aheadX, aheadY] = point(at + TURN_REACH);
        const [backX, backY] = point(at - TURN_REACH);
        const far = distance(backX, backY, aheadX, aheadY);
        if (far > 1e-6) [out.faceX, out.faceY] = [(aheadX - backX) / far, (aheadY - backY) / far];
        [out.x, out.y] = point(at);
      },
    };
  }

  /**
   * Looks from some tiles for the nearest houses, given by the tile before their gate: at most `most` of them, along the
   * ways everybody goes. Each way leads from the house to where the search began. Widens `bounds` by what it has read.
   */
  private waysTo(sources: readonly number[], gates: ReadonlyMap<number, readonly number[]>, most: number, reach: number, end: Pick<Way, "goal" | "towardX" | "towardY">, bounds: { x0: number; y0: number; x1: number; y1: number }): { readonly slot: number; readonly way: Way }[] {
    const found: { readonly slot: number; readonly way: Way }[] = [];
    const { width, height } = this;
    const { road, height: level } = this.world.grid.layers;
    const { cost, stamp, closed, parent, steps, buckets } = this;
    const search = ++this.search;
    for (const tile of sources) {
      cost[tile] = 0;
      stamp[tile] = search;
      parent[tile] = -1;
      steps[tile] = 0;
      buckets[0]?.push(tile);
    }
    let waiting = sources.length;
    let nearest = Infinity;
    for (let now = 0; waiting > 0; now++) {
      const bucket = buckets[now % BUCKETS] as number[];
      while (bucket.length > 0) {
        const tile = bucket.pop() as number;
        waiting--;
        if (closed[tile] === search || cost[tile] !== now) continue;
        closed[tile] = search;
        const far = steps[tile] ?? 0;
        if (found.length >= most || far > nearest + CREW_HOMES_SPREAD) continue;
        const tx = tile % width;
        const ty = (tile - tx) / width;
        bounds.x0 = Math.min(bounds.x0, tx);
        bounds.x1 = Math.max(bounds.x1, tx);
        bounds.y0 = Math.min(bounds.y0, ty);
        bounds.y1 = Math.max(bounds.y1, ty);
        for (const slot of gates.get(tile) ?? []) {
          nearest = Math.min(nearest, far);
          // From the house to the plot is from the end of the search to its beginning.
          const tiles = new Int32Array(far + 1);
          for (let at = tile, i = 0; i <= far; i++) {
            tiles[i] = at;
            at = parent[at] ?? -1;
          }
          found.push({ slot, way: { tiles, ...end, low: Infinity } });
        }
        if (far >= reach) continue;
        for (let s = 0; s < 4; s++) {
          const nx = tx + (STEP_X[s] ?? 0);
          const ny = ty + (STEP_Y[s] ?? 0);
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const next = ny * width + nx;
          if (closed[next] === search || !this.canStand(next) || ((this.ground[next] ?? 0) & 4) !== 0) continue;
          const paved = (road[tile] ?? 0) !== 0 && (road[next] ?? 0) !== 0;
          const climb = Math.abs((level[next] ?? 0) - (level[tile] ?? 0));
          if (climb > 1 && !paved) continue;
          const price = now + (paved ? COST_ROAD : COST_OPEN + (climb > 0 ? COST_CLIMB : 0));
          if (stamp[next] === search && (cost[next] ?? 0) <= price) continue;
          stamp[next] = search;
          cost[next] = price;
          parent[next] = tile;
          steps[next] = far + 1;
          buckets[price % BUCKETS]?.push(next);
          waiting++;
        }
      }
    }
    return found.slice(0, most);
  }

  /** Writes where one of a crew is; false before they leave their house and after they have come home. */
  private placeCrew(crew: Crew, member: CrewMember, time: number, person: StreetPerson): boolean {
    const { plot, ripeFrom, slot } = crew;
    const { post, home } = member;
    const { ticksPerTile, reaping } = this.tuning;
    const { ticksPerDay, ticksPerMonth } = this.calendar;
    const days = Math.round(ticksPerMonth / ticksPerDay);
    person.house = member.house;
    person.index = member.index;
    person.tier = member.tier;
    person.child = false;
    person.old = false;
    person.look = streetHash(member.house, member.index, 0, SALT.look);
    // The pale headcloth: a straw hat is lost against ripe grain.
    person.hat = HAT_CLOTH;
    person.time = time + person.look * 97;
    person.walking = true;
    const comes = ripeFrom + member.late;
    // The plot is looked at some time on the first day of the harvest month, and its carters are sent within a day of that.
    const leaves = ripeFrom + ticksPerMonth + CREW_LEAVES * ticksPerDay + member.late;
    const road = home === null ? 0 : distance(home.door.doorX, home.door.doorY, home.door.gateX, home.door.gateY) + home.way.tiles.length;
    if (time < comes) {
      if (home === null || time < comes - road * ticksPerTile) return false;
      person.doing = DO.toField;
      person.carry = CARRY_SICKLE;
      this.tail = 1;
      this.onWay(home.door, home.way, road - (comes - time) / ticksPerTile, 1, person);
      this.tail = 0;
      return true;
    }
    const stand = (day: number): ReturnType<typeof standOn> => standOn(plot, post, day, days, reaping.standBefore);
    /** From the road to a place on the plot: along the headland to the column. */
    const enter = (to: ReturnType<typeof standOn>, side: number): Legs => {
      const inside = [pointOf(plot, post.aside, to.column, HEADLAND), pointOf(plot, post.aside, to.column, to.behind)] as const;
      if (home === null) return inside;
      this.tail = 1;
      this.nodeAt(home.door, home.way, home.way.tiles.length, side * this.laneOf(member.house, member.index), 0, 0);
      this.tail = 0;
      return [[this.px, this.py], pointOf(plot, post.aside, home.column, HEADLAND), ...inside];
    };
    const { isSown, hasSheaves } = this.world.fields;
    if (time >= leaves) {
      const legs = enter(stand(days), -1);
      const gone = (time - leaves) / ticksPerTile;
      const over = legsLength(legs);
      if (home === null && gone >= over) return false;
      if (home !== null && gone >= over + road) return false;
      person.doing = DO.fromField;
      person.carry = CARRY_SHEAF;
      if (home !== null && gone >= over) {
        this.tail = 1;
        this.onWay(home.door, home.way, road - (gone - over), -1, person);
        this.tail = 0;
      } else {
        alongLegs(legs, over - gone, person);
        this.face(person, -person.faceX, -person.faceY);
      }
      return true;
    }
    const day = Math.floor((time - ripeFrom) / ticksPerDay);
    // The first walk is straight to where the grain will stand when they are there.
    const first = Math.floor((member.late + legsLength(enter(stand(0), 1)) * ticksPerTile) / ticksPerDay);
    const now = stand(Math.max(first, day));
    const legs = day <= first ? enter(now, 1) : legsBetween(plot, post.aside, stand(day - 1), now);
    const gone = (day <= first ? time - comes : time - ripeFrom - day * ticksPerDay) / ticksPerTile;
    if (gone < legsLength(legs)) {
      alongLegs(legs, gone, person);
      const inside = person.x > plot.x && person.y > plot.y && person.x < plot.x + plot.w && person.y < plot.y + plot.h;
      person.doing = !inside ? DO.toField : now.reaps ? DO.reap : DO.gather;
      person.carry = now.reaps ? CARRY_SICKLE : CARRY_NONE;
      return true;
    }
    [person.x, person.y] = pointOf(plot, post.aside, now.column, now.behind);
    this.face(person, -turnX(0, 1, plot.front), -turnY(0, 1, plot.front));
    person.walking = false;
    const reaps = now.reaps && isSown(slot);
    person.doing = reaps ? DO.reap : DO.gather;
    person.carry = reaps ? CARRY_SICKLE_WORK : isSown(slot) || hasSheaves(slot) ? CARRY_SHEAF_WORK : CARRY_NONE;
    return true;
  }

  /**
   * Out along a way, a stop at its end, and back, within `span` ticks of which each way takes
   * `run`. Writes place and facing; answers -1 on the way out, 0 at the goal, 1 on the way home.
   */
  private walk(plan: Plan, way: Way, into: number, span: number, run: number, start: number, standX: number, standY: number, person: StreetPerson): number {
    const { house, index: k } = person;
    const lane = this.laneOf(house, k);
    const part = into < run ? -1 : into > span - run ? 1 : 0;
    person.walking = part !== 0;
    if (part === 0) {
      person.x = standX;
      person.y = standY;
      this.face(person, way.towardX, way.towardY);
      return 0;
    }
    const share = part < 0 ? into / run : (span - into) / run;
    const length = this.wayLength(plan, way);
    const at = start + share * (length - start);
    const right = part < 0 ? lane : -lane;
    this.pointAt(plan, way, Math.min(length, at + TURN_REACH), right, standX, standY);
    const aheadX = this.px;
    const aheadY = this.py;
    this.pointAt(plan, way, Math.max(0, at - TURN_REACH), right, standX, standY);
    this.face(person, part < 0 ? aheadX - this.px : this.px - aheadX, part < 0 ? aheadY - this.py : this.py - aheadY);
    this.pointAt(plan, way, at, right, standX, standY);
    person.x = this.px;
    person.y = this.py;
    return part;
  }

  /** To the right of the middle of the street, each person on a lane of their own. */
  private laneOf(house: number, k: number): number {
    const { laneFrom, laneTo } = this.tuning;
    return laneFrom + (laneTo - laneFrom) * streetHash(house, k, 0, SALT.lane);
  }

  /** Writes the place and the facing of somebody of a crew on the way out (`sense` 1) or home (-1), `at` from the door. */
  private onWay(door: Door, way: Way, at: number, sense: 1 | -1, person: StreetPerson): void {
    const right = sense * this.laneOf(person.house, person.index);
    const end = distance(door.doorX, door.doorY, door.gateX, door.gateY) + way.tiles.length;
    this.pointAt(door, way, Math.min(end, at + TURN_REACH), right, 0, 0);
    const aheadX = this.px;
    const aheadY = this.py;
    this.pointAt(door, way, Math.max(0, Math.min(end, at) - TURN_REACH), right, 0, 0);
    this.face(person, (aheadX - this.px) * sense, (aheadY - this.py) * sense);
    this.pointAt(door, way, Math.max(0, Math.min(end, at)), right, 0, 0);
    person.x = this.px;
    person.y = this.py;
  }

  /** How far behind the front edge of a plot one can stand in a column: as far as it is ground, and stays above the water. */
  private dryDepth(way: Pick<Way, "towardX" | "towardY">, first: number, depth: number, water: number): number {
    let tiles = 1;
    for (let tile = first + way.towardX + way.towardY * this.width; tiles < depth; tile += way.towardX + way.towardY * this.width, tiles++) {
      if (((this.ground[tile] ?? 0) & 1) !== 1 || this.world.flood.stepOf(tile) <= water) break;
    }
    return tiles - 0.2;
  }

  private face(person: StreetPerson, dx: number, dy: number): void {
    const length = Math.hypot(dx, dy);
    if (length < 1e-6) return;
    person.faceX = dx / length;
    person.faceY = dy / length;
  }

  /** Door to gate, gate to the exit tile, then one per tile, and on a plot from the last tile to the place there. */
  private wayLength(plan: Door, way: Way): number {
    return distance(plan.doorX, plan.doorY, plan.gateX, plan.gateY) + way.tiles.length + this.tail;
  }

  /** The point `at` along a way, on a lane `right` of its middle, into `px`, `py`. */
  private pointAt(plan: Door, way: Way, at: number, right: number, standX: number, standY: number): void {
    const yard = distance(plan.doorX, plan.doorY, plan.gateX, plan.gateY);
    if (at <= yard) {
      const share = at / yard;
      this.px = plan.doorX + (plan.gateX - plan.doorX) * share;
      this.py = plan.doorY + (plan.gateY - plan.doorY) * share;
      return;
    }
    if (this.tail > 0 && at - yard >= way.tiles.length) {
      // Straight into the plot, on the column they work on: never over the grain beside it.
      const into = Math.min(1, (at - yard - way.tiles.length) / this.tail);
      this.nodeAt(plan, way, way.tiles.length, right, standX, standY);
      this.px += (standX - this.px) * into;
      this.py += (standY - this.py) * into;
      return;
    }
    const along = Math.min(way.tiles.length, at - yard);
    const node = Math.min(way.tiles.length - 1, Math.floor(along));
    const share = along - node;
    // Node 0 is the gate, node i the i-th tile, the last one the place to stand.
    this.nodeAt(plan, way, node, right, standX, standY);
    const ax = this.px;
    const ay = this.py;
    this.nodeAt(plan, way, node + 1, right, standX, standY);
    this.px = ax + (this.px - ax) * share;
    this.py = ay + (this.py - ay) * share;
  }

  private nodeAt(plan: Door, way: Way, node: number, right: number, standX: number, standY: number): void {
    if (node <= 0) {
      this.px = plan.gateX;
      this.py = plan.gateY;
      return;
    }
    if (node > way.tiles.length || (node === way.tiles.length && this.tail === 0)) {
      this.px = standX;
      this.py = standY;
      return;
    }
    const { width } = this;
    const tile = way.tiles[node - 1] ?? 0;
    const next = way.tiles[node] ?? -1;
    const x = tile % width;
    const y = (tile - x) / width;
    // From the last tile straight into the plot.
    const outX = next < 0 ? way.towardX : (next % width) - x;
    const outY = next < 0 ? way.towardY : Math.floor(next / width) - y;
    let inX = plan.outX;
    let inY = plan.outY;
    if (node >= 2) {
      const before = way.tiles[node - 2] ?? tile;
      inX = x - (before % width);
      inY = y - Math.floor(before / width);
    }
    // Right of a direction (dx, dy) is (-dy, dx); at a corner both sides' lanes meet.
    const straight = inX * outX + inY * outY;
    const scale = right / Math.max(1, 1 + straight);
    this.px = x + 0.5 - (inY + outY) * scale;
    this.py = y + 0.5 + (inX + outX) * scale;
  }
}

function turnX(dx: number, dy: number, turns: number): number {
  return turns === 0 ? dx : turns === 1 ? -dy : turns === 2 ? -dx : dy;
}

function turnY(dx: number, dy: number, turns: number): number {
  return turns === 0 ? dy : turns === 1 ? dx : turns === 2 ? -dy : -dx;
}

function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/** Whether every plot found from here on is too far beyond the nearest one. */
function fieldsDone(field: readonly Way[], far: number): boolean {
  return field.length > 0 && far > (field[0]?.tiles.length ?? 1) - 1 + FIELDS_SPREAD;
}

function pick(ways: readonly Way[], draw: number): Way | null {
  return ways[Math.floor(draw * ways.length)] ?? null;
}

/** Whether another way to this kind of place is still worth keeping at `far` steps. */
function wanted(list: readonly Way[], far: number, most: number): boolean {
  return list.length === 0 || !done(list, far, most);
}

function done(list: readonly Way[], far: number, most = WAYS_KEPT): boolean {
  return list.length >= most || (list.length > 0 && far > (list[0]?.tiles.length ?? 1) - 1 + WAYS_SPREAD);
}
