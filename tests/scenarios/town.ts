// Shared ground for the city scenarios of M1-14..20: the shipped content, calendar
// lengths, test missions and a few readers of the view.
//
// Two kinds of mission are used. SANDBOX_MISSION (dsl.ts) is a bare id: the purse never
// refuses, wells need no groundwater and every building with road access counts as fully
// staffed, so a scenario about one rule is not also about labour. `strictMission` is a real
// one with start funds, in which every rule holds.
import { loadBaseContent } from "../../packages/content/src/index";
import type { ContentDb, MapDoc, MissionDef } from "../../packages/content/src/index";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command, Sim, SimEvent, SimView } from "../../packages/sim-core/src/index";
import { mapFromRows, placeBuilding, placeLots, placePlot, placeRoad, slotAt } from "./dsl";

export const content: ContentDb = loadBaseContent();
export const TICKS_PER_DAY = content.calendar.ticksPerDay;
export const DAYS_PER_MONTH = content.calendar.daysPerMonth;
export const TICKS_PER_MONTH = TICKS_PER_DAY * DAYS_PER_MONTH;
export const MONTHS = content.calendar.months.map((m) => m.id);
export const TICKS_PER_YEAR = TICKS_PER_MONTH * MONTHS.length;
export const TICKS_PER_TILE = content.walkers.ticksPerTile;

/** First tick of a month of a year (both counted from 0). */
export function monthStart(month: string, year = 0): number {
  const index = MONTHS.indexOf(month);
  if (index < 0) throw new Error(`no month ${month}`);
  return year * TICKS_PER_YEAR + index * TICKS_PER_MONTH;
}

export function goodIndex(id: string): number {
  const index = content.goods.findIndex((g) => g.id === id);
  if (index < 0) throw new Error(`no good ${id}`);
  return index;
}

export function serviceIndex(id: string): number {
  const index = content.services.findIndex((s) => s.id === id);
  if (index < 0) throw new Error(`no service ${id}`);
  return index;
}

export function strengthIndex(id: string): number {
  const index = content.flood?.strengths.findIndex((s) => s.id === id) ?? -1;
  if (index < 0) throw new Error(`no flood strength ${id}`);
  return index;
}

export function tierIndex(id: string): number {
  const index = content.housing.tiers.findIndex((t) => t.id === id);
  if (index < 0) throw new Error(`no housing tier ${id}`);
  return index;
}

export function buildingKind(id: string): ContentDb["buildings"][number] {
  const kind = content.buildings.find((b) => b.id === id);
  if (kind === undefined) throw new Error(`no building ${id}`);
  return kind;
}

type FloodPart = { firstFloodStrength?: number; floodWeights?: readonly number[] };

/** The same strength of flood every year. */
export function floodAlways(id: string): FloodPart {
  const strength = strengthIndex(id);
  return { firstFloodStrength: strength, floodWeights: (content.flood?.strengths ?? []).map((_, i) => (i === strength ? 1 : 0)) };
}

/** A sandbox city (see the header) with a flood of one strength every year. */
export function sandboxMission(flood: string): MissionDef {
  return { id: "town-sandbox", ...floodAlways(flood) } as MissionDef;
}

/** A real mission: start funds, a tier limit if given, and a flood of one strength every year. */
export function strictMission(funds: number, flood = "fair", maxHousingTier?: number): MissionDef {
  return { id: "town-strict", startFunds: funds, ...(maxHousingTier === undefined ? {} : { maxHousingTier }), ...floodAlways(flood) } as MissionDef;
}

/**
 * A river valley: `land` columns of land in the west, then `plain` columns of floodplain,
 * then 3 of river. In dsl.ts terms the floodplain lies one step above the river bed, so
 * every flood from Low up covers it all and the tiles reach full fertility in the first Swell.
 */
export function valley(land: number, plain: number, height: number): MapDoc {
  return mapFromRows(`valley-${String(land)}-${String(plain)}-${String(height)}`, new Array<string>(height).fill(".".repeat(land) + "f".repeat(plain) + "~~~"));
}

/** A copy of a map whose floodplain tiles start with the given fertility. */
export function withFertility(map: MapDoc, fertility: number): MapDoc {
  const floodplain = map.terrainIds.indexOf("floodplain");
  const layer = new Uint8Array(map.width * map.height);
  for (let t = 0; t < layer.length; t++) if (map.layers.terrain[t] === floodplain) layer[t] = fertility;
  return { ...map, layers: { ...map.layers, fertility: layer } };
}

/** Slots of the live buildings of a kind, ascending. */
export function slotsOf(view: SimView, kindId: string): number[] {
  const kind = content.buildings.findIndex((b) => b.id === kindId);
  const slots: number[] = [];
  for (let i = 0; i < view.buildings.slots; i++) if (view.buildings.alive[i] === 1 && view.buildings.kind[i] === kind) slots.push(i);
  return slots;
}

/** Units of every good held anywhere: stores, stalls, plots, larders are not counted (they hold resident-months). */
export function goodsInTrade(view: SimView, good: number): number {
  let total = 0;
  for (let i = 0; i < view.buildings.slots; i++) {
    if (view.buildings.alive[i] !== 1) continue;
    if (content.buildings[view.buildings.kind[i] ?? -1]?.role === "house") continue;
    total += view.buildings.stock(i, good);
  }
  for (let i = 0; i < view.walkers.slots; i++) {
    if (view.walkers.alive[i] !== 1 || view.walkers.goodOf(i) !== good) continue;
    // A vendor's amount is an allowance on its stall's stock, not goods in hand.
    if (content.walkers.kinds[view.walkers.kind[i] ?? -1]?.behaviour === "patrol") continue;
    total += view.walkers.amount[i] ?? 0;
  }
  return total;
}

// ------------------------------------------------------------------------ a small town

export interface TimedTownEvent {
  /** Tick counter at the start of the step that produced the event. */
  readonly tick: number;
  readonly event: SimEvent;
}

/**
 * A running city with its events. `run` steps to a tick and checks the derived data once a
 * game day; `fork` continues from a save of this moment in a second, independent city (so
 * every scenario that forks is also a save and load in mid-game).
 */
export interface Town {
  readonly sim: Sim;
  readonly view: SimView;
  readonly events: TimedTownEvent[];
  run(untilTick: number): void;
  /** Applies commands at once, as a paused shell does. Returns the reasons of the refused ones. */
  order(...commands: Command[]): string[];
  eventsOf<K extends SimEvent["kind"]>(kind: K): (Extract<SimEvent, { kind: K }> & { tick: number })[];
  fork(): Town;
}

/** `db` is the content the city was founded on: data set 1, unless a scenario of a later mission says otherwise. */
export function townOf(sim: Sim, db: ContentDb = content): Town {
  const events: TimedTownEvent[] = [];
  const town: Town = {
    sim,
    view: sim.view,
    events,
    run(untilTick) {
      while (sim.view.tick < untilTick) {
        const tick = sim.view.tick;
        for (const event of sim.step().events) events.push({ tick, event });
        if (tick % TICKS_PER_DAY === 0) {
          const problems = sim.debugCheck();
          if (problems.length > 0) throw new Error(`derived data is wrong at tick ${String(tick)}: ${problems.join("; ")}`);
        }
      }
    },
    order(...commands) {
      for (const command of commands) sim.enqueue(command);
      const tick = sim.view.tick;
      const applied = sim.applyCommands();
      for (const event of applied.events) events.push({ tick, event });
      return applied.rejected.map((r) => r.reason);
    },
    eventsOf: (kind) => events.flatMap((e) => (e.event.kind === kind ? [{ ...(e.event as Extract<SimEvent, { kind: typeof kind }>), tick: e.tick }] : [])),
    fork: () => townOf(loadSim(db, sim.serialize()), db),
  };
  return town;
}

/** Where the pieces of the small town stand (tile of each building's north-west corner). */
export const TOWN = {
  width: 29,
  height: 14,
  street: 7,
  plot: [21, 5],
  granary: [2, 8],
  stall: [1, 6],
  post: [4, 6],
  wells: [[12, 4], [12, 10]],
} as const;

/**
 * The small town of the city scenarios, on a valley 29 x 14 (20 columns of land, 6 of
 * floodplain, the river): one street along row 7; twelve house lots on both sides of it
 * (rows 5..6 and 8..9, columns 6..17), two wells that reach them all, a granary, a food
 * stall and a watch post at the west end, and one 4 x 4 flood plot on the plain two tiles
 * beyond the street's east end. At the first tier twelve lots hold 60 residents, whose 18
 * workers cover the 15 jobs (plot 4, post 3, granary 6, stall 2). Families walk in at the
 * north-west corner.
 */
export function foundTown(mission: MissionDef = strictMission(1500, "fair", tierIndex("mud_hut")), seed = 11): Town {
  const town = townOf(createSim(content, valley(20, 6, TOWN.height), mission, seed));
  const refused = town.order(
    placeRoad("road_dirt", [0, TOWN.street], [19, TOWN.street]),
    placeLots("house_lot", 6, 5, 17, 6),
    placeLots("house_lot", 6, 8, 17, 9),
    placeBuilding("well", TOWN.wells[0][0], TOWN.wells[0][1]),
    placeBuilding("well", TOWN.wells[1][0], TOWN.wells[1][1]),
    placeBuilding("granary", TOWN.granary[0], TOWN.granary[1]),
    placeBuilding("food_stall", TOWN.stall[0], TOWN.stall[1]),
    placeBuilding("watch_post", TOWN.post[0], TOWN.post[1]),
    placePlot("flood_plot", TOWN.plot[0], TOWN.plot[1], TOWN.plot[0] + 3, TOWN.plot[1] + 3),
  );
  if (refused.length > 0) throw new Error(`foundTown: refused ${refused.join(", ")}`);
  return town;
}

/** Slot of one of the town's buildings by its place in TOWN. */
export function townSlot(town: Town, at: readonly [number, number]): number {
  return slotAt(town.view, at[0], at[1]);
}
