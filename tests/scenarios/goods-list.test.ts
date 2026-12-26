// The goods list changed (decision D_goods_own_chains): fowl and jewellery left it, silt,
// dried fish and name cords joined it, 24 goods became 25. The state hash covers the width
// of the stock table, so every golden hash changed with it. This file is the proof that
// nothing else did:
//
//   1. the same commands played under the old list and under today's give the same city at
//      every checkpoint, apart from the goods table itself: the recorded "first streets"
//      run, and mission 1 as the scripted settler plays it, month by month;
//   2. every save fixture, all written before the change, loads under today's list and runs
//      on exactly as it does under the list it was written with;
//   3. a save that HOLDS a good which no longer exists loads once that stock is dropped,
//      and the count of what was dropped is reported.
//
// The old list is tests/fixtures/goods-list-before-own-chains.json: a record for this file,
// never loaded by the game.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileContent, loadBaseContent, rawBaseContent } from "../../packages/content/src/index";
import type { ContentDb, MapDoc, MissionDef, RawContent } from "../../packages/content/src/index";
import { decodeMap, joinMapForSim } from "../../packages/map-tools/src/index";
import { RETIRED_GOODS, detectCompression, dropRetiredGoods, openEnvelope, openForTools, sealEnvelope } from "../../packages/save/src/index";
import type { SaveResult } from "../../packages/save/src/index";
import { SimLoadError, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command, SaveDoc, Sim } from "../../packages/sim-core/src/index";
import { runSettler } from "../../tools/settler/src/index";
import type { World } from "../../tools/settler/src/index";
import { SANDBOX_MISSION, mapFromRows, placeBuilding, placeRoad, slotAt } from "./dsl";
import { FIRST_STREETS_CHECKPOINT_EVERY, firstStreetsMap } from "./first-streets";

interface OldList { readonly tier8AddsGoods: readonly string[]; readonly goods: { readonly kinds: readonly { readonly id: string }[] } }
interface LoggedCommand { readonly tick: number; readonly command: Command }

const read = (path: string): Uint8Array => new Uint8Array(readFileSync(new URL(path, import.meta.url)));
const readJson = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

const oldList = readJson("../fixtures/goods-list-before-own-chains.json") as OldList;

/** Today's data with the goods list, and the good of the top housing tier, as they were. */
function rawWithOldGoods(): RawContent {
  const housing = structuredClone(rawBaseContent.housing) as { tiers: { addsGoods?: string[] }[] };
  const top = housing.tiers[housing.tiers.length - 1];
  if (top === undefined) throw new Error("test: no housing tiers");
  top.addsGoods = [...oldList.tier8AddsGoods];
  return { ...rawBaseContent, goods: [oldList.goods], housing };
}

const now: ContentDb = loadBaseContent();
const before: ContentDb = compileContent(rawWithOldGoods());

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

/**
 * A city's whole saved state with every good written as its id, so that two cities whose
 * goods tables differ in order or length can be compared cell by cell. The four places a
 * save holds a good index are the four that the core remaps on load (serialize/decode.ts):
 * stock cells, a plot's crop, a walker's load and the subject of a stock goal.
 */
function comparable(sim: Sim, content: ContentDb): unknown {
  const doc = sim.serialize();
  const goods = doc.idTables.goods;
  const idOf = (plusOne: number): string => (plusOne === 0 ? "" : goods[plusOne - 1] ?? `?${String(plusOne)}`);
  const { stock } = doc.stores;
  const cells: string[] = [];
  for (let i = 0; i < stock.slots.length; i++) cells.push(`${String(stock.slots[i]).padStart(6, "0")} ${idOf((stock.columns[i] as number) + 1)} ${String(stock.values[i])}`);
  cells.sort();
  const byGood = (book: Int32Array): string[] => Array.from(book).flatMap((units, cell) => (units === 0 ? [] : [`${String((cell / goods.length) | 0)} ${idOf((cell % goods.length) + 1)} ${String(units)}`])).sort();
  const policies = Array.from(doc.stores.policy.slots, (slot, i) => `${String(slot).padStart(6, "0")} ${idOf((doc.stores.policy.columns[i] as number) + 1)} ${String(doc.stores.policy.values[i])}`).sort();
  const goals: (number | string)[] = Array.from(doc.city.goals);
  const stockGoal = doc.idTables.goalKinds.indexOf("stock");
  for (let k = 0; k + 2 < goals.length; k += 3) if (goals[k] === stockGoal) goals[k + 1] = idOf(goals[k + 1] as number);
  const view = sim.view;
  return {
    seen: {
      tick: view.tick, funds: view.funds, city: view.city(), goals: view.goals().map((goal) => ({ ...goal, good: content.goods[goal.good]?.id ?? "" })), ledger: view.ledger(),
      flood: { strength: view.flood.strength, forecast: view.flood.forecast, level: view.flood.levelFp },
      mission: { status: view.mission.status, wonTick: view.mission.wonTick },
      buildings: view.buildings.count, walkers: view.walkers.count,
    },
    saved: {
      ...doc,
      contentVersion: "",
      idTables: { ...doc.idTables, goods: [] },
      buildings: { ...doc.buildings, columns: { ...doc.buildings.columns, cropPlusOne: Array.from(doc.buildings.columns["cropPlusOne"] ?? [], idOf) } },
      walkers: { ...doc.walkers, columns: { ...doc.walkers.columns, goodPlusOne: Array.from(doc.walkers.columns["goodPlusOne"] ?? [], idOf) } },
      // The book of goods, the stores' rules and the goods of an order have a cell for every good of the list: all by id.
      city: { ...doc.city, goals, bookNow: byGood(doc.city.bookNow), bookLast: byGood(doc.city.bookLast), orderGoods: Array.from(doc.city.orderGoods).flatMap((flag, good) => (flag === 0 ? [] : [idOf(good + 1)])).sort() },
      stores: { ...doc.stores, policy: policies, stock: cells },
    },
  };
}

/** Units of one good in all buildings together. */
function unitsOf(sim: Sim, content: ContentDb, id: string): number {
  const good = content.goods.findIndex((g) => g.id === id);
  if (good < 0) return 0;
  let sum = 0;
  for (let slot = 0; slot < sim.view.buildings.slots; slot++) sum += sim.view.buildings.stock(slot, good);
  return sum;
}

/**
 * Plays a command log as the replay runner does (all commands of a tick, then the step) and
 * notes the comparable city whenever the tick counter stands on a multiple of `every`, and
 * at the end.
 */
function play(content: ContentDb, map: MapDoc, mission: MissionDef, seed: number, log: readonly LoggedCommand[], endTick: number, every: number): { at: number[]; cities: unknown[]; sim: Sim } {
  const sim = createSim(content, map, mission, seed);
  const at: number[] = [];
  const cities: unknown[] = [];
  let next = 0;
  for (;;) {
    const tick = sim.view.tick;
    let queued = 0;
    while (next < log.length && (log[next] as LoggedCommand).tick === tick) {
      if (!sim.enqueue((log[next] as LoggedCommand).command).queued) throw new Error(`test: command ${String(next)} was not taken`);
      next++;
      queued++;
    }
    if (queued > 0 && sim.applyCommands().rejected.length > 0) throw new Error(`test: a command of tick ${String(tick)} was refused`);
    if (tick % every === 0 || tick >= endTick) {
      at.push(tick);
      cities.push(comparable(sim, content));
    }
    if (tick >= endTick) break;
    sim.step();
  }
  if (next !== log.length) throw new Error("test: commands were left over");
  return { at, cities, sim };
}

describe("the old goods list and today's", () => {
  it("differ as the decision says: two goods left, three joined, barley is still the first", () => {
    const was = before.goods.map((g) => g.id);
    const is = now.goods.map((g) => g.id);
    expect([was.length, is.length]).toEqual([24, 25]);
    expect(was.filter((id) => !is.includes(id))).toEqual(["fowl", "jewellery"]);
    expect(is.filter((id) => !was.includes(id)).sort()).toEqual(["dried_fish", "name_cords", "silt"]);
    expect(was.filter((id) => !is.includes(id))).toEqual([...RETIRED_GOODS]);
    expect([was[0], is[0]]).toEqual(["barley", "barley"]);
    // Every good both lists know kept its category and its price.
    for (const good of before.goods) {
      const today = now.goods.find((g) => g.id === good.id);
      if (today !== undefined) expect([today.category, today.basePrice], good.id).toEqual([good.category, good.basePrice]);
    }
    expect(before.dataVersion).not.toBe(now.dataVersion);
  });
});

describe("the same commands under the old list and under today's give the same city", () => {
  it("the recorded first streets run, at every checkpoint", () => {
    const golden = readJson("../replays/m0-first-streets.replay.json") as { seed: number; endTick: number; commands: LoggedCommand[] };
    const map = firstStreetsMap();
    const old = play(before, map, SANDBOX_MISSION, golden.seed, golden.commands, golden.endTick, FIRST_STREETS_CHECKPOINT_EVERY);
    const today = play(now, map, SANDBOX_MISSION, golden.seed, golden.commands, golden.endTick, FIRST_STREETS_CHECKPOINT_EVERY);
    expect(today.at).toEqual(old.at);
    expect(today.at.length).toBeGreaterThanOrEqual(7);
    for (let i = 0; i < today.at.length; i++) expect(today.cities[i], `tick ${String(today.at[i])}`).toEqual(old.cities[i]);
    // Only the hash tells them apart: it covers the width of the stock table.
    expect(today.sim.hash()).not.toBe(old.sim.hash());
  });

  it("the comparison has teeth: another seed, or one changed rule value, gives a different city", () => {
    const golden = readJson("../replays/m0-first-streets.replay.json") as { seed: number; endTick: number; commands: LoggedCommand[] };
    const map = firstStreetsMap();
    const today = play(now, map, SANDBOX_MISSION, golden.seed, golden.commands, golden.endTick, FIRST_STREETS_CHECKPOINT_EVERY);
    const otherSeed = play(now, map, SANDBOX_MISSION, golden.seed + 1, golden.commands, golden.endTick, FIRST_STREETS_CHECKPOINT_EVERY);
    expect(otherSeed.cities[otherSeed.cities.length - 1]).not.toEqual(today.cities[today.cities.length - 1]);
    const walkers = structuredClone(rawBaseContent.walkers[0]) as Record<string, unknown>;
    walkers["ticksPerTile"] = (walkers["ticksPerTile"] as number) + 1;
    const slower = compileContent({ ...rawWithOldGoods(), walkers: [walkers] });
    const slow = play(slower, map, SANDBOX_MISSION, golden.seed, golden.commands, golden.endTick, FIRST_STREETS_CHECKPOINT_EVERY);
    expect(slow.cities[slow.cities.length - 1]).not.toEqual(today.cities[today.cities.length - 1]);
  });

  it("mission 1 as the scripted settler plays it, month by month for three years", () => {
    const folder = "../../packages/content/data/missions/m01_first_furrow/";
    const decoded = decodeMap(readFileSync(new URL(`${folder}map.json`, import.meta.url), "utf8"), read(`${folder}layers.bin`));
    if (!decoded.ok) throw new Error(decoded.reason);
    const plan = readJson(`${folder}settler-plan.json`);
    const worldOf = (content: ContentDb): World => {
      const mission = content.missions.find((m) => m.id === "m01_first_furrow");
      if (mission === undefined) throw new Error("test: no mission 1");
      const joined = joinMapForSim(content, decoded.value, mission);
      if (!joined.ok) throw new Error(joined.reason);
      return { start: joined.value, plan } as World;
    };
    const years = 3;
    const oldWorld = worldOf(before);
    const newWorld = worldOf(now);

    // The settler decides from what it sees, so it must decide the same under both lists.
    const oldRun = runSettler(oldWorld, 1, { years });
    const newRun = runSettler(newWorld, 1, { years });
    const log = newRun.sim.view.commandLog;
    expect(log.length).toBeGreaterThan(30);
    expect(log).toEqual(oldRun.sim.view.commandLog);
    expect(newRun.report.wonTick).toBe(oldRun.report.wonTick);
    expect(newRun.report.yearly).toEqual(oldRun.report.yearly);
    expect(newRun.report.goals).toEqual(oldRun.report.goals);
    expect(comparable(newRun.sim, now)).toEqual(comparable(oldRun.sim, before));

    // And its commands, played again, give the same city on the first day of every month.
    const calendar = now.calendar;
    const month = calendar.ticksPerDay * calendar.daysPerMonth;
    const endTick = newRun.sim.view.tick;
    const old = play(oldWorld.start.content, oldWorld.start.map, oldWorld.start.mission, 1, log, endTick, month);
    const today = play(newWorld.start.content, newWorld.start.map, newWorld.start.mission, 1, log, endTick, month);
    expect(today.at).toEqual(old.at);
    // The mission opens after the Swell of its first year, so three calendar years hold a few months fewer.
    expect(today.at.length).toBeGreaterThanOrEqual((years - 1) * calendar.months.length + 4);
    for (let i = 0; i < today.at.length; i++) expect(today.cities[i], `tick ${String(today.at[i])}`).toEqual(old.cities[i]);
    expect(comparable(today.sim, now)).toEqual(comparable(newRun.sim, now));
    // The town really was played: people, barley in store, money spent.
    expect(today.sim.view.city().population).toBeGreaterThan(100);
    expect(unitsOf(today.sim, now, "barley")).toBeGreaterThan(0);
    expect(unitsOf(today.sim, now, "barley")).toBe(unitsOf(old.sim, before, "barley"));
  }, 240000);
});

describe("saves written before the change", () => {
  const folder = "../../packages/save/fixtures/";
  // Towns of mission 1's data: those of later missions came long after the list changed, and data set 1 refuses it.
  const names = readdirSync(new URL(folder, import.meta.url)).filter((name) => name.endsWith(".rcsave") && !/-mission-[2-9]\.rcsave$/.test(name)).sort();
  const compression = detectCompression();

  it("are the fixtures up to version 5, and they name the old list", async () => {
    expect(names.length).toBeGreaterThanOrEqual(4);
    const newest = must(await openForTools(read(`${folder}${names.filter((name) => name < "v6").pop() as string}`), { compression }));
    expect(newest.doc.idTables.goods).toEqual(before.goods.map((g) => g.id));
    expect(newest.doc.idTables.goods).toContain("fowl");
    expect(newest.doc.idTables.goods).toContain("jewellery");
  });

  it.each(names)("%s loads under today's list and runs 1,000 ticks exactly as under the old one", async (name) => {
    const file = read(`${folder}${name}`);
    // Each city gets its own decoded document: loading may keep parts of it.
    const old = loadSim(before, must(await openForTools(file, { compression })).doc);
    const opened = must(await openForTools(file, { compression })).doc;
    const cleared = dropRetiredGoods(opened, now);
    expect(cleared.dropped).toEqual([]);
    expect(cleared.doc).toBe(opened);
    const today = loadSim(now, cleared.doc);
    expect(comparable(today, now)).toEqual(comparable(old, before));
    for (let tick = 1; tick <= 1000; tick++) {
      old.step();
      today.step();
      if (tick % 100 === 0) expect(comparable(today, now), `${name} after ${String(tick)} ticks`).toEqual(comparable(old, before));
    }
    expect(today.debugCheck()).toEqual([]);
    expect(unitsOf(today, now, "barley")).toBe(unitsOf(old, before, "barley"));
    // A save written today names today's list, and loads back.
    const again = today.serialize();
    expect(again.idTables.goods).toEqual(now.goods.map((g) => g.id));
    expect(comparable(loadSim(now, again), now)).toEqual(comparable(today, now));
  }, 120000);
});

describe("a save that holds a good which no longer exists", () => {
  /** A granary under the old list, filled by the developer command: barley first, then fowl on top is refused (full), so two granaries. */
  function oldCityWithFowl(): Sim {
    const rows = new Array<string>(12).fill(".".repeat(20));
    const sim = createSim(before, mapFromRows("retired-goods", rows), SANDBOX_MISSION, 7);
    for (const command of [
      placeRoad("road_dirt", [1, 5], [18, 5]),
      placeBuilding("granary", 3, 6), placeBuilding("granary", 8, 6), placeBuilding("granary", 13, 6),
      { kind: "devFillStorage", x: 3, y: 6, good: "barley" } as Command,
      { kind: "devFillStorage", x: 8, y: 6, good: "fowl" } as Command,
      { kind: "devFillStorage", x: 13, y: 6, good: "fowl" } as Command,
    ]) {
      if (!sim.enqueue(command).queued) throw new Error("test: command not taken");
    }
    const applied = sim.applyCommands();
    if (applied.rejected.length > 0) throw new Error(`test: ${String(applied.rejected[0]?.reason)}`);
    for (let i = 0; i < 40; i++) sim.step();
    return sim;
  }

  function loadFailure(content: ContentDb, doc: SaveDoc): string {
    try {
      loadSim(content, doc);
      return "loaded";
    } catch (error) {
      return error instanceof SimLoadError ? `${error.code}: ${error.message}` : String(error);
    }
  }

  it("is refused as it is, loads once that stock is dropped, and the count is reported", async () => {
    const old = oldCityWithFowl();
    const barley = unitsOf(old, before, "barley");
    const fowl = unitsOf(old, before, "fowl");
    expect(barley).toBeGreaterThan(0);
    expect(fowl).toBeGreaterThan(barley);

    // Through a real envelope, as the game stores it.
    const sealed = must(await sealEnvelope(old.serialize(), {
      gameVersion: "0.0.0-test", createdAt: 1, slotKind: "manual", calendar: { yearIndex: 0, monthIndex: 0, dayIndex: 1 }, population: 0,
      playtimeMs: 0, devCommandsUsed: true,
    }, { compression: detectCompression() }));
    const doc = must(await openEnvelope(sealed, { compression: detectCompression() })).doc;

    expect(loadFailure(now, doc)).toMatch(/^load\.unknownContentId: .*fowl/);
    const cleared = dropRetiredGoods(doc, now);
    expect(cleared.dropped).toEqual([{ good: "fowl", units: fowl, places: 2 }]);
    expect(cleared.doc).not.toBe(doc);
    // The document that came in is not changed.
    expect(loadFailure(now, doc)).toMatch(/^load\.unknownContentId/);

    const today = loadSim(now, cleared.doc);
    expect(unitsOf(today, now, "barley")).toBe(barley);
    expect(today.view.buildings.count).toBe(old.view.buildings.count);
    expect(today.view.tick).toBe(old.view.tick);
    let stockNow = 0;
    for (let slot = 0; slot < today.view.buildings.slots; slot++) for (let g = 0; g < now.goods.length; g++) stockNow += today.view.buildings.stock(slot, g);
    expect(stockNow).toBe(barley);
    for (let i = 0; i < 1000; i++) today.step();
    expect(today.debugCheck()).toEqual([]);
    expect(unitsOf(today, now, "barley")).toBe(barley);

    // Under the list the save was written with, nothing is dropped.
    expect(dropRetiredGoods(doc, before).dropped).toEqual([]);
    expect(loadFailure(before, doc)).toBe("loaded");
    // The granaries that held the fowl are still there, empty.
    expect(today.view.buildings.stockTotal(slotAt(today.view, 8, 6))).toBe(0);
    expect(today.view.buildings.stockTotal(slotAt(today.view, 3, 6))).toBe(barley);
  });

  it("only goods on the retired list are dropped: any other unknown id stays an error", () => {
    const doc = oldCityWithFowl().serialize();
    const renamed: SaveDoc = { ...doc, idTables: { ...doc.idTables, goods: doc.idTables.goods.map((id) => (id === "fowl" ? "pheasant" : id)) } };
    expect(dropRetiredGoods(renamed, now)).toEqual({ doc: renamed, dropped: [] });
    expect(loadFailure(now, renamed)).toMatch(/^load\.unknownContentId: .*pheasant/);
    // Jewellery, the other retired good, in two places, beside goods that stay.
    const stock = doc.stores.stock;
    const jewellery = doc.idTables.goods.indexOf("jewellery");
    const withJewels: SaveDoc = {
      ...doc,
      stores: {
        ...doc.stores,
        stock: {
          width: stock.width,
          slots: Int32Array.from([...stock.slots, 9, 9]),
          columns: Uint8Array.from([...stock.columns, 0, jewellery]),
          values: Uint16Array.from([...stock.values, 3, 4]),
        },
      },
    };
    const cleared = dropRetiredGoods(withJewels, now);
    expect(cleared.dropped.map((row) => [row.good, row.places])).toEqual([["fowl", 2], ["jewellery", 1]]);
    expect(cleared.dropped[1]?.units).toBe(4);
    expect(cleared.doc.stores.stock.slots.length).toBe(withJewels.stores.stock.slots.length - 3);
    // A document with a damaged stock section is handed on untouched, for the core to refuse.
    const damaged = { ...doc, stores: { ...doc.stores, stock: { ...stock, values: new Uint16Array(1) } } } as SaveDoc;
    expect(dropRetiredGoods(damaged, now).doc).toBe(damaged);
  });
});
