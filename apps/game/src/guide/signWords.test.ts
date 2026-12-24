import { textCatalogues, type MissionDef } from "@rc/content";
import { createSim, type Command } from "@rc/sim-core";
import { createFormatter } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createTownWatch } from "../herald/watch";
import { content, mapFromRows, rowPath } from "../loop/testSupport";
import { monthsToFire, roadGap, signNotes } from "./signWords";

const ROWS = Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`);
const granary = (x: number, y: number): Command => ({ kind: "placeBuilding", building: "granary", x, y });

function town(commands: readonly Command[], days: number) {
  const sim = createSim(content, mapFromRows("sign-words", ROWS), { id: "sign-words", startFunds: 3000 } as MissionDef, 7);
  for (const command of commands) sim.enqueue(command);
  expect(sim.applyCommands().rejected).toEqual([]);
  for (let tick = 0; tick < days * content.calendar.ticksPerDay; tick++) sim.step();
  const watch = createTownWatch({ view: sim.view, content });
  const notes = (x: number, y: number) => {
    const slot = sim.view.buildings.slotOf(sim.view.grid.layers.occupant[y * sim.view.grid.width + x] ?? -1);
    return { slot, notes: signNotes({ view: sim.view, content, advice: (at, kind) => watch.signAdvice(at, kind) }, slot) };
  };
  return { sim, notes };
}

describe("what the signs over buildings say", () => {
  it("names the hands a building has and needs, and that a town without people has none to give", () => {
    const { notes } = town([{ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) }, granary(10, 9)], 3);
    const [note] = notes(10, 9).notes;
    const need = content.buildings.find((kind) => kind.id === "granary")?.workers;
    expect(note).toMatchObject({ kind: "noHands", wrong: { key: "sign.noHands.wrong", params: { staff: 0, need } } });
    expect(note?.help.map((line) => line.key)).toEqual(["sign.noHands.empty"]);
  });

  it("counts the road that is missing, and says so when there is none at all", () => {
    const { sim, notes } = town([{ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) }, granary(10, 13)], 3);
    const { slot, notes: said } = notes(10, 13);
    expect(said[0]).toMatchObject({ kind: "noRoad", wrong: { key: "sign.noRoad.wrong" } });
    expect(roadGap(sim.view, slot)).toBe(4);
    expect(said[0]?.help[0]).toEqual({ key: "sign.noRoad.gap", params: { tiles: { key: "book.n.tiles", count: 4 } } });
    const bare = town([granary(10, 13)], 3).notes(10, 13).notes;
    expect(bare[0]?.help[0]).toEqual({ key: "sign.noRoad.none" });
  });

  it("warns of a fire that is not there yet: the risk, the value it may start at, and the months until then", () => {
    // Nobody keeps watch: the granary's risk rises until the sign appears.
    const rise = content.buildings.find((kind) => kind.id === "granary")?.fireRisePerMonth ?? 1;
    const months = Math.ceil(content.risk.markerAt / rise) + 1;
    const { sim, notes } = town([{ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) }, granary(10, 9)], months * content.calendar.daysPerMonth);
    const { slot, notes: said } = notes(10, 9);
    const fire = said.find((note) => note.kind === "fireRisk");
    const risk = sim.view.buildings.fireRisk[slot] ?? 0;
    expect(risk).toBeGreaterThanOrEqual(content.risk.markerAt);
    expect(fire?.wrong).toEqual({ key: "sign.fireRisk.wrong" });
    expect(fire?.help[0]).toEqual({
      key: "sign.fireRisk.grows", params: { risk, cap: content.risk.eventAt, months: { key: "guide.span.months", count: Math.ceil((content.risk.eventAt - risk) / rise) } },
    });
    // What the watch lacks is the panel's own sentence.
    expect(fire?.help.at(-1)?.key).toBe("ui.watch.cause.noPost");
    for (const language of ["ru", "en"] as const) {
      const missing: string[] = [];
      const format = createFormatter(language, textCatalogues[language], (key) => missing.push(key));
      for (const note of said) for (const line of [note.wrong, ...note.help]) expect(format.t(line.key, line.params)).not.toMatch(/\{/);
      expect(missing).toEqual([]);
    }
  });

  it("says how many buildings more carry the same sign, so that a street reads as one message", () => {
    const { notes } = town([{ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) }, granary(10, 9), granary(14, 9), granary(18, 9)], 3);
    expect(notes(14, 9).notes[0]?.help.at(-1)).toEqual({ key: "sign.others", params: { buildings: { key: "sign.buildings", count: 2 } } });
  });

  it("counts months up: a risk that is there needs none, one that does not rise has no date", () => {
    expect(monthsToFire(60, 100, 4)).toBe(10);
    expect(monthsToFire(61, 100, 4)).toBe(10);
    expect(monthsToFire(100, 100, 4)).toBe(0);
    expect(monthsToFire(60, 100, 0)).toBeNull();
  });
});
