// Scenario DSL for headless behaviour tests (TST-M3): given a map, do commands at ticks,
// expect predicates. Everything goes through the public API of the simulation core.
//
//   const run = scenario("a road is laid along a path")
//     .given(["........", "........"])
//     .at(0, placeRoad("road_dirt", [1, 0], [6, 0]))
//     .expectAt(1, "six road tiles", (view) => countRoads(view) === 6)
//     .run(5);
//
// Order of work when the tick counter reads T:
//   0. if T is a checkpoint tick, the state hash is noted (before any command of T);
//   1. commands given with `atPaused(T, ...)` are queued and applied by applyCommands(),
//      one call per command, as a shell does while the game is paused;
//   2. expectations of T are checked;
//   3. commands given with `at(T, ...)` are queued; the step from T to T + 1 applies them.
// So `expectAt(T)` sees the paused commands of T and the running commands of earlier ticks.
//
// A rejected command fails the scenario unless `expectRejected` announced it.
//
// After every step and every paused apply the run calls `sim.debugCheck()` (SIM-M14): each
// derived layer must equal its rebuild from scratch. Any difference fails the scenario.
import { loadBaseContent } from "../../packages/content/src/index";
import type { ContentDb, MapDoc, MissionDef } from "../../packages/content/src/index";
import { createSim, recordReplay } from "../../packages/sim-core/src/index";
import type {
  Command, RejectReason, Rejection, ReplayCheckpoint, ReplayDoc, Sim, SimEvent, SimView,
} from "../../packages/sim-core/src/index";

// ------------------------------------------------------------------------------- maps

/** Terrain letters of scenario maps. */
const LEGEND: Readonly<Record<string, string>> = {
  ".": "land",
  "f": "floodplain",
  "~": "river",
  "#": "rock",
  "d": "dune",
  "m": "marsh",
};
const MAP_TERRAIN_IDS = ["land", "floodplain", "river", "rock", "dune", "marsh"];
/** Elevation steps given to each terrain letter: the river bed is lowest. */
const HEIGHT_OF: Readonly<Record<string, number>> = { "~": 0, "f": 1, "m": 1, ".": 2, "d": 3, "#": 4 };

/** Builds a map from rows of terrain letters: `.` land, `f` floodplain, `~` river, `#` rock, `d` dune, `m` marsh. */
export function mapFromRows(id: string, rows: readonly string[]): MapDoc {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  if (width === 0) throw new Error(`map ${id}: no tiles`);
  const terrain = new Uint8Array(width * height);
  const elevation = new Uint8Array(width * height);
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`map ${id}: row ${String(y)} has another length`);
    [...row].forEach((letter, x) => {
      const terrainId = LEGEND[letter];
      if (terrainId === undefined) throw new Error(`map ${id}: unknown terrain letter "${letter}"`);
      terrain[y * width + x] = MAP_TERRAIN_IDS.indexOf(terrainId);
      elevation[y * width + x] = HEIGHT_OF[letter] ?? 0;
    });
  });
  return { id, width, height, terrainIds: MAP_TERRAIN_IDS, layers: { terrain, height: elevation } };
}

/** An all-land map. */
export function openLand(width: number, height: number): MapDoc {
  return mapFromRows(`open-land-${String(width)}x${String(height)}`, new Array<string>(height).fill(".".repeat(width)));
}

// --------------------------------------------------------------------------- commands

export type Point = readonly [x: number, y: number];

/** "Place road along a path" through way-points joined by straight runs. */
export function placeRoad(road: string, ...waypoints: readonly Point[]): Command {
  const path: number[] = [];
  let previous: Point | undefined;
  for (const point of waypoints) {
    if (previous === undefined) {
      path.push(point[0], point[1]);
    } else {
      if (previous[0] !== point[0] && previous[1] !== point[1]) throw new Error("placeRoad: way-points must share a row or a column");
      let [x, y] = previous;
      while (x !== point[0] || y !== point[1]) {
        x += Math.sign(point[0] - x);
        y += Math.sign(point[1] - y);
        path.push(x, y);
      }
    }
    previous = point;
  }
  return { kind: "placeRoad", road, path };
}

export function placeBuilding(building: string, x: number, y: number): Command {
  return { kind: "placeBuilding", building, x, y };
}

export function demolishArea(x0: number, y0: number, x1: number, y1: number): Command {
  return { kind: "demolishArea", x0, y0, x1, y1 };
}

/** One drawn plot over a rectangle (corners inclusive). */
export function placePlot(building: string, x0: number, y0: number, x1: number, y1: number): Command {
  return { kind: "placePlot", building, x0, y0, x1, y1 };
}

/** House lots filling a rectangle (corners inclusive). */
export function placeLots(building: string, x0: number, y0: number, x1: number, y1: number): Command {
  return { kind: "placeLots", building, x0, y0, x1, y1 };
}

export function undoLastPlacement(): Command {
  return { kind: "undoLastPlacement" };
}

// ------------------------------------------------------------------------- predicates

/** Road kind id on a tile, or null. */
export function roadAt(view: SimView, content: ContentDb, x: number, y: number): string | null {
  const value = view.grid.layers.road[y * view.grid.width + x] ?? 0;
  return value === 0 ? null : (content.roads[value - 1]?.id ?? null);
}

export function countRoads(view: SimView): number {
  let count = 0;
  const road = view.grid.layers.road;
  for (let t = 0; t < road.length; t++) if (road[t] !== 0) count++;
  return count;
}

/** Building kind id covering a tile, or null. */
export function buildingAt(view: SimView, content: ContentDb, x: number, y: number): string | null {
  const id = view.grid.layers.occupant[y * view.grid.width + x] ?? -1;
  const slot = view.buildings.slotOf(id);
  return slot < 0 ? null : (content.buildings[view.buildings.kind[slot] ?? -1]?.id ?? null);
}

/** Slot of the building covering a tile, or -1. */
export function slotAt(view: SimView, x: number, y: number): number {
  return view.buildings.slotOf(view.grid.layers.occupant[y * view.grid.width + x] ?? -1);
}

/** Tile [x, y] a walker is heading for, by walker slot. */
export function walkerTile(view: SimView, slot: number): Point {
  const tile = view.walkers.toTile[slot] ?? 0;
  return [tile % view.grid.width, Math.floor(tile / view.grid.width)];
}

/** Slots of all live walkers, ascending. */
export function walkerSlots(view: SimView): number[] {
  const slots: number[] = [];
  for (let i = 0; i < view.walkers.slots; i++) if (view.walkers.alive[i] === 1) slots.push(i);
  return slots;
}

// --------------------------------------------------------------------------- scenario

export interface ScenarioOptions {
  seed?: number;
  content?: ContentDb;
  mission?: MissionDef;
  /** Note a checkpoint hash every this many ticks. 0 = none; the final hash is always noted. */
  checkpointEvery?: number;
  /**
   * Run the derived-data check every this many ticks (default 1: after every step). Long
   * runs on large maps may thin it out; it always runs after a paused apply and at the end.
   */
  derivedCheckEvery?: number;
}

export interface TimedEvent {
  /** Tick counter when the event was returned (before the step that produced it finished). */
  readonly tick: number;
  readonly event: SimEvent;
}

export interface TimedRejection {
  readonly tick: number;
  readonly rejection: Rejection;
}

export interface ScenarioRun {
  readonly name: string;
  readonly sim: Sim;
  readonly view: SimView;
  readonly content: ContentDb;
  readonly map: MapDoc;
  readonly mission: MissionDef;
  readonly events: readonly TimedEvent[];
  readonly rejections: readonly TimedRejection[];
  /** Hashes noted when the tick counter first read each checkpoint tick, ascending. */
  readonly checkpoints: readonly ReplayCheckpoint[];
  /** Hash at the end of the run, after everything. */
  readonly finalHash: number;
  /** Events of one kind, in order. */
  eventsOf<K extends SimEvent["kind"]>(kind: K): Extract<SimEvent, { kind: K }>[];
  /** The run as a replay document (command log plus the noted hashes). */
  toReplay(): ReplayDoc;
}

type Predicate = (view: SimView, probe: { content: ContentDb; events: readonly TimedEvent[] }) => boolean;

interface TimedCommand { tick: number; command: Command; paused: boolean }
interface Expectation { tick: number; label: string; check: Predicate }
interface ExpectedRejection { tick: number; reason: RejectReason; seen: boolean }

export const SANDBOX_MISSION: MissionDef = { id: "m0_sandbox" };
const DEFAULT_SEED = 20261223;

export class Scenario {
  private map: MapDoc | null = null;
  private options: ScenarioOptions = {};
  private readonly commands: TimedCommand[] = [];
  private readonly expectations: Expectation[] = [];
  private readonly expectedRejections: ExpectedRejection[] = [];

  constructor(readonly name: string) {}

  /** The map (rows of terrain letters, or a MapDoc) and the run options. */
  given(map: MapDoc | readonly string[], options: ScenarioOptions = {}): this {
    this.map = "layers" in map ? map : mapFromRows(this.name, map);
    this.options = options;
    return this;
  }

  /** Commands queued when the tick counter reads `tick`; the next step applies them. */
  at(tick: number, ...commands: Command[]): this {
    for (const command of commands) this.commands.push({ tick, command, paused: false });
    return this;
  }

  /** Commands applied at once by applyCommands() when the tick counter reads `tick`. */
  atPaused(tick: number, ...commands: Command[]): this {
    for (const command of commands) this.commands.push({ tick, command, paused: true });
    return this;
  }

  /** A predicate that must hold when the tick counter reads `tick`. */
  expectAt(tick: number, label: string, check: Predicate): this {
    this.expectations.push({ tick, label, check });
    return this;
  }

  /** Announces that one command given at `tick` is rejected with this reason. */
  expectRejected(tick: number, reason: RejectReason): this {
    this.expectedRejections.push({ tick, reason, seen: false });
    return this;
  }

  /**
   * Runs only the beginning of the scenario, until the tick counter reads `untilTick`.
   * Commands and expectations after that point are left out without complaint.
   */
  runPrefix(untilTick: number): ScenarioRun {
    return this.run(untilTick, true);
  }

  /** Runs until the tick counter reads `untilTick`. Throws when an expectation fails. */
  run(untilTick: number, prefixOnly = false): ScenarioRun {
    if (this.map === null) throw new Error(`scenario "${this.name}": given(map) is missing`);
    const map = this.map;
    const content = this.options.content ?? loadBaseContent();
    const mission = this.options.mission ?? SANDBOX_MISSION;
    const every = this.options.checkpointEvery ?? 0;
    const sim = createSim(content, map, mission, this.options.seed ?? DEFAULT_SEED);
    const events: TimedEvent[] = [];
    const rejections: TimedRejection[] = [];
    const checkpoints: ReplayCheckpoint[] = [];
    const expected = this.expectedRejections.map((e) => ({ ...e }));
    const fail = (message: string): never => {
      throw new Error(`scenario "${this.name}": ${message}`);
    };
    const absorb = (tick: number, result: { events: readonly SimEvent[]; rejected: readonly Rejection[] }): void => {
      for (const event of result.events) events.push({ tick, event });
      for (const rejection of result.rejected) {
        rejections.push({ tick, rejection });
        const announced = expected.find((e) => !e.seen && e.tick === tick && e.reason === rejection.reason);
        if (announced === undefined) {
          fail(`unexpected rejection at tick ${String(tick)}: ${rejection.reason} (${rejection.commandKind} at ${String(rejection.x)},${String(rejection.y)})`);
        } else {
          announced.seen = true;
        }
      }
    };
    const checkEvery = this.options.derivedCheckEvery ?? 1;
    const checkDerived = (tick: number): void => {
      const problems = sim.debugCheck();
      if (problems.length > 0) fail(`derived data is wrong at tick ${String(tick)}: ${problems.join("; ")}`);
    };
    checkDerived(0);
    const enqueue = (tick: number, command: Command): void => {
      const receipt = sim.enqueue(command);
      if (!receipt.queued) {
        absorb(tick, { events: [], rejected: [{ ticket: receipt.ticket, commandKind: String(command.kind), reason: receipt.reason ?? "reject.command.malformed", x: -1, y: -1 }] });
      }
    };

    for (let tick = 0; tick <= untilTick; tick++) {
      if (every > 0 && tick % every === 0) checkpoints.push({ tick, hash: sim.hash() });
      for (const entry of this.commands) {
        if (entry.tick !== tick || !entry.paused) continue;
        enqueue(tick, entry.command);
        const applied = sim.applyCommands();
        if (applied.tick !== tick) fail(`applyCommands moved the tick at ${String(tick)}`);
        absorb(tick, applied);
        checkDerived(tick);
      }
      for (const expectation of this.expectations) {
        if (expectation.tick !== tick) continue;
        if (!expectation.check(sim.view, { content, events })) {
          fail(`at tick ${String(tick)} expected: ${expectation.label}`);
        }
      }
      if (tick === untilTick) break;
      for (const entry of this.commands) {
        if (entry.tick === tick && !entry.paused) enqueue(tick, entry.command);
      }
      const stepped = sim.step();
      if (stepped.tick !== tick + 1) fail(`step did not advance exactly one tick at ${String(tick)}`);
      absorb(tick, stepped);
      if ((tick + 1) % checkEvery === 0 || tick + 1 === untilTick) checkDerived(tick + 1);
    }

    for (const entry of expected) {
      if (!entry.seen && !(prefixOnly && entry.tick >= untilTick)) {
        fail(`expected a rejection ${entry.reason} at tick ${String(entry.tick)}`);
      }
    }
    if (!prefixOnly) {
      for (const entry of this.commands) {
        if (entry.tick > untilTick || (entry.tick === untilTick && !entry.paused)) {
          fail(`a command at tick ${String(entry.tick)} was never applied (run ends at ${String(untilTick)})`);
        }
      }
      for (const expectation of this.expectations) {
        if (expectation.tick > untilTick) fail(`expectation "${expectation.label}" lies after the end of the run`);
      }
    }

    const name = this.name;
    return {
      name, sim, view: sim.view, content, map, mission, events, rejections, checkpoints,
      finalHash: sim.hash(),
      eventsOf: (kind) => events.flatMap((e) => (e.event.kind === kind ? [e.event as Extract<SimEvent, { kind: typeof kind }>] : [])),
      toReplay: () => recordReplay(sim, checkpoints),
    };
  }
}

export function scenario(name: string): Scenario {
  return new Scenario(name);
}

/** Formats a hash the way replay files and logs show it. */
export function hex(hash: number): string {
  return `0x${(hash >>> 0).toString(16).padStart(8, "0")}`;
}
