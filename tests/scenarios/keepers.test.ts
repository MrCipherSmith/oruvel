// The Keepers in a town (decision D_keepers; rule in sim-core systems/keepers; docs/planning/keepers.md): that shrines
// tend houses, that a tier asks for as many Keepers as have arrived and no more, that "Tended" adds up the months a
// Keeper looks at, and that saves and replays hold it all. No mission of the game has Keepers yet: this is the
// town of purse-town.ts with the documents of @rc/content/keepers laid over its data.
import { describe, expect, it } from "vitest";
import { compileContent } from "../../packages/content/src/index";
import type { ContentDb, MissionDef } from "../../packages/content/src/index";
import { createSim, loadSim, recordReplay, runReplay } from "../../packages/sim-core/src/index";
import type { Command, KeeperAnswer, Sim, SimView } from "../../packages/sim-core/src/index";
import { rawKeepersContent } from "../../tools/settler/src/keepers";
import { SANDBOX_MISSION, placeBuilding, placeRoad } from "./dsl";
import { content2, fillGranary, mission2, purseTown } from "./purse-town";
import { MONTHS, TICKS_PER_MONTH, tierIndex, valley } from "./town";
import type { Town } from "./town";

const compiled = compileContent(rawKeepersContent());
const PAINTED = tierIndex("painted_house");
/**
 * The town's data with calm houses (see quiet2) whose tiers ask for water, food and what the data says of the
 * Keepers, and for nothing else: this file is not about pots, oil and tutors.
 */
const kept: ContentDb = {
  ...compiled,
  townRisk: compiled.townRisk === null ? null : {
    ...compiled.townRisk, wear: { ...compiled.townRisk.wear, collapseChancePercent: 0 }, health: { ...compiled.townRisk.health, sickChancePercent: 0 },
  },
  housing: { ...compiled.housing, tiers: compiled.housing.tiers.map((tier) => ({ ...tier, minDesirability: null, waterLevel: Math.min(1, tier.waterLevel), foodKinds: Math.min(1, tier.foodKinds), goods: [], services: [] })) },
};
const allowedBuildings = kept.missions[0]?.allowedBuildings;
const table = kept.keepers?.keepers ?? [];
const [UMMELU, KESTI] = [0, 1];
const SHRINE = { ummelu: [12, 8], kesti: [13, 8] } as const;
const first = (sector: string): Command => {
  const order = kept.labour.sectors.map(({ id }) => id);
  return { kind: "setSectorOrder", order: [sector, ...order.filter((id) => id !== sector)] };
};
/** `arrived`: who is there. `shrines`: whose shrine stands from the first day, with hands before all others. */
function keptTown(arrived: readonly number[], shrines: readonly (keyof typeof SHRINE)[], more: object = {}, db: ContentDb = kept): Town {
  const town = purseTown({ allowedBuildings, keepers: arrived, maxHousingTier: PAINTED, startFunds: 30000, ...more }, {}, 11, db);
  const refused = town.order(first("worship"), ...shrines.map((name) => placeBuilding(`shrine_${name}`, ...SHRINE[name])));
  if (refused.length > 0) throw new Error(`keptTown: refused ${refused.join(", ")}`);
  return town;
}
const keepers = (town: Town): KeeperAnswer[] => town.view.mission.keepers();
const houses = (view: SimView): number[] => {
  const slots: number[] = [];
  for (let i = 0; i < view.buildings.slots; i++) if (view.buildings.alive[i] === 1 && kept.buildings[view.buildings.kind[i] as number]?.role === "house") slots.push(i);
  return slots;
};
const highest = (town: Town): number => Math.max(...houses(town.view).map((slot) => town.view.buildings.tier[slot] as number));
/** Plays on to the first tick of so many months later, with a full granary at the turn of each. */
function months(town: Town, count: number, each: () => void = () => undefined): void {
  for (let m = 0; m < count; m++) {
    fillGranary(town);
    town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH);
    each();
  }
}
/** Residents whose house still has a Keeper's visit, and all: counted here, from the view alone. */
function counted(town: Town, keeper: number): { served: number; all: number } {
  const b = town.view.buildings;
  let [served, all] = [0, 0];
  for (const slot of houses(town.view)) {
    const residents = b.residents[slot] as number;
    all += residents;
    if (b.serviceTicksLeft(slot, table[keeper]?.service ?? -1) > 0) served += residents;
  }
  return { served, all };
}

describe("a house and the Keepers", () => {
  it("is painted where one of them is honoured, and stops below where there is no shrine", () => {
    const [with1, without] = [keptTown([UMMELU, KESTI], ["ummelu"]), keptTown([UMMELU, KESTI], [])];
    for (const town of [with1, without]) months(town, 18);
    expect(kept.housing.tiers[PAINTED]?.worship).toBe(1);
    expect(highest(with1)).toBe(PAINTED);
    expect(highest(without)).toBe(PAINTED - 1);
    const waiting = houses(without.view).map((slot) => without.view.house(slot)?.nextNeeds?.find(({ need }) => need === "need.worship"));
    expect(waiting).toContainEqual({ need: "need.worship", met: false, have: 0, want: 1, good: -1, service: -1 });
  });

  it("falls again when the visits stop", () => {
    const town = keptTown([UMMELU], ["ummelu"]);
    months(town, 18);
    expect(highest(town)).toBe(PAINTED);
    expect(town.order({ kind: "switchSector", sector: "worship", on: false })).toEqual([]);
    months(town, 8);
    expect(highest(town)).toBe(PAINTED - 1);
  });

  it("is never asked for more Keepers than have arrived; and where nobody has, such a house cannot be", () => {
    const three: ContentDb = { ...kept, housing: { ...kept.housing, tiers: kept.housing.tiers.map((tier) => ({ ...tier, worship: 3 })) } };
    for (const [arrived, want] of [[[], 3], [[KESTI], 1], [[UMMELU, KESTI], 2]] as const) {
      const town = keptTown(arrived, [], {}, three);
      months(town, 1);
      const [house] = houses(town.view);
      expect(town.view.house(house ?? -1)?.needs.find(({ need }) => need === "need.worship")).toMatchObject({ met: false, have: 0, want });
    }
  });
});

describe("Tended", () => {
  it("begins with the bond of the data and no sums; a town without a mission has no Keepers", () => {
    const nobody = { served: 0, all: 0, enough: false };
    const [ummelu, kesti] = keepers(keptTown([UMMELU, KESTI], ["kesti"]));
    expect(ummelu).toEqual({ keeper: UMMELU, bond: kept.keepers?.bondStart, shrines: 0, manned: 0, now: nobody, soFar: null, last: null });
    expect(kesti).toMatchObject({ keeper: KESTI, shrines: 1, manned: 0 });
    expect(createSim(kept, valley(20, 6, 14), SANDBOX_MISSION, 3).view.mission.keepers()).toEqual([]);
  });

  it("adds up the months of each Keeper, turns them over when the last has ended, and leaves the other months out", () => {
    const town = keptTown([UMMELU, KESTI], ["ummelu", "kesti"]);
    const sums = [{ served: 0, all: 0 }, { served: 0, all: 0 }];
    const last: ({ served: number; all: number } | null)[] = [null, null];
    let turned = 0;
    months(town, 24, () => {
      // The first tick of a month looks at the month before it: what the view shows now is what it will count.
      const ended = (town.view.date().monthIndex + MONTHS.length - 1) % MONTHS.length;
      const now = [counted(town, UMMELU), counted(town, KESTI)];
      town.run(town.view.tick + 1);
      table.forEach((keeper, k) => {
        if (!keeper.months.includes(ended)) return;
        const sum = sums[k] as { served: number; all: number };
        sums[k] = { served: sum.served + (now[k]?.served ?? 0), all: sum.all + (now[k]?.all ?? 0) };
        if (keeper.months.at(-1) !== ended) return;
        last[k] = sums[k];
        sums[k] = { served: 0, all: 0 };
        turned++;
      });
      keepers(town).forEach((keeper, k) => {
        expect(keeper.soFar === null ? { served: 0, all: 0 } : keeper.soFar, `month ${String(ended)}`).toMatchObject(sums[k] as object);
        if (last[k] === null) expect(keeper.last).toBeNull();
        else expect(keeper.last).toMatchObject(last[k]);
      });
    });
    expect(turned).toBeGreaterThanOrEqual(4);
    // One shrine each reaches the twelve houses of this street.
    for (const { last: whole, manned } of keepers(town)) expect([manned, whole?.enough]).toEqual([1, true]);
  });

  it("is a no for a Keeper without a shrine, and for a shrine without hands", () => {
    const town = keptTown([UMMELU, KESTI], ["ummelu"]);
    expect(town.order({ kind: "switchSector", sector: "worship", on: false })).toEqual([]);
    months(town, 12);
    for (const keeper of keepers(town)) expect(keeper).toMatchObject({ manned: 0, last: { served: 0, enough: false } });
  });
});

describe("saves and replays", () => {
  it("a town saved at the end of any month goes on as the one that was never saved", () => {
    const town = keptTown([UMMELU, KESTI], ["ummelu", "kesti"]);
    let other = town.fork();
    months(town, 12, () => {
      const at = town.view.tick;
      fillGranary(other);
      other.run(at);
      expect(other.sim.hash(), `tick ${String(at)}`).toBe(town.sim.hash());
      expect(keepers(other)).toEqual(keepers(town));
      other = other.fork();
      expect(other.sim.hash()).toBe(town.sim.hash());
    });
  });

  type Saved = ReturnType<Town["sim"]["serialize"]>["systems"]["keepers"];
  /** The town read back from a save in which something was changed. */
  const reread = (town: Town, change: (saved: Saved) => void): Sim => {
    const doc = town.sim.serialize();
    change(doc.systems.keepers);
    return loadSim(kept, doc);
  };
  const set = (saved: Saved, name: string, value: number): void => { (saved.rows[0]?.numbers as Int32Array)[saved.names.indexOf(name)] = value; };

  it("the numbers of a Keeper are part of the hash, and a town without Keepers has no row", () => {
    const town = keptTown([UMMELU, KESTI], []);
    expect(reread(town, () => undefined).hash()).toBe(town.sim.hash());
    expect(reread(town, (saved) => { set(saved, "bond", 4); }).hash()).not.toBe(town.sim.hash());
    expect(purseTown({}, {}, 11, content2).sim.serialize().systems.keepers.rows).toEqual([]);
  });

  it("a number a save does not have is 0; one this build does not know is refused unless it is 0", () => {
    const town = keptTown([UMMELU, KESTI], []);
    const add = (value: number) => (saved: Saved): void => { saved.names.push("blessing"); for (const row of saved.rows) row.numbers = Int32Array.of(...row.numbers, value); };
    const [bond] = town.sim.serialize().systems.keepers.names;
    expect(bond).toBe("bond");
    const without = reread(town, (saved) => { saved.names.shift(); for (const row of saved.rows) row.numbers = row.numbers.slice(1); });
    expect(without.view.mission.keepers()[UMMELU]?.bond).toBe(0);
    expect(reread(town, add(0)).hash()).toBe(town.sim.hash());
    expect(() => reread(town, add(1))).toThrow("blessing");
    expect(() => reread(town, (saved) => { set(saved, "bond", 6); })).toThrow("fit");
    expect(() => reread(town, (saved) => { set(saved, "served", 3); })).toThrow("fit");
    expect(() => reread(town, (saved) => { set(saved, "bond", -1); })).toThrow("bond");
    expect(() => reread(town, (saved) => { saved.names.pop(); })).toThrow("numbers");
    expect(() => reread(town, (saved) => { (saved.rows[0] as { id: string }).id = "somebody"; })).toThrow("somebody");
    expect(() => reread(town, (saved) => { (saved.rows[1] as { id: string }).id = "ummelu"; })).toThrow("twice");
    // A town with Keepers is not opened by data that has none.
    expect(() => loadSim(content2, town.sim.serialize())).toThrow();
  });

  it("the same orders give the same town", () => {
    const def: MissionDef = mission2({ allowedBuildings, keepers: [UMMELU, KESTI] });
    const map = valley(34, 6, 14);
    const sim = createSim(kept, map, def, 5);
    sim.enqueue(placeRoad("road_dirt", [0, 7], [33, 7]));
    sim.enqueue(placeBuilding("shrine_ummelu", ...SHRINE.ummelu));
    for (let i = 0; i < TICKS_PER_MONTH + 1; i++) expect(sim.step().rejected).toEqual([]);
    expect(sim.view.mission.keepers()[UMMELU]?.shrines).toBe(1);
    const replay = recordReplay(sim, [{ tick: sim.view.tick, hash: sim.hash() }]);
    expect(runReplay(kept, map, def, replay)).toMatchObject({ ok: true });
  });
});
