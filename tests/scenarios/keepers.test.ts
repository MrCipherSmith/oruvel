// The Keepers in a town (decision D_keepers; rule in sim-core systems/keepers; docs/planning/keepers.md): that shrines
// tend houses, that a tier asks for as many Keepers as have arrived and no more, that "Tended" adds up the months a
// Keeper looks at, and that saves and replays hold it all. The day on which a Keeper asks is keepers-day.test.ts.
import { describe, expect, it } from "vitest";
import type { ContentDb, MissionDef } from "../../packages/content/src/index";
import { createSim, loadSim, recordReplay, runReplay } from "../../packages/sim-core/src/index";
import type { Sim } from "../../packages/sim-core/src/index";
import { SANDBOX_MISSION, placeBuilding, placeRoad } from "./dsl";
import { KESTI, PAINTED, SHRINE, UMMELU, allowedBuildings, counted, highest, houses, keepers, kept, keptTown, months, setNumber, table } from "./keeper-town";
import type { Doc } from "./keeper-town";
import { content2, fillGranary, mission2, purseTown } from "./purse-town";
import { MONTHS, TICKS_PER_MONTH, valley } from "./town";
import type { Town } from "./town";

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
    expect(ummelu).toMatchObject({ keeper: UMMELU, bond: kept.keepers?.bondStart, shrines: 0, manned: 0, now: nobody, soFar: null, last: null, next: null, asked: 0, answered: null });
    expect(ummelu?.offering).toMatchObject({ amount: kept.keepers?.offering.least, fixed: false, held: 0, underWay: 0, on: true, wait: "noShrine" });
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

  type Saved = Doc["systems"]["keepers"];
  /** The town read back from a save in which something was changed. */
  const reread = (town: Town, change: (saved: Saved) => void): Sim => {
    const doc = town.sim.serialize();
    change(doc.systems.keepers);
    return loadSim(kept, doc);
  };

  it("the numbers of a Keeper are part of the hash, and a town without Keepers has no row", () => {
    const town = keptTown([UMMELU, KESTI], []);
    expect(reread(town, () => undefined).hash()).toBe(town.sim.hash());
    expect(reread(town, (saved) => { setNumber(saved, "bond", 4); }).hash()).not.toBe(town.sim.hash());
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
    expect(() => reread(town, (saved) => { setNumber(saved, "bond", 6); })).toThrow("fit");
    expect(() => reread(town, (saved) => { setNumber(saved, "served", 3); })).toThrow("fit");
    expect(() => reread(town, (saved) => { setNumber(saved, "bond", -1); })).toThrow("bond");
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
    sim.enqueue({ kind: "setOffering", keeper: "ummelu", on: false });
    for (let i = 0; i < 2; i++) expect(sim.step().rejected).toEqual([]);
    expect(sim.view.mission.keepers()[UMMELU]?.offering.on).toBe(false);
    const replay = recordReplay(sim, [{ tick: sim.view.tick, hash: sim.hash() }]);
    expect(runReplay(kept, map, def, replay)).toMatchObject({ ok: true });
  });
});
