// The visiting caravan between the simulation and the screen (D_visiting_caravan): the card that
// leads to its shop, the shop that never opens by itself and stops the clock while it is open, the
// words after a deal and when they leave, what a clearing says of a donkey, and their words. On a small strict town.
import { loadContentFor, textCatalogues, type ContentDb, type MissionDef, type MissionSpec } from "@rc/content";
import { createSim, loadSim, type Command, type Sim } from "@rc/sim-core";
import { createFormatter, type GuidanceSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import type { TownNote } from "../campaign";
import { createGameLoop } from "../loop/gameLoop";
import { createSimBridge } from "../loop/simBridge";
import { content, fakeClock, manualFrames, mapFromRows, rowPath } from "../loop/testSupport";
import { createDemolishCount } from "../tools/clearing";
import { createGuidance } from "./guidance";
import { callersToAdmit, spanOfDays } from "./visitors";

const ROWS = Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`);
const TICKS_PER_DAY = content.calendar.ticksPerDay;
const CONTENT: ContentDb = content;
const barley = content.goods.findIndex((good) => good.id === "barley");
const STAY = 12;
const DONKEY: Command = { kind: "tradeWithVisitors", sell: [], buy: [{ ware: "pack_animal", units: 1 }] };
const JAR: Command = { kind: "tradeWithVisitors", sell: [], buy: [{ ware: "treat", units: 1 }] };

/** The caravan every town below receives from the second month on, unless it is given another. */
const IMREL = {
      fromYear: 1, fromMonth: 1, months: content.calendar.months.map((_, month) => month), waitDays: 24, stayDays: STAY, residents: 1, walker: content.walkers.kinds.findIndex((kind) => kind.id === "drover"),
      purseFirst: 150, purseStep: 50, purseMost: 300, buys: [{ good: barley, price: 3 }],
  wares: [{ kind: "treat", good: -1, price: 10, residents: 20, mood: 10, days: 48 }, { kind: "pack_animal", good: -1, price: 60, residents: 0, mood: 0, days: 0 }],
};
/** A town with houses, water and a granary, on which a caravan calls. */
function town(data: ContentDb = content, visitors: object = IMREL, more: object = {}): Sim {
  const sim = createSim(data, mapFromRows("caravan-town", ROWS), { id: "caravan-town", startFunds: 3000, visitors, ...more } as unknown as MissionDef, 7);
  const orders: Command[] = [
    { kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) }, { kind: "placeLots", building: "house_lot", x0: 12, y0: 9, x1: 21, y1: 10 },
    { kind: "placeBuilding", building: "well", x: 20, y: 7 }, { kind: "placeBuilding", building: "granary", x: 10, y: 9 },
  ];
  for (const order of orders) sim.enqueue(order);
  expect(sim.applyCommands().rejected).toEqual([]);
  return sim;
}

function shell(sim: Sim, content: ContentDb = CONTENT, more: { readonly saved?: unknown; readonly homeNote?: TownNote } = {}) {
  const clock = fakeClock();
  const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs });
  const guidance = createGuidance({
    view: sim.view, content, mission: content.missions[0] as MissionSpec, loop, clock, time: loop, continued: true,
    ...more, moveView: () => undefined, select: () => undefined, caravanPicture: (category, id) => (id === "dates" ? null : `${category}/${id}`),
  });
  let last: GuidanceSample | null = null;
  guidance.subscribe((sample) => (last = sample));
  const sample = (): GuidanceSample => last as unknown as GuidanceSample;
  const run = (days: number): void => {
    for (let i = 0; i < days * TICKS_PER_DAY; i++) {
      clock.advance(content.calendar.tickMs);
      loop.frame();
    }
  };
  const cards = () => [...sample().herald.cards, ...(sample().herald.chips ?? [])].filter((card) => card.topic.startsWith("caravan."));
  const arrived = (): void => {
    for (let i = 0; i < 90 && sample().visitors?.stage !== "standing"; i++) run(1);
    expect(sample().visitors).toMatchObject({ stage: "standing", open: false });
  };
  return { sim, loop, guidance, run, sample, cards, arrived };
}

describe("the caravan on its way to the player", () => {
  it("comes as a notice with a place, no shop opens by itself, and the clock runs on", () => {
    const { arrived, loop, cards, sample } = shell(town());
    expect(sample().visitors ?? null).toBeNull();
    arrived();
    expect(loop.paused).toBe(false);
    expect(cards().map((card) => [card.topic, card.severity, card.hasPlace])).toEqual([["caravan.here", "notice", true]]);
    expect(sample().visitors).toMatchObject({
      face: "people/drover_face", goods: [{ id: "barley", picture: "goods/barley" }],
      // A picture the kit does not have is null: the shop draws a sign.
      wares: [{ nameKey: "shop.ware.treat", picture: null }, { nameKey: "shop.ware.pack_animal", picture: "people/pack_donkey" }],
      treatLasts: { key: "guide.span.months", count: 2 }, treatedDays: 0, lowPurse: 0,
    });
  });

  it("the shop stops the clock while it is open, and lets a clock stand that the player had stopped", () => {
    const { arrived, loop, guidance, sample } = shell(town());
    guidance.setShopOpen?.(true); // nobody is there yet
    expect([loop.paused, sample().visitors ?? null]).toEqual([false, null]);
    arrived();
    guidance.setShopOpen?.(true);
    expect([loop.paused, sample().visitors?.open]).toEqual([true, true]);
    guidance.setShopOpen?.(false);
    expect([loop.paused, sample().visitors?.open]).toEqual([false, false]);
    loop.setPaused(true);
    guidance.setShopOpen?.(true);
    guidance.setShopOpen?.(false);
    expect(loop.paused).toBe(true);
  });

  it("the caravan is there after a load, with its card and its shop", () => {
    const { arrived, sim, sample } = shell(town());
    arrived();
    const again = shell(loadSim(content, sim.serialize()));
    expect(again.sample().visitors).toEqual(sample().visitors);
    again.guidance.setShopOpen?.(true);
    expect(again.sample().visitors?.open).toBe(true);
  });

  it("a deal is told in a line; when they leave, the card that leads to the shop goes, and the shop with it", () => {
    const { arrived, loop, run, cards, sample } = shell(town());
    arrived();
    loop.enqueue(JAR);
    run(1);
    expect(cards().find((card) => card.topic === "caravan.traded")).toMatchObject({ textKey: "herald.caravan.traded.bought", textParams: { bought: 10 }, adviceKey: "herald.caravan.got.treat" });
    expect(sample().visitors?.treatedDays).toBeGreaterThan(40);
    run(STAY);
    expect(sample().visitors?.stage).not.toBe("standing");
    expect(cards().flatMap((card) => [card, ...(card.others ?? [])]).filter((card) => card.topic === "caravan.here")).toEqual([]);
    expect(cards().flatMap((card) => [card, ...(card.others ?? [])]).find((card) => card.topic === "caravan.left")).toMatchObject({ textKey: "herald.caravan.left", severity: "info", adviceParams: { rings: 150 } });
  });
});

describe("the caravan from Naveth (D_naveth_caravan)", async () => {
  const own = await loadContentFor("m02_clay_and_reed");
  const terms = {
    ...IMREL, walker: own.walkers.kinds.findIndex((kind) => kind.id === "naveth_carter"), purseFirst: 0, purseStep: 0, purseMost: 0, buys: [],
    wares: [{ kind: "good", good: barley, price: 4, residents: 0, mood: 0, days: 0, load: 60, gift: 20 }],
  };
  type Shell = ReturnType<typeof shell>;
  const here = ({ cards }: Shell) => cards().find((card) => card.topic === "caravan.here");
  const homeKey = (one: Shell): string => (here(one)?.adviceParams?.["home"] as { key: string } | undefined)?.key ?? "";
  /** From one visit to the next. */
  const again = (one: Shell): void => {
    for (let i = 0; i < STAY + 4 && one.sample().visitors?.stage === "standing"; i++) one.run(1);
    one.arrived();
  };

  it("comes with a line from home and the gift, then with the state of the bread, and the shop shows one ware and their own words", () => {
    const one = shell(town(own, terms), own);
    one.arrived();
    expect(here(one)).toMatchObject({ severity: "notice", textKey: "herald.caravan.here.naveth", adviceKey: "herald.caravan.here.naveth.advice.gift", adviceParams: { gift: 20 } });
    expect(one.sample().visitors).toMatchObject({
      fromKey: "shop.from.naveth", face: "people/naveth_carter_face", goods: [], wares: [{ nameKey: "good.barley.name", picture: "goods/barley" }], offer: { sells: [], buys: [{ ware: "good", load: 40 }] },
    });
    one.loop.enqueue({ kind: "tradeWithVisitors", sell: [], buy: [{ ware: "good", units: 5 }] });
    one.run(1);
    expect(one.cards().find((card) => card.topic === "caravan.traded")).toMatchObject({ textKey: "herald.caravan.traded.stored", textParams: { units: 5, bought: 20 }, adviceKey: "herald.caravan.got.stored" });
    again(one);
    const need = one.sample().visitors?.offer?.buys[0]?.need ?? 0;
    expect(here(one)?.adviceKey).toBe(`herald.caravan.here.naveth.advice.${need > 0 ? "need" : "enough"}`);
    for (let i = 0; i < STAY + 4 && one.sample().visitors?.stage === "standing"; i++) one.run(1);
    const left = one.cards().flatMap((card) => [card, ...(card.others ?? [])]).find((card) => card.topic === "caravan.left");
    expect(left).toMatchObject({ textKey: "herald.caravan.left.naveth" });
    expect(left?.adviceKey ?? null).toBeNull();
  });

  it("the shop is told when no granary stands (breaker D-9 of mission 2)", () => {
    const one = shell(town(own, terms), own);
    one.arrived();
    expect(one.sample().visitors?.noGranary).toBeUndefined();
    one.loop.enqueue({ kind: "demolishArea", x0: 10, y0: 9, x1: 10, y1: 9 });
    // They stand there until the next day, and with them the shop.
    one.loop.setPaused(true);
    one.loop.frame();
    expect(one.sample().visitors).toMatchObject({ noGranary: true, offer: { buys: [{ room: 0 }] } });
  });

  it("the note of the finished town changes the line and nothing in the town", () => {
    const [plain, noted] = [shell(town(own, terms), own), shell(town(own, terms), own, { homeNote: { year: 4, residents: 512 } })];
    const heard = [new Set<string>(), new Set<string>()];
    for (const [i, one] of [plain, noted].entries()) {
      one.arrived();
      heard[i]?.add(homeKey(one));
      for (let visit = 0; visit < 5; visit++) {
        again(one);
        heard[i]?.add(homeKey(one));
      }
    }
    expect([...(heard[0] ?? [])].sort()).toEqual(["barley", "granary", "mosquitoes", "regards"].map((name) => `herald.caravan.home.${name}`));
    expect([...(heard[1] ?? [])].sort()).toEqual(["barley", "granary", "mosquitoes", "regards", "residents", "year"].map((name) => `herald.caravan.home.${name}`));
    expect(noted.sim.hash()).toBe(plain.sim.hash());
  });

  it("a save opened in the middle of a visit tells the same, keeps its own note and goes on with the lines", () => {
    const one = shell(town(own, terms), own, { homeNote: { year: 4, residents: 512 } });
    one.arrived();
    const saved = one.guidance.saved();
    expect(saved).toMatchObject({ home: { note: { year: 4, residents: 512 }, baskets: false } });
    const other = shell(loadSim(own, one.sim.serialize()), own, { saved, homeNote: { year: 9, residents: 7 } });
    // As every card of the Herald it is a line of the log after a load, and it says the same.
    const line = other.sample().herald.log.find((entry) => entry.topic === "caravan.here");
    expect(line).toMatchObject({ adviceKey: here(one)?.adviceKey, adviceParams: here(one)?.adviceParams });
    expect(other.guidance.saved()["home"]).toEqual(saved["home"]);
    again(one);
    again(other);
    expect(homeKey(other)).toBe(homeKey(one));
  });

  // ---- it buys household ware (D_naveth_buys_wares)
  const pots = own.goods.findIndex((good) => good.id === "pottery");
  const baskets = own.goods.findIndex((good) => good.id === "baskets");
  const buying = { ...terms, purseFirst: 120, purseMost: 120, buys: [{ good: baskets, price: 5 }, { good: pots, price: 6 }] };
  /** The same town with a weaver that has these baskets, and this purse, a visit under way. */
  function withBaskets(units: number, funds: number, visitors: object = buying): Shell {
    const sim = town(own, visitors, { id: "m02_clay_and_reed", rescueGift: 0, debtLimit: -300 });
    sim.enqueue({ kind: "placeBuilding", building: "basket_weaver", x: 5, y: 9 });
    expect(sim.applyCommands().rejected).toEqual([]);
    const doc = sim.serialize();
    doc.city.funds = funds;
    const cells = doc.stores.stock;
    const slot = Array.from(sim.view.buildings.x).findIndex((x, i) => x === 5 && sim.view.buildings.y[i] === 9);
    Object.assign(cells, { slots: Int32Array.from([...cells.slots, slot]), columns: Uint8Array.from([...cells.columns, baskets]), values: Uint16Array.from([...cells.values, units]) });
    return shell(loadSim(own, doc), own);
  }
  const traded = (one: Shell) => one.cards().find((card) => card.topic === "caravan.traded");
  const SELL = (units: number): Command => ({ kind: "tradeWithVisitors", sell: [{ good: "baskets", units }], buy: [] });

  it("its card tells a town in debt that it buys, and the line after the deal what is still owed, or that nothing is", () => {
    const one = withBaskets(24, -200);
    one.arrived();
    const before = one.sample().visitors?.offer?.ours ?? 0;
    expect(before).toBeLessThan(-100);
    expect(here(one)).toMatchObject({ adviceKey: "herald.caravan.here.naveth.advice.gift.wares", adviceParams: { gift: 20, wares: { key: "herald.caravan.wares.debt", params: { purse: 120 } } } });
    expect(one.sample().visitors?.offer?.sells[0]).toMatchObject({ inStore: 24, at: [0, 24, 0] });
    one.loop.enqueue(SELL(20));
    one.run(1);
    expect(traded(one)).toMatchObject({ textKey: "herald.caravan.traded.sold", textParams: { units: 20, sold: 100 }, adviceKey: "herald.caravan.got.debt", adviceParams: { debt: -before - 100 } });
    const near = withBaskets(24, 60);
    near.arrived();
    const owed = near.sample().visitors?.offer?.ours ?? 0;
    expect(near.sample().visitors?.goods[0]).toMatchObject({ id: "baskets" });
    expect(here(near)?.adviceParams?.["wares"]).toMatchObject({ key: owed < 0 ? "herald.caravan.wares.debt" : "herald.caravan.wares.spare" });
  });

  it("out of debt is said once it is so; a town with no ware hears nothing of it", () => {
    const one = withBaskets(24, -50);
    one.arrived();
    const before = one.sample().visitors?.offer?.ours ?? 0;
    expect([before < 0, before > -120]).toEqual([true, true]);
    one.loop.enqueue(SELL(24));
    one.run(1);
    expect(traded(one)).toMatchObject({ adviceKey: "herald.caravan.got.clear" });
    const empty = shell(town(own, buying), own);
    empty.arrived();
    expect(here(empty)?.adviceKey).toBe("herald.caravan.here.naveth.advice.gift");
  });

  it("a town in progress is told once that the caravan buys now: on its way in the month it comes, or standing by the granary", () => {
    const one = withBaskets(24, -200, terms);
    one.loop.enqueue({ kind: "letVisitorsBuy" });
    one.run(1);
    expect(one.cards().find((card) => card.topic === "caravan.buys")).toMatchObject({ severity: "notice", hasPlace: false, adviceKey: "herald.caravan.buys.advice", adviceParams: { purse: 120 } });
    const late = withBaskets(24, -200, terms);
    late.arrived();
    late.loop.enqueue({ kind: "letVisitorsBuy" });
    late.run(1);
    const all = late.cards().flatMap((card) => [card, ...(card.others ?? [])]);
    expect(all.find((card) => card.topic === "caravan.buys")).toMatchObject({ hasPlace: true, adviceKey: "herald.caravan.buys.advice.here" });
    expect(late.sample().visitors?.offer).toMatchObject({ theirs: 120, sells: [{ inStore: 24 }, { inStore: 0 }, { food: true }] });
  });

  // ---- and grain, at new prices (D_fair_caravan_prices)
  const fair = { ...buying, buys: [{ good: baskets, price: 7 }, { good: pots, price: 8 }, { good: barley, price: 3 }] };
  /** The same town with this much barley in its granary, and with baskets or none. */
  const withGrain = (units: number, funds: number, held = 0, visitors: object = fair): Shell => {
    const { sim } = withBaskets(1, funds, visitors);
    const { view } = sim;
    const granary = Array.from(view.buildings.x).findIndex((x, i) => x === 10 && view.buildings.y[i] === 9);
    const doc = sim.serialize();
    const cells = doc.stores.stock;
    const rows = Array.from(cells.slots, (slot, i) => [slot, cells.columns[i] ?? 0, cells.values[i] ?? 0]).filter(([, good]) => good !== baskets && good !== barley);
    rows.push([granary, barley, units], ...(held > 0 ? [[Array.from(view.buildings.x).findIndex((x, i) => x === 5 && view.buildings.y[i] === 9), baskets, held]] : []));
    rows.sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0) || (a[1] ?? 0) - (b[1] ?? 0));
    Object.assign(cells, { slots: Int32Array.from(rows, ([slot]) => slot ?? 0), columns: Uint8Array.from(rows, ([, good]) => good ?? 0), values: Uint16Array.from(rows, ([, , value]) => value ?? 0) });
    return shell(loadSim(own, doc), own);
  };

  it("its card names grain the town can spare, alone or beside the ware, in debt too, and never the bread it will miss", () => {
    const told = (one: Shell) => {
      one.arrived();
      return (here(one)?.adviceParams?.["wares"] as { key: string } | undefined)?.key ?? null;
    };
    expect([told(withGrain(500, 5000)), told(withGrain(500, -250)), told(withGrain(500, 5000, 24)), told(withGrain(500, -250, 24))])
      .toEqual(["herald.caravan.grain.spare", "herald.caravan.grain.debt", "herald.caravan.both.spare", "herald.caravan.both.debt"]);
    const poor = withGrain(1, -250, 0, { ...fair, wares: terms.wares.map((ware) => ({ ...ware, gift: 0 })) });
    expect(told(poor)).toBeNull();
    const grain = poor.sample().visitors?.offer?.sells[2];
    expect(grain?.eaten).toBeGreaterThanOrEqual(grain?.inStore ?? 0);
    // With bread to the harvest and nothing put by, only a town in debt is told: the shop then says what the sale would cost.
    const some = (funds: number) => withGrain((grain?.eaten ?? 0) + 4, funds, 0, { ...fair, wares: terms.wares.map((ware) => ({ ...ware, gift: 0 })) });
    expect([told(some(-250)), told(some(5000))]).toEqual(["herald.caravan.grain.debt", null]);
  });

  it("a town founded on the first prices is told once of the new ones", () => {
    const one = withBaskets(24, -200);
    one.loop.enqueue({ kind: "letVisitorsBuy" });
    one.run(1);
    expect(one.cards().filter((card) => card.topic === "caravan.buys")).toMatchObject([{ severity: "notice", textKey: "herald.caravan.buys.again", adviceKey: "herald.caravan.buys.again.advice", adviceParams: { purse: 120 } }]);
    expect(one.sim.view.mission.canLetBuy()).toBe("reject.visitors.buying");
    const late = withBaskets(24, -200);
    late.arrived();
    late.loop.enqueue({ kind: "letVisitorsBuy" });
    late.run(1);
    const all = late.cards().flatMap((card) => [card, ...(card.others ?? [])]);
    expect(all.find((card) => card.topic === "caravan.buys")).toMatchObject({ hasPlace: true, adviceKey: "herald.caravan.buys.again.advice.here" });
    expect(late.sample().visitors?.offer).toMatchObject({ theirs: 120, sells: [{ price: 7 }, { price: 8 }, { price: 3 }] });
  });

  it("the carter's panel names their town", () => {
    const one = shell(town(own, terms), own);
    one.arrived();
    const bridge = createSimBridge({ sim: one.sim, content: own, mission: null, loop: one.loop, clock: fakeClock() });
    expect(bridge.inspect?.({ kind: "walker", id: one.sim.view.mission.visitors()?.walker ?? -1 })).toMatchObject({ titleKey: "walker.naveth_carter.name", home: { nameKey: "mission.m01_first_furrow.town", ref: null } });
  });
});

describe("the caravan from Soku Bend (D_soku_bend_caravan)", () => {
  const SOKU = "m02_clay_and_reed";
  const mission = content.missions[0] as MissionSpec;
  const FEW: ContentDb = { ...content, missions: [{ ...mission, laterVisitors: mission.laterVisitors.map((terms) => ({ ...terms, residents: 1, stayDays: STAY })) }] };
  /** A town of mission 1 that was won: its only goal is one resident. */
  function won(answer: "stayAndGovern" | "moveOn"): Sim {
    const sim = town(FEW, { ...IMREL, months: [content.calendar.months.length - 1] }, { id: mission.id, goals: [{ kind: "population", atLeast: 1 }] });
    for (let i = 0; i < 90 * TICKS_PER_DAY && sim.view.mission.status !== "won"; i++) sim.step();
    sim.enqueue({ kind: "continueMission", choice: answer });
    sim.step();
    return sim;
  }
  const admit = (sim: Sim): void => {
    for (const from of callersToAdmit(mission, sim.view, [mission.id, SOKU])) sim.enqueue({ kind: "admitVisitors", from });
  };

  it("is admitted by the note that its town is won, once, to a town that is won itself", () => {
    const sim = won("moveOn");
    expect(callersToAdmit(mission, sim.view, [])).toEqual([]);
    expect(callersToAdmit(mission, sim.view, [mission.id])).toEqual([]);
    expect(callersToAdmit(mission, town(FEW).view, [mission.id, SOKU])).toEqual([]);
    expect(callersToAdmit(mission, sim.view, [mission.id, SOKU])).toEqual([SOKU]);
    admit(sim);
    sim.step();
    expect([callersToAdmit(mission, sim.view, [mission.id, SOKU]), sim.view.mission.status]).toEqual([[], "governing"]);
  });

  it("the road is told of, then the visit with its line from there, the pottery and their own words", () => {
    const one = shell(won("stayAndGovern"), FEW, { homeNote: { year: 6, residents: 731 } });
    admit(one.sim);
    one.run(1);
    expect(one.cards()[0]).toMatchObject({
      topic: "caravan.road", severity: "notice", textKey: "herald.caravan.road.soku",
      adviceParams: { month: { key: "calendar.month.sprout" }, other: { key: "calendar.month.dust" } },
    });
    one.arrived();
    const card = one.cards().find((entry) => entry.topic === "caravan.here");
    expect(card).toMatchObject({ textKey: "herald.caravan.here.soku", adviceKey: "herald.caravan.here.soku.advice.none" });
    expect((card?.adviceParams?.["home"] as { key: string }).key).toMatch(/^herald\.caravan\.home\.soku\./);
    expect(one.sample().visitors).toMatchObject({
      fromKey: "shop.from.soku", face: "people/soku_carter_face", goods: [{ id: "barley" }], wares: [{ nameKey: "shop.ware.treat.soku", picture: "goods/pottery" }],
    });
    one.loop.enqueue(JAR);
    one.run(1);
    expect(one.cards().find((entry) => entry.topic === "caravan.traded")).toMatchObject({ adviceKey: "herald.caravan.got.treat.soku" });
    const bridge = createSimBridge({ sim: one.sim, content: FEW, mission: null, loop: one.loop, clock: fakeClock() });
    expect(bridge.inspect?.({ kind: "walker", id: one.sim.view.mission.visitors()?.walker ?? -1 })).toMatchObject({ titleKey: "walker.soku_carter.name", home: { nameKey: "mission.m02_clay_and_reed.town" } });
    for (let i = 0; i < STAY + 4 && one.sample().visitors?.stage === "standing"; i++) one.run(1);
    const left = one.cards().flatMap((entry) => [entry, ...(entry.others ?? [])]).find((entry) => entry.topic === "caravan.left");
    expect(left).toMatchObject({ textKey: "herald.caravan.left.soku" });
  });
});

describe("the drover's panel", () => {
  it("says where they come from and where they go, and offers no way to a place that is not on the map", () => {
    const { arrived, run, loop, sim, sample } = shell(town());
    const bridge = createSimBridge({ sim, content, mission: null, loop, clock: fakeClock() });
    const panel = () => bridge.inspect?.({ kind: "walker", id: sim.view.mission.visitors()?.walker ?? -1 });
    arrived();
    expect(panel()).toMatchObject({ slot: "walker", titleKey: "walker.drover.name", home: { nameKey: "ui.inspector.walker.imrel", ref: null }, targetKey: "building.granary.name" });
    for (let i = 0; i < STAY + 2 && sample().visitors?.stage === "standing"; i++) run(1);
    expect(sim.view.mission.visitors()?.stage).toBe("leaving");
    expect(panel()).toMatchObject({ targetKey: "ui.inspector.walker.away" });
  });
});

describe("the pack donkey of a granary", () => {
  it("is named in the granary's panel and before the granary is pulled down", () => {
    const { arrived, loop, run, sim } = shell(town());
    arrived();
    loop.enqueue(DONKEY);
    run(1);
    const { view } = sim;
    const slot = Array.from(view.buildings.packAnimal).indexOf(1);
    const store = { kind: "building", id: view.buildings.idAt(slot) } as const;
    const bridge = createSimBridge({ sim, content, mission: null, loop, clock: fakeClock() });
    expect(bridge.inspect?.(store)).toMatchObject({ workers: { need: 4 }, notes: [{ key: "ui.inspector.store.donkey", params: { hands: { key: "shop.hands", count: 4 }, without: 6 } }] });
    const { lost } = createDemolishCount(view, content)({ x: 10, y: 9, w: 1, h: 1 });
    expect(lost.packAnimals).toBe(1);
  });
});

describe("its words", () => {
  it("stand in both catalogues with every parameter filled", () => {
    for (const language of ["ru", "en"] as const) {
      const missing: string[] = [];
      const catalogue = textCatalogues[language];
      const { t } = createFormatter(language, catalogue, (key) => void missing.push(key));
      const days = { key: "guide.span.days", count: 21 };
      const params = { days, units: 12, sold: 36, bought: 70, rings: 200, first: "x", year: 2, people: days, step: days, most: days, hands: { key: "shop.hands", count: 4 }, without: 6, good: "x", count: 4, of: 6, home: "x", gift: 20, second: "x", month: "x", other: "x", purse: 120, debt: 180, wares: "x" };
      const keys = Object.keys(catalogue).filter((key) => /^(herald\.caravan|book\.treasury\.caravan|book\.fig\.caravan|ui\.people\.treat|ui\.inspector\.store\.donkey|ui\.confirm\.demolish\.donkey)/.test(key));
      expect(keys.length).toBeGreaterThan(45);
      for (const key of keys) expect(t(key, params), key).not.toMatch(/[{}[\]]/);
      expect(missing).toEqual([]);
    }
  });

  it("whole months are months, anything else days", () => {
    expect([48, 30, 0].map((days) => spanOfDays(content, days))).toEqual([{ key: "guide.span.months", count: 2 }, { key: "guide.span.days", count: 30 }, { key: "guide.span.days", count: 0 }]);
  });
});
