// The small scripted city that fixtures are written from: the public API of the core, a
// drawn map and a fixed list of orders. No clock and no randomness, so the same build
// always writes the same city. Used by the fixture tool and tests; not exported.
import type { ContentDb, MapDoc, MissionDef } from "@rc/content";
import { createSim } from "@rc/sim-core";
import type { Command, Sim } from "@rc/sim-core";
import type { SaveStamp } from "../envelope";

const WIDTH = 40;
const HEIGHT = 32;
const SEED = 411;
/**
 * Day 17 of the second year: water stands on the floodplain, last year's silt is in the
 * soil, a forecast has been made, and wardens are out.
 */
const END_TICK = 10_270;
/** 23 December 2026, 00:00 UTC. A fixed number: tools read no clock. */
const CREATED_AT = 1_797_984_000_000;

function fixtureMap(): MapDoc {
  const terrain = new Uint8Array(WIDTH * HEIGHT);
  const height = new Uint8Array(WIDTH * HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const tile = y * WIDTH + x;
      if (x >= 34) terrain[tile] = 2;
      else if (x >= 28) terrain[tile] = 1;
      else if (x < 3 && y > 26) terrain[tile] = 4;
      height[tile] = x >= 34 ? 0 : x >= 28 ? 1 + ((33 - x) >> 1) : 4;
    }
  }
  return {
    id: "fixture-valley", width: WIDTH, height: HEIGHT,
    terrainIds: ["land", "floodplain", "river", "rock", "dune", "marsh"],
    layers: { terrain, height },
  };
}

function road(kind: string, x0: number, y0: number, x1: number, y1: number): Command {
  const path: number[] = [];
  const dx = Math.sign(x1 - x0);
  const dy = Math.sign(y1 - y0);
  const steps = Math.abs(x1 - x0) + Math.abs(y1 - y0);
  for (let i = 0; i <= steps; i++) path.push(x0 + i * dx, y0 + i * dy);
  return { kind: "placeRoad", road: kind, path };
}

function build(building: string, x: number, y: number, turn?: number): Command {
  return { kind: "placeBuilding", building, x, y, ...(turn === undefined ? {} : { turn }) };
}

/**
 * Orders by tick: a street grid with junctions, three watch posts, homes, a plot on the
 * plain, and a demolition that leaves free slots. Since save version 3 the city is held to
 * a purse, so its wells stand where there is groundwater (near the plain).
 */
const SCRIPT: Readonly<Record<number, readonly Command[]>> = {
  0: [
    road("road_dirt", 2, 8, 30, 8), road("road_paved", 2, 16, 26, 16),
    road("road_dirt", 6, 4, 6, 22), road("road_dirt", 18, 4, 18, 22),
    build("watch_post", 7, 7), build("watch_post", 19, 15), build("well", 21, 7),
    build("house_lot", 8, 9), build("house_lot", 11, 9), build("house_lot", 14, 9), build("granary", 20, 9, 3),
    { kind: "placePlot", building: "flood_plot", x0: 30, y0: 9, x1: 31, y1: 12 },
  ],
  400: [build("house_lot", 8, 17), build("house_lot", 11, 17), build("watch_post", 17, 7)],
  700: [{ kind: "demolishArea", x0: 11, y0: 9, x1: 14, y1: 10 }],
  900: [build("well", 20, 17), { kind: "turnBuilding", x: 17, y: 7, turn: 1 }],
  9_700: [{ kind: "answerQuestion", take: true }, { kind: "answerRequest", take: true }],
  9_720: [{ kind: "sendRequest", units: 4 }, { kind: "setTradePolicy", good: "barley", policy: "export", units: 90 }, { kind: "tradeWithVisitors", sell: [{ good: "barley", units: 5 }], buy: [{ ware: "treat", units: 1 }, { ware: "pack_animal", units: 1 }] }],
};

const ROADS = ["road_dirt", "road_paved"];
const BUILDINGS = ["house_lot", "well", "watch_post", "granary", "flood_plot"];

/** Units of grain the fixture's mission promises: under half of its barley goal, like the first mission's. */
export const FIXTURE_GRAIN = 20;

function indexOf(table: readonly { readonly id: string }[], id: string): number {
  const index = table.findIndex((entry) => entry.id === id);
  if (index < 0) throw new Error(`scripted city: the content has no "${id}"`);
  return index;
}

/**
 * What save version 3 added, in use: a purse the city is held to, wages paid by the Council,
 * a list of allowed kinds, and two goals that are not met when the save is taken. And what
 * version 4 added: the Council's yearly allowance (one has arrived by the second year), a
 * line below which the purse is called low, and the rescue gift still waiting. And what version 5 added: grain the Council promised for the first
 * granary, which arrived on the second day and lies there (the mission allows no stall).
 * And what version 6 added: a debt limit of the mission's own, lent for wells, a granary and
 * plots only, a rescue gift named by the mission, and one step of each kind the Council pays
 * for: two paid by the time of the save, two still open. Version 7 added the annals, which
 * every town keeps by itself: ten months are closed by the time of the save.
 * And what version 8 added: the Council's questions, of which one fits this town at the turn of
 * the second year; it is taken on two days later and still runs when the save is taken.
 * Version 9 added the state of a town that pays its own way. This city is played with data set 1,
 * which has no such rules: its file holds that state as every town of mission 1 has it, at rest.
 * A town that uses it is saved and loaded in tests/scenarios/purse.test.ts.
 * Version 10 added the state of a town that makes things: what stores are told and the book of
 * goods. It is at rest here for the same reason; tests/scenarios/chains.test.ts uses it.
 * Version 11 added the crown, the yearly order and the families who come together. This town has
 * none of them, as every town of mission 1; tests/scenarios/crown.test.ts uses them.
 * Version 12 added the heading a player gives a building: the granary is placed looking east,
 * on three tiles by two instead of two by three, one watch post is turned to the west where it
 * stands, and one of the waiting orders names a heading.
 * Version 13 added wear, sickness and discontent. Data set 1 has none of these rules, so their state is at
 * rest here; tests/scenarios/risks.test.ts uses it.
 * Version 14 added the visiting caravan: one stands by the granary when the save is taken, five units
 * of grain were sold to it, and a jar of dates and a donkey bought, which lives in the granary's yard.
 * Version 20 added the valley's share and the requests of neighbours: one was taken on in the second year and four units
 * of its forty have gone. It also names a trade route, which nothing in data set 1 can receive, and a rule for barley. The share is named and never due: a town of data set 1 has no tax.
 * Version 16 made a list of the callers. This town has the one its mission names; v16-naveth-visited.rcsave has two.
 */
function fixtureMission(content: ContentDb, visited: boolean): MissionDef {
  return {
    id: "fixture-mission",
    startFunds: 1500,
    councilPaysWages: true,
    yearlyAllowance: 130,
    lowFunds: 100,
    councilGrain: FIXTURE_GRAIN,
    debtLimit: -100,
    debtOnlyFor: ["well", "granary", "flood_plot"].map((id) => indexOf(content.buildings, id)),
    rescueGift: 1500,
    councilSteps: [
      { kind: "population", atLeast: 5, rings: 40 },
      { kind: "watered", atLeast: 200, rings: 30 },
      { kind: "stock", good: indexOf(content.goods, "barley"), atLeast: 59, rings: 50 },
      { kind: "fire_free_days", days: 48, residents: 5, rings: 20 },
    ],
    councilQuestions: {
      fromYear: 2, askDays: 24, answerDays: 24,
      rows: [
        { kind: "growth", month: 9, rings: 40, residents: 5, when: "always", percent: 100, plus: 10, step: 5, most: 200 },
        { kind: "stock", good: indexOf(content.goods, "barley"), month: 9, rings: 60, residents: 5, when: "governing", percent: 50, plus: 20, step: 10, most: 100, fedPercent: 50, low: 8 },
      ],
    },
    ...(visited ? {
      visitors: {
        fromYear: 1, fromMonth: 9, months: [9], waitDays: 24, stayDays: 48, residents: 5, walker: indexOf(content.walkers.kinds, "drover"),
        purseFirst: 150, purseStep: 50, purseMost: 300, buys: [{ good: indexOf(content.goods, "barley"), price: 3 }],
        wares: [{ kind: "treat", price: 10, residents: 20, mood: 10, days: 48 }, { kind: "pack_animal", price: 60 }].map((row) => ({ residents: 0, mood: 0, days: 0, ...row })),
      },
      valleySharePercent: 40,
      requests: { fromYear: 2, askDays: 24, answerDays: 24, noticeMonth: 9, rows: [{ from: "naveth", good: indexOf(content.goods, "barley"), units: 40, months: 6, rings: 90, residents: 5, turnYear: 0, turnRouteDays: 0 }] },
      trade: {
        routes: [{
          partner: "karsh_heights", kind: "land", cost: 300, months: [3, 5], load: 60, stayDays: 4,
          sells: [], buys: [{ good: indexOf(content.goods, "barley"), price: 3, quota: 300 }],
        }],
        closures: [{ kind: "land", year: 4, months: [5], noticeMonths: 2 }],
        priceChanges: [{ partner: "karsh_heights", side: "buys", good: indexOf(content.goods, "barley"), year: 4, month: 3, price: 2, noticeMonths: 3, why: "thin_water" }],
      },
    } : {}),
    allowedRoads: ROADS.map((id) => indexOf(content.roads, id)),
    allowedBuildings: BUILDINGS.map((id) => indexOf(content.buildings, id)),
    goals: [{ kind: "population", atLeast: 250 }, { kind: "stock", good: indexOf(content.goods, "barley"), atLeast: 60 }],
  } as MissionDef;
}

/** The same order as a version before 12 knew it; null for one it did not know. */
function unturned(command: Command): Command | null {
  if (command.kind === "turnBuilding" || command.kind === "tradeWithVisitors" || command.kind === "answerRequest" || command.kind === "sendRequest" || command.kind === "setTradePolicy") return null;
  return command.kind === "placeBuilding" ? build(command.building, command.x, command.y) : command;
}

/** The city at the moment of saving, with two orders still waiting. `turned` false: as it was before a building could be turned and before caravans came, for the tests of the older versions. */
export function scriptedCity(content: ContentDb, turned = true): Sim {
  const sim = createSim(content, fixtureMap(), fixtureMission(content, turned), SEED);
  for (let tick = 0; tick < END_TICK; tick++) {
    for (const order of SCRIPT[tick] ?? []) {
      const command = turned ? order : unturned(order);
      if (command !== null) sim.enqueue(command);
    }
    const { rejected } = sim.step();
    if (rejected.length > 0) throw new Error(`scripted city: order refused at tick ${String(tick)}: ${String(rejected[0]?.reason)}`);
  }
  sim.enqueue(build("house_lot", 21, 17, turned ? 2 : undefined));
  sim.enqueue(road("road_dirt", 10, 16, 10, 20));
  return sim;
}

export function scriptedStamp(sim: Sim): SaveStamp {
  const { yearIndex, monthIndex, dayIndex } = sim.view.date();
  return {
    gameVersion: "fixture", createdAt: CREATED_AT, slotKind: "manual", calendar: { yearIndex, monthIndex, dayIndex },
    population: sim.view.city().population, playtimeMs: END_TICK * 100, devCommandsUsed: sim.view.devCommandsUsed,
  };
}
