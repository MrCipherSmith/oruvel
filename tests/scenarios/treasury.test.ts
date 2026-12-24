// The Council's purse (PRD FR-ECON-01, FR-ECON-06; the owner's decision "debt with a safety
// net"): building on debt down to the limit, the one rescue gift, the yearly allowance, how
// the purse stands, and the switch for failure by debt. The town is the small town of
// town.ts with seed 11. Its missions name no terms of their own, so the economy's hold; what
// mission 1 pays for deeds is council-steps.test.ts.
import { describe, expect, it } from "vitest";
import type { MissionDef, MissionSpec } from "@rc/content";
import { COUNCIL_GIFT_REASONS, FUNDS_STATES, LEDGER_LINES, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { SimView } from "../../packages/sim-core/src/index";
import { missingTextKeys, textCatalogues } from "../../packages/content/src/index";
import { placeBuilding, placeLots, placeRoad } from "./dsl";
import { TICKS_PER_YEAR, buildingKind, content, foundTown, sandboxMission, strictMission, townOf, valley } from "./town";

const RESCUE = content.economy.rescueGift;
const LIMIT = content.economy.debtLimit;
const WELL = buildingKind("well").cost;
const LOT = buildingKind("house_lot").cost;

const line = (view: SimView, name: (typeof LEDGER_LINES)[number]): { thisYear: number; lastYear: number } => {
  const found = view.ledger().lines.find((entry) => entry.line === name);
  if (found === undefined) throw new Error(`no ledger line ${name}`);
  return { thisYear: found.thisYear, lastYear: found.lastYear };
};

/** A real mission with a purse and the treasury values named. */
function mission(funds: number, treasury: { yearlyAllowance?: number; lowFunds?: number; failsByDebt?: boolean } = {}, more: object = {}): MissionDef {
  return { ...strictMission(funds), ...treasury, ...more } as MissionDef;
}

/** An empty valley with one street, held to the mission's purse. */
function street(def: MissionDef, seed = 11) {
  const town = townOf(createSim(content, valley(20, 6, 14), def, seed));
  expect(town.order(placeRoad("road_dirt", [0, 7], [19, 7]))).toEqual([]);
  return town;
}

describe("the treasury values of the data (FR-ECON-06)", () => {
  it("mission 1 has a yearly allowance, a low-funds line, and no failure by debt; it names its own debt limit and sends no rescue gift", () => {
    const first = content.missions[0] as MissionSpec;
    expect([first.id, first.yearlyAllowance, first.lowFunds, first.failsByDebt]).toEqual(["m01_first_furrow", 130, 100, false]);
    expect([RESCUE, LIMIT, content.economy.debtYears]).toEqual([1500, -2000, 3]);
    // The reasons the note gives for the two values.
    expect(first.yearlyAllowance).toBe(WELL + buildingKind("watch_post").cost + buildingKind("granary").cost);
    expect(first.lowFunds).toBe(buildingKind("granary").cost + WELL);
    expect([first.startFunds, first.debtLimit, first.rescueGift]).toEqual([500, -100, 0]);
    const view = createSim(content, valley(20, 6, 14), first, 3).view;
    expect(view.mission).toMatchObject({ yearlyAllowance: 130, rescueGiftWaiting: 0, failsByDebt: false, debtSelective: true });
    expect(view.city()).toMatchObject({ fundsState: "funds.fine", lowFundsBelow: 100, debtLimit: -100 });
  });

  it("every reason, state and ledger line the purse can name has a text in both catalogues", () => {
    const keys = [...COUNCIL_GIFT_REASONS, ...FUNDS_STATES, ...LEDGER_LINES];
    expect(keys).toEqual([
      "council.gift.rescue", "council.gift.allowance", "funds.fine", "funds.low", "funds.debt",
      "ledger.construction", "ledger.repairs", "ledger.gifts", "ledger.allowance", "ledger.steps",
    ]);
    expect(missingTextKeys(textCatalogues.ru, keys)).toEqual([]);
    expect(missingTextKeys(textCatalogues.en, keys)).toEqual([]);
  });
});

describe("how the purse stands (FR-ECON-06)", () => {
  it("is fine, then low under the mission's line, then in debt under zero; a sandbox purse is always fine", () => {
    // 20 road tiles cost 60 of the 180.
    const town = street(mission(180, { lowFunds: 100 }));
    const view = town.view;
    expect([view.funds, view.city().fundsState]).toEqual([120, "funds.fine"]);
    expect(town.order(placeBuilding("well", 15, 5))).toEqual([]);
    expect([view.funds, view.city().fundsState]).toEqual([100, "funds.fine"]);
    expect(town.order(placeLots("house_lot", 2, 5, 3, 6))).toEqual([]);
    expect([view.funds, view.city().fundsState]).toEqual([100 - LOT, "funds.low"]);
    expect(town.order(placeLots("house_lot", 4, 5, 13, 6))).toEqual([]);
    expect([view.funds, view.city().fundsState]).toEqual([100 - 6 * LOT, "funds.low"]);
    expect(town.order(placeLots("house_lot", 2, 8, 9, 9))).toEqual([]);
    expect(view.funds).toBe(100 - 10 * LOT);
    expect(town.order(placeLots("house_lot", 10, 8, 11, 9))).toEqual([]);
    expect([view.funds, view.city().fundsState]).toEqual([-LOT, "funds.debt"]);
    // A mission that names no line never calls its purse low.
    const plain = street(mission(61));
    expect([plain.view.funds, plain.view.city().fundsState, plain.view.city().lowFundsBelow]).toEqual([1, "funds.fine", 0]);
    const sandbox = foundTown(sandboxMission("fair"));
    expect(sandbox.view.funds).toBeLessThan(0);
    expect(sandbox.view.city()).toMatchObject({ fundsState: "funds.fine", lowFundsBelow: 0 });
  });
});

describe("the Council's rescue gift (FR-ECON-06)", () => {
  it("comes once, in the first tick the purse stands below zero, onto the gifts line, and is told with its reason", () => {
    const town = street(mission(70));
    const view = town.view;
    expect(view.funds).toBe(10);
    expect(view.mission.rescueGiftWaiting).toBe(RESCUE);
    // At zero nothing is sent.
    expect(town.order(placeLots("house_lot", 2, 5, 3, 6))).toEqual([]);
    expect(view.funds).toBe(0);
    town.run(view.tick + 5);
    expect([view.funds, town.eventsOf("councilGift")]).toEqual([0, []]);
    // Building on debt is allowed; the gift arrives in the next tick.
    expect(town.order(placeBuilding("well", 15, 5))).toEqual([]);
    expect([view.funds, view.city().fundsState]).toEqual([-WELL, "funds.debt"]);
    const tick = view.tick;
    town.run(tick + 1);
    expect(town.eventsOf("councilGift")).toEqual([{ kind: "councilGift", reason: "council.gift.rescue", amount: RESCUE, funds: RESCUE - WELL, tick }]);
    expect([view.funds, view.city().fundsState, view.mission.rescueGiftWaiting]).toEqual([RESCUE - WELL, "funds.fine", 0]);
    expect(line(view, "ledger.gifts")).toEqual({ thisYear: RESCUE, lastYear: 0 });
    expect(view.ledger().thisYearTotal).toBe(view.funds - view.start.startFunds);
    // Whether it was sent is state: it comes back with a save and is not sent again.
    const loaded = townOf(loadSim(content, town.sim.serialize()));
    expect(loaded.sim.hash()).toBe(town.sim.hash());
    expect(loaded.view.mission.rescueGiftWaiting).toBe(0);
  });

  it("is not sent a second time: after it the town may still build on debt, down to the limit and no further", () => {
    const town = street(mission(70));
    const view = town.view;
    expect(town.order(placeLots("house_lot", 2, 5, 5, 6))).toEqual([]);
    town.run(view.tick + 1);
    expect(view.funds).toBe(RESCUE - 10);
    // Spend what the gift brought and go below zero again: lots at 10 rings, 12 an order.
    const doc = town.sim.serialize();
    const poor = townOf(loadSim(content, { ...doc, city: { ...doc.city, funds: 5 } }));
    expect(poor.order(placeBuilding("well", 15, 5))).toEqual([]);
    poor.run(poor.view.tick + 3 * TICKS_PER_YEAR);
    expect(poor.eventsOf("councilGift")).toEqual([]);
    expect([poor.view.funds, poor.view.city().fundsState]).toEqual([5 - WELL, "funds.debt"]);
    // At the limit the purse refuses; one ring above it, it does not.
    const state = poor.sim.serialize();
    const atLimit = townOf(loadSim(content, { ...state, city: { ...state.city, funds: LIMIT + WELL - 1 } }));
    expect(atLimit.view.canPlaceBuilding("well", 16, 5)).toBe("reject.funds.short");
    expect(atLimit.order(placeBuilding("well", 16, 5))).toEqual(["reject.funds.short"]);
    const above = townOf(loadSim(content, { ...state, city: { ...state.city, funds: LIMIT + WELL } }));
    expect(above.order(placeBuilding("well", 16, 5))).toEqual([]);
    expect(above.view.funds).toBe(LIMIT);
  });

  it("is not for a city that is not held to a purse", () => {
    const town = foundTown(sandboxMission("fair"));
    expect(town.view.funds).toBeLessThan(0);
    town.run(TICKS_PER_YEAR + 5);
    expect(town.eventsOf("councilGift")).toEqual([]);
    expect(town.view.mission).toMatchObject({ rescueGiftWaiting: 0, yearlyAllowance: 0 });
  });
});

describe("the Council's yearly allowance (FR-ECON-01, FR-ECON-06)", () => {
  it("comes on the first tick of every year after the founding one, onto its own line, while the goals are not all met", () => {
    const town = street(mission(500, { yearlyAllowance: 130 }, { goals: [{ kind: "population", atLeast: 9 }] }));
    const view = town.view;
    expect([view.tick, view.funds, view.mission.yearlyAllowance]).toEqual([0, 440, 130]);
    // Not on the day the town is founded, although that is the first tick of a year here.
    town.run(TICKS_PER_YEAR);
    expect(town.eventsOf("councilGift")).toEqual([]);
    town.run(TICKS_PER_YEAR + 1);
    expect(town.eventsOf("councilGift")).toEqual([{ kind: "councilGift", reason: "council.gift.allowance", amount: 130, funds: 570, tick: TICKS_PER_YEAR }]);
    expect(line(view, "ledger.allowance")).toEqual({ thisYear: 130, lastYear: 0 });
    expect(line(view, "ledger.construction")).toEqual({ thisYear: 0, lastYear: -60 });
    town.run(2 * TICKS_PER_YEAR + 1);
    expect(view.funds).toBe(700);
    expect(line(view, "ledger.allowance")).toEqual({ thisYear: 130, lastYear: 130 });
    // It is not the rescue gift: that one still waits.
    expect(view.mission.rescueGiftWaiting).toBe(RESCUE);
    // A loaded city goes on receiving it: the amount is state.
    const loaded = townOf(loadSim(content, town.sim.serialize()));
    loaded.run(3 * TICKS_PER_YEAR + 1);
    expect(loaded.view.funds).toBe(830);

    // When the goal is met the mission is won, and the allowance stops for good.
    expect(town.order(placeBuilding("well", 15, 5), placeLots("house_lot", 2, 5, 13, 6))).toEqual([]);
    town.run(3 * TICKS_PER_YEAR);
    expect(view.mission.status).toBe("won");
    expect(view.mission.yearlyAllowance).toBe(0);
    const before = view.funds;
    town.run(5 * TICKS_PER_YEAR + 1);
    expect(view.funds).toBe(before);
    expect(town.eventsOf("councilGift").map((gift) => gift.tick)).toEqual([TICKS_PER_YEAR, 2 * TICKS_PER_YEAR]);
    expect(town.order({ kind: "continueMission", choice: "stayAndGovern" })).toEqual([]);
    town.run(6 * TICKS_PER_YEAR + 1);
    expect(view.funds).toBe(before);
  });

  it("a mission that names none sends none, and an allowance that lifts the purse above zero leaves the rescue gift unsent", () => {
    const none = street(mission(500));
    none.run(2 * TICKS_PER_YEAR + 1);
    expect([none.view.funds, none.eventsOf("councilGift")]).toEqual([440, []]);
    expect(line(none.view, "ledger.allowance")).toEqual({ thisYear: 0, lastYear: 0 });
    // A purse at zero is not below zero.
    const town = street(mission(60, { yearlyAllowance: 130 }));
    expect(town.view.funds).toBe(0);
    town.run(TICKS_PER_YEAR + 1);
    expect([town.view.funds, town.view.mission.rescueGiftWaiting]).toEqual([130, RESCUE]);
  });

  it("a town in debt at the turn of the year gets both the gift it was owed and the allowance, each on its line", () => {
    const doc = street(mission(500, { yearlyAllowance: 130 })).sim.serialize();
    // A save taken in debt before the gift existed: the purse is below zero and no gift was sent.
    const town = townOf(loadSim(content, { ...doc, city: { ...doc.city, tick: TICKS_PER_YEAR - 1, funds: -300 } }));
    town.run(TICKS_PER_YEAR);
    expect(town.eventsOf("councilGift").map((gift) => [gift.reason, gift.amount, gift.funds])).toEqual([["council.gift.rescue", RESCUE, RESCUE - 300]]);
    town.run(TICKS_PER_YEAR + 1);
    expect(town.eventsOf("councilGift").map((gift) => gift.reason)).toEqual(["council.gift.rescue", "council.gift.allowance"]);
    expect(town.view.funds).toBe(RESCUE - 300 + 130);
    expect(line(town.view, "ledger.gifts")).toEqual({ thisYear: 0, lastYear: RESCUE });
    expect(line(town.view, "ledger.allowance")).toEqual({ thisYear: 130, lastYear: 0 });
  });
});

describe("failure by debt is a switch of the mission (FR-ECON-06, FR-MISS-04)", () => {
  it("is on unless the mission turns it off, is kept in the save, and ends nothing yet", () => {
    const on = street(mission(70));
    const off = street(mission(70, { failsByDebt: false }));
    expect([on.view.mission.failsByDebt, off.view.mission.failsByDebt]).toEqual([true, false]);
    expect(on.sim.hash()).not.toBe(off.sim.hash());
    expect(loadSim(content, off.sim.serialize()).view.mission.failsByDebt).toBe(false);
    expect(foundTown(sandboxMission("fair")).view.mission.failsByDebt).toBe(false);
    // The count of years at the limit and the end of the mission are not built: a town that
    // stands at the limit for longer than `debtYears` plays on, with the switch on or off.
    for (const town of [on, off]) {
      const doc = town.sim.serialize();
      const deep = townOf(loadSim(content, { ...doc, city: { ...doc.city, funds: LIMIT, rescueGiftSent: 1 } }));
      deep.run((content.economy.debtYears + 2) * TICKS_PER_YEAR);
      expect([deep.view.funds, deep.view.mission.status]).toEqual([LIMIT, "playing"]);
    }
  });

  it("a mission whose treasury values cannot be held is refused as a data error", () => {
    for (const bad of [{ yearlyAllowance: -1 }, { yearlyAllowance: 1.5 }, { lowFunds: -5 }, { lowFunds: "few" }, { failsByDebt: 1 }]) {
      expect(() => createSim(content, valley(20, 6, 14), { ...strictMission(100), ...bad } as MissionDef, 1), JSON.stringify(bad)).toThrow("load.badShape");
    }
  });
});
