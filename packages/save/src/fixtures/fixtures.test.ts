// Every save fixture in packages/save/fixtures loads through the migration chain and runs
// 1,000 ticks (SAV-M4, FR-SAVE-09); marked saves are refused by the tools (FR-SAVE-16).
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SAVE_VERSION, loadSim } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { detectCompression } from "../compression";
import { createDevMark, openForTools, refuseDevSave } from "../dev-mark";
import { sealEnvelope } from "../envelope";
import { SAVE_FILE_EXTENSION, envelopeToFile, fileToEnvelope } from "../file";
import type { SaveResult } from "../result";
import { createSaveService } from "../service";
import { createMemoryStorage } from "../storage-memory";
import { content, revive, stamp } from "../test-support";
import { FIXTURE_TICKS, checkFixture, contentOfFile } from "./check";
import { FIXTURE_GRAIN, scriptedCity, scriptedStamp } from "./city";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

function reason(result: SaveResult<unknown>): string {
  return result.ok ? "ok" : result.reason;
}

const compression = detectCompression();
const folder = new URL("../../fixtures/", import.meta.url);
const names = readdirSync(folder).filter((name) => name.endsWith(SAVE_FILE_EXTENSION)).sort();
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(name, folder)));
const city = scriptedCity(content);
const cityDoc: SaveDoc = city.serialize();

async function cityFile(devCommandsUsed: boolean): Promise<Uint8Array> {
  return must(envelopeToFile(must(await sealEnvelope(cityDoc, { ...scriptedStamp(city), devCommandsUsed }, { compression }))));
}

describe("save fixtures", () => {
  it("cover every save version up to the current one", () => {
    const versions = new Set(names.map((name) => Number(/^v([0-9]+)-/.exec(name)?.[1])));
    for (let version = 1; version <= SAVE_VERSION; version++) expect(versions.has(version), `a fixture of version ${String(version)}`).toBe(true);
  });

  it.each(names)("%s loads and runs 1,000 ticks", async (name) => {
    const report = must(await checkFixture(read(name), must(await contentOfFile(read(name), compression)), compression));
    expect(name.startsWith(`v${String(report.header.saveVersion)}-`)).toBe(true);
    expect(report.migratedFrom).toBe(report.header.saveVersion === SAVE_VERSION ? null : report.header.saveVersion);
    expect(report.sim.view.tick).toBe(report.header.tick + FIXTURE_TICKS);
    expect(report.rejected).toBe(0);
  });

  it("the scripted city uses what version 2 added, and a file of it runs on exactly as the city does", async () => {
    expect(city.view.flood.forecast).toBeGreaterThanOrEqual(0);
    expect(Array.from(city.view.grid.layers.fertility).some((value) => value > 0)).toBe(true);
    expect(Array.from(city.view.grid.layers.flood).some((value) => value > 0)).toBe(true);
    expect(city.view.walkers.count).toBeGreaterThan(0);
    const report = must(await checkFixture(await cityFile(false), content, compression));
    const live = revive(cityDoc);
    for (let i = 0; i < FIXTURE_TICKS; i++) live.step();
    expect(report.sim.hash()).toBe(live.hash());
  });

  it("the scripted city uses what version 3 added: a purse with a ledger, a list of allowed kinds and goals", () => {
    expect(city.view.start).toMatchObject({ startTick: 0, startFunds: 1500, sandbox: false, councilPaysWages: true });
    expect(city.view.funds).toBeLessThan(1500);
    expect(city.view.ledger().lastYearTotal + city.view.ledger().thisYearTotal).toBe(city.view.funds - 1500);
    expect(city.view.mission.limited).toBe(true);
    expect([city.view.mission.allowsBuilding("granary"), city.view.mission.allowsBuilding("food_stall")]).toEqual([true, false]);
    expect(city.view.goals().map((goal) => [goal.kind, goal.target, goal.met])).toEqual([["population", 250, false], ["stock", 60, false]]);
    expect(city.view.city().population).toBeGreaterThan(0);
    expect(city.view.devCommandsUsed).toBe(false);
  });

  it("the scripted city uses what version 4 added: the Council's allowance in the ledger, the low line, the gift waiting", () => {
    const allowance = city.view.ledger().lines.find((line) => line.line === "ledger.allowance");
    expect([allowance?.lastYear, allowance?.thisYear]).toEqual([0, 130]);
    // The year's other line is the caravan of version 14: 15 rings of grain sold, a jar for 10 and a donkey for 60.
    expect(city.view.ledger().thisYearTotal).toBe(130 + 15 - 70);
    expect(city.view.mission).toMatchObject({ yearlyAllowance: 130, rescueGiftWaiting: 1500 });
    expect(city.view.city()).toMatchObject({ fundsState: "funds.fine", lowFundsBelow: 100, debtLimit: -100 });
    const doc = city.serialize().city;
    expect([doc.yearlyAllowance, doc.lowFunds, doc.rescueGiftSent]).toEqual([130, 100, 0]);
  });

  it("the scripted city uses what version 5 added: the Council's grain has come to the first granary, nothing more is owed, and the goal is not met by it", async () => {
    const barley = content.goods.findIndex((good) => good.id === "barley");
    const b = city.view.buildings;
    let granary = -1;
    for (let slot = 0; slot < b.slots; slot++) if (b.alive[slot] === 1 && content.buildings[b.kind[slot] ?? -1]?.id === "granary") granary = slot;
    // No stall is allowed in this mission, so the grain lies where the Council put it, with whatever the plot brought.
    expect(b.stock(granary, barley)).toBeGreaterThanOrEqual(FIXTURE_GRAIN);
    expect(city.view.mission.councilGrainWaiting).toBe(0);
    expect(city.serialize().city.councilGrainDue).toBe(0);
    const goal = city.view.goals().find((found) => found.kind === "stock");
    expect(goal?.met).toBe(false);
    expect(goal?.current).toBe(b.stock(granary, barley));
    // The file of this version holds the same city: the field is in the file, and no grain comes a second time.
    const report = must(await checkFixture(read(`v${String(SAVE_VERSION)}-scripted-city.rcsave`), content, compression));
    expect(report.header.saveVersion).toBe(SAVE_VERSION);
    expect(report.sim.view.mission.councilGrainWaiting).toBe(0);
    expect(report.sim.view.goals().find((found) => found.kind === "stock")?.met).toBe(false);
  });

  it("the scripted city uses what version 6 added: debt for some buildings only and one step of each kind, two paid and two open", async () => {
    const report = must(await checkFixture(read("v6-scripted-city.rcsave"), content, compression));
    for (const view of [city.view, report.sim.view]) {
      expect(view.city().debtLimit).toBe(-100);
      expect(view.mission.debtSelective).toBe(true);
      expect([view.spendable("well") - view.funds, view.spendable("house_lot") - view.funds, view.spendable(null) - view.funds]).toEqual([100, 0, 0]);
      expect(view.mission.councilSteps().map((step) => [step.condition, step.rings, step.paid])).toEqual([
        ["population", 40, true], ["watered", 30, false], ["stock", 50, false], ["fire_free_days", 20, true],
      ]);
    }
    expect(city.serialize().city.fireFreeDays).toBeGreaterThan(48);
  });

  it("the scripted city uses what version 7 added: annals of every month, in the file as in the city", async () => {
    const report = must(await checkFixture(read("v7-scripted-city.rcsave"), content, compression));
    for (const view of [city.view, report.sim.view]) {
      const months = view.annals();
      // Tick 10,270 is in the eleventh month; the file has been run on for another month since.
      expect(months.length).toBeGreaterThanOrEqual(10);
      expect(months.slice(0, 10).map((month) => month.month)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      expect(months.reduce((sum, month) => sum + month.came, 0)).toBeGreaterThan(0);
      expect(months[9]).toMatchObject({ posts: 3, stores: 1, stalls: 0, plots: 1 });
      expect(view.trouble).toMatchObject({ stage: "none", stood: false, fewMonths: 0 });
    }
    expect(report.sim.view.annals().slice(0, 10)).toEqual(city.view.annals().slice(0, 10));
  });

  it("the scripted city uses what version 8 added: the Council's question, taken on and still running, in the file as in the city", async () => {
    const report = must(await checkFixture(read("v8-scripted-city.rcsave"), content, compression));
    const question = city.view.mission.question();
    expect(question).toMatchObject({ taken: true, kind: "growth", rings: 40, month: 9 });
    expect(city.view.mission.questions).toEqual({ any: true, fromYear: 2, met: 0, missed: 0, declined: 0 });
    const doc = city.serialize();
    expect([Array.from(doc.city.questionsAsked), doc.idTables.questionKinds]).toEqual([[1, 0], ["stock", "fed", "watered", "growth", "calm"]]);
    // The file has been run on for 1,000 ticks since: the question still stands, or its rings have come.
    const later = report.sim.view.mission;
    expect(later.question()?.target ?? question?.target).toBe(question?.target);
    expect((later.question() === null ? 0 : 1) + later.questions.met).toBe(1);
  });

  it("the scripted city holds what version 9 added at rest, in the file as in the city", async () => {
    const report = must(await checkFixture(read("v9-scripted-city.rcsave"), content, compression));
    for (const sim of [city, report.sim]) {
      const doc = sim.serialize();
      expect(doc.city).toMatchObject({ townRules: 0, taxStep: 2, wageStep: 2, maxFamilies: 0, fullStoreYear: 0, sectorsOff: new Uint8Array(9) });
      expect(Array.from(doc.city.sectorOrder, (sector) => doc.idTables.sectors[sector])).toEqual(content.labour.sectors.map((sector) => sector.id));
      expect(sim.view.treasury()).toBeNull();
    }
  });

  it("the scripted city holds what version 10 added at rest, in the file as in the city", async () => {
    const report = must(await checkFixture(read("v10-scripted-city.rcsave"), content, compression));
    for (const sim of [city, report.sim]) {
      const doc = sim.serialize();
      expect(doc.idTables.bookFields).toEqual(["made", "used", "burnt", "cleared", "sold", "brought"]);
      expect(doc.city.bookNow).toEqual(new Int32Array(6 * content.goods.length));
      expect(doc.city.bookLast).toEqual(new Int32Array(6 * content.goods.length));
      expect(doc.stores.policy.values.length).toBe(0);
      expect(sim.view.goodsBook()).toEqual([]);
    }
  });

  it("the scripted city holds what version 11 added at rest, in the file as in the city", async () => {
    const report = must(await checkFixture(read("v11-scripted-city.rcsave"), content, compression));
    for (const sim of [city, report.sim]) {
      const doc = sim.serialize();
      expect([doc.idTables.strands, doc.idTables.knots]).toEqual([[], []]);
      expect(doc.city.orderGoods).toEqual(new Uint8Array(content.goods.length));
      expect([doc.city.knotsOn.length, doc.city.orderTerms.length, doc.city.orderNext, doc.city.waveFamilies]).toEqual([0, 0, 0, 0]);
      expect(sim.view.mission.strands()).toEqual([]);
    }
  });

  it("the scripted city uses what version 12 added: a store turned as it was placed, a post turned later, the rest at their roads", async () => {
    const report = must(await checkFixture(read("v12-scripted-city.rcsave"), content, compression));
    for (const { view } of [city, report.sim]) {
      const b = view.buildings;
      const rows: (number | string)[][] = [];
      for (let slot = 0; slot < b.slots; slot++) {
        if (b.alive[slot] === 1 && (b.turnPlusOne[slot] ?? 0) !== 0) rows.push([content.buildings[b.kind[slot] ?? -1]?.id ?? "", b.w[slot] ?? 0, b.h[slot] ?? 0, b.turnPlusOne[slot] ?? 0]);
      }
      expect(rows).toContainEqual(["granary", 3, 2, 4]);
      expect(rows).toContainEqual(["watch_post", 1, 1, 2]);
      // The order that was waiting has been carried out in the file's city, with its heading.
      expect(rows.filter(([kind]) => kind === "house_lot")).toEqual(view === city.view ? [] : [["house_lot", 2, 2, 3]]);
      expect(rows).toHaveLength(view === city.view ? 2 : 3);
    }
  });

  it("the scripted city uses what version 14 added: a caravan by the granary, a treat handed out and a donkey in the yard, in the file as in the city", async () => {
    const report = must(await checkFixture(read("v14-scripted-city.rcsave"), content, compression));
    expect(city.view.mission.visitors()).toMatchObject({ stage: "standing", offer: { theirs: 150 - 15 + 70 } });
    for (const { view } of [city, report.sim]) {
      const b = view.buildings;
      const slot = Array.from(b.packAnimal).indexOf(1);
      expect([content.buildings[b.kind[slot] ?? -1]?.id, b.alive[slot]]).toEqual(["granary", 1]);
      expect(view.mission.treat()).not.toBeNull();
      expect(view.ledger().lines.find((line) => line.line === "ledger.trade")).toBeDefined();
    }
  });

  it("the town of mission 2 uses all of what versions 9 to 11 added, and data set 1 refuses it", async () => {
    const file = read("v11-mission-2.rcsave");
    const own = must(await contentOfFile(file, compression));
    const { doc, header } = must(await openForTools(file, { compression }));
    expect(header.missionId).toBe("m02_clay_and_reed");
    const { view } = loadSim(own, doc);
    expect(view.treasury()).toMatchObject({ hall: "working" });
    expect(view.goodsBook().some((row) => row.made > 0 && row.used > 0)).toBe(true);
    expect(view.mission.strands().flatMap((strand) => strand.knots).some((knot) => knot.tied)).toBe(true);
    const orders = view.ledger().lines.find((line) => line.line === "ledger.orders");
    expect((orders?.lastYear ?? 0) + (orders?.thisYear ?? 0)).toBeGreaterThan(0);
    expect(view.mission.wave()).toMatchObject({ families: 10 });
    expect(reason(await checkFixture(file, content, compression))).toBe("save.corrupt.badDocument");
  });

  it("the scripted city holds what version 15 added at rest: its caravan brings no goods, in the file as in the city", async () => {
    const report = must(await checkFixture(read("v15-scripted-city.rcsave"), content, compression));
    for (const sim of [city, report.sim]) {
      const { callers, wareKinds, numbers } = sim.serialize().systems.visitors;
      expect(Array.from(callers[0]?.wares ?? [])).toEqual([0, 10, 20, 10, 48, 0, 0, 0, 1, 60, 0, 0, 0, 0, 0, 0]);
      expect(wareKinds).toEqual(["treat", "pack_animal", "good"]);
      expect([numbers.loadLeft, callers[0]?.giftGiven]).toEqual([0, 0]);
    }
  });

  it("the town of mission 2 uses what version 15 added: the first sack and the barley bought are in the book of goods", async () => {
    const file = read("v15-mission-2.rcsave");
    const own = must(await contentOfFile(file, compression));
    const { doc } = must(await openForTools(file, { compression }));
    const { view } = loadSim(own, doc);
    const barley = own.goods.findIndex((good) => good.id === "barley");
    const { numbers, callers } = doc.systems.visitors;
    expect([numbers.stage, callers[0]?.giftGiven]).toEqual([3, 1]);
    expect(numbers.loadLeft).toBeLessThanOrEqual(45);
    expect(view.goodsBook()[barley]?.broughtNow).toBeGreaterThanOrEqual(15);
    expect(view.mission.visitors()?.offer).toMatchObject({ sells: [], buys: [{ ware: "good", good: barley, load: numbers.loadLeft }] });
  });

  it("a caravan that stands in a town of version 15 can be let buy (D_naveth_buys_wares): it has its purse at once, and the town goes on from its save", async () => {
    const file = read("v15-mission-2.rcsave");
    const own = must(await contentOfFile(file, compression));
    const sim = loadSim(own, must(await openForTools(file, { compression })).doc);
    expect(sim.view.mission.canLetBuy()).toBeNull();
    sim.enqueue({ kind: "letVisitorsBuy" });
    expect(sim.applyCommands().rejected).toEqual([]);
    // What the town paid for the 15 of barley is in it as well.
    expect(sim.view.mission.visitors()?.offer).toMatchObject({ theirs: 200 + 15 * 4, sells: [{ price: 7 }, { price: 8 }, { price: 3 }] });
    const again = loadSim(own, sim.serialize());
    for (const one of [sim, again]) for (let i = 0; i < 2000; i++) one.step();
    expect(again.hash()).toBe(sim.hash());
  });

  it("the finished Naveth uses what version 16 added: two callers, the second here with a deal behind them, the first waiting outside", async () => {
    const report = must(await checkFixture(read("v16-naveth-visited.rcsave"), content, compression));
    const { callers, waiting, numbers } = report.sim.serialize().systems.visitors;
    expect(callers.map(({ months }) => Array.from(months))).toEqual([[8], [4]]);
    expect(callers.map(({ purseNext }) => purseNext)[1]).toBe(150);
    expect([numbers.turn, Array.from(waiting)]).toEqual([1, [0]]);
    expect(report.sim.view.mission.status).toBe("governing");
    expect(report.sim.view.mission.treat()).not.toBeNull();
  });

  it("the town of mission 2 uses what version 17 added: guests stand by the granary, were answered, and their sapling is planted", async () => {
    const file = read("v17-guests-mission-2.rcsave");
    const own = must(await contentOfFile(file, compression));
    const { doc } = must(await openForTools(file, { compression }));
    const { guests } = doc.systems;
    expect(guests.peoples.map(({ visits }) => visits)).toEqual([1, 1, 1]);
    expect([guests.numbers.answered, guests.trees.length]).toEqual([1, 1]);
    const { view } = loadSim(own, doc);
    expect(view.mission.guests()).toMatchObject({ stage: "standing", answered: 0, visits: 1 });
    // A town without guests keeps an empty section.
    const { doc: plain } = must(await openForTools(read("v17-scripted-city.rcsave"), { compression }));
    expect([plain.systems.guests.peoples, plain.systems.guests.trees]).toEqual([[], []]);
  });

  it("the town of mission 2 uses what version 19 added: people of every age, children born here, and some who look for a home", async () => {
    const file = read("v19-families-mission-2.rcsave");
    const own = must(await contentOfFile(file, compression));
    const { doc } = must(await openForTools(file, { compression }));
    const { view } = loadSim(own, doc);
    const families = view.families();
    expect(families).toMatchObject({ stage: "on", sinceYear: 7, firstBorn: true });
    expect((families?.children ?? 0) + (families?.grown ?? 0) + (families?.old ?? 0)).toBe(view.city().population);
    expect(families?.seekers).toBeGreaterThan(0);
    expect(view.mission.status).toBe("governing");
  });

  it("the town of mission 3 uses what version 20 added: three crops, a lodge with crews on the road, and the second stage of a stair", async () => {
    const file = read("v20-mission-3.rcsave");
    const own = must(await contentOfFile(file, compression));
    const { doc } = must(await openForTools(file, { compression }));
    const { buildings, works } = loadSim(own, doc).view;
    const slots = Array.from({ length: buildings.slots }, (_, slot) => slot).filter((slot) => buildings.alive[slot] === 1);
    const crops = slots.map((slot) => works.crop(slot)?.now).filter((good) => good !== undefined);
    expect(new Set(crops).size).toBe(3);
    expect(slots.flatMap((slot) => works.lodge(slot)?.crews ?? []).some((crew) => crew.out)).toBe(true);
    const [site] = slots.flatMap((slot) => works.site(slot) ?? []);
    expect(site).toMatchObject({ stage: 1, complete: false });
    expect(site?.stages[1]?.labourDone).toBeGreaterThan(0);
  });

  it("the scripted city uses what version 21 added: a request half met, the terms of the share and of a route", async () => {
    const { doc } = must(await openForTools(read("v21-scripted-city.rcsave"), { compression }));
    for (const { mission } of [city.view, loadSim(content, doc).view]) {
      expect(mission.request()).toMatchObject({ from: "naveth", taken: true, units: 40, sent: 4, rings: 90 });
      expect(mission.word()).toMatchObject({ kept: 0, broken: 0 });
      expect(mission.trade()).toMatchObject({ routes: [{ partner: "karsh_heights", open: false, refused: "reject.route.noRest" }], policies: [{ policy: "export", units: 90, promised: 36 }] });
      expect(mission.share()).toEqual({ percent: 40, due: 0, lastYear: 0, years: 0 });
    }
  });

  it("the check fails for a damaged file and for a city the core refuses", async () => {
    const file = await cityFile(false);
    expect(reason(await checkFixture(file.subarray(0, file.length - 9), content, compression))).toBe("save.corrupt.truncated");
    const broken = { ...cityDoc, city: { ...cityDoc.city, tick: -1 } };
    const sealed = await sealEnvelope(broken, stamp(1), { compression });
    expect(reason(sealed)).toBe("save.unsupported.notEncodable");
    const noOccupants = { ...cityDoc, grid: { ...cityDoc.grid, layers: { ...cityDoc.grid.layers, occupant: new Int32Array(40 * 32).fill(-1) } } };
    const odd = must(envelopeToFile(must(await sealEnvelope(noOccupants, stamp(1), { compression }))));
    expect(reason(await checkFixture(odd, content, compression))).toBe("save.corrupt.badDocument");
  });
});

describe("developer mark", () => {
  it("is refused by the fixture check and by anything else that opens a save for a tool", async () => {
    const marked = await cityFile(true);
    expect(reason(await checkFixture(marked, content, compression))).toBe("save.unsupported.devCommands");
    expect(reason(await openForTools(marked, { compression }))).toBe("save.unsupported.devCommands");
    expect(reason(refuseDevSave(must(fileToEnvelope(marked))))).toBe("save.unsupported.devCommands");
    expect(reason(await openForTools(await cityFile(false), { compression }))).toBe("ok");
  });

  it("can be set and never cleared, and comes back with the save", async () => {
    const fresh = createDevMark();
    expect(fresh.used).toBe(false);
    fresh.set();
    fresh.set();
    expect(fresh.used).toBe(true);
    expect(() => Object.assign(fresh, { used: false })).toThrow(TypeError);
    expect(fresh.used).toBe(true);

    const service = createSaveService({ storage: createMemoryStorage(), compression });
    must(await service.save("a", cityDoc, stamp(1, { devCommandsUsed: fresh.used })));
    const loaded = must(await service.load("a"));
    expect(createDevMark(loaded.header).used).toBe(true);
    // Still there after a trip through a file; the player may load it, tools may not use it.
    const imported = must(await service.importSave(must(await service.exportSave("a")).fileBytes));
    expect(imported.slot.header?.flags.devCommandsUsed).toBe(true);
  });
});
