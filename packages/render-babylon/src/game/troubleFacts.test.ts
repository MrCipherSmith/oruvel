// The pure rest of the troubles: what the view remembers, what a house shows, where a model burns.

import { loadBaseContent, loadTroubleLook } from "@rc/content";
import { describe, expect, it } from "vitest";

import { buildSoup } from "../spike/primitives.js";
import { homeLook, type HomeFacts } from "./homeLook.js";
import { slotHex } from "./look.js";
import { modelSpots } from "./modelSpots.js";
import { TroubleMemory, type TroubleEvent } from "./troubleMemory.js";

const look = loadTroubleLook();
const events = (list: readonly (TroubleEvent & Readonly<Record<string, unknown>>)[]): readonly TroubleEvent[] => list;
const DAY = loadBaseContent().calendar.ticksPerDay;

describe("what the view remembers", () => {
  const memory = (): TroubleMemory => new TroubleMemory(look, DAY);

  it("a fire, where it leapt from, and what became of it", () => {
    const now = memory();
    now.note(events([{ kind: "fireStarted", id: 3, spreadFrom: -1 }]), 100, () => 0);
    now.note(events([{ kind: "fireStarted", id: 4, spreadFrom: 3 }]), 180, () => 0);
    expect(now.started.get(3)).toBe(100);
    expect(now.leaps).toEqual([{ from: 3, to: 4, tick: 180 }]);
    // Rubble is a building with an id of its own.
    now.note(events([{ kind: "buildingBurnt", id: 9, previous: 3 }]), 300, () => 1);
    expect(now.started.has(3)).toBe(false);
    expect(now.burnt.get(9)).toBe(300);
    now.note(events([{ kind: "fireOut", id: 4 }]), 310, (id) => (id === 4 ? 0.6 : 0));
    expect(now.putOut.get(4)).toEqual({ tick: 310, soot: 0.6 });
    expect(now.started.has(4)).toBe(false);
  });

  it("walls that fell in, from the building's old number to the rubble's", () => {
    const now = memory();
    now.note(events([{ kind: "buildingCollapsed", id: 9, previous: 3 }]), 300, () => 0);
    expect(now.fallen.get(9)).toBe(300);
    expect(now.burnt.size).toBe(0);
    now.forget(300 + 60 * DAY);
    expect(now.fallen.size).toBe(0);
  });

  it("nothing for longer than it shows", () => {
    const now = memory();
    now.note(events([{ kind: "buildingBurnt", id: 9, previous: 3 }, { kind: "fireOut", id: 4 }, { kind: "houseAbandoned", id: 5 }]), 0, () => 1);
    now.forget(DAY);
    expect([now.burnt.size, now.putOut.size, now.closed.size]).toEqual([1, 1, 1]);
    now.forget(60 * DAY);
    expect([now.burnt.size, now.putOut.size, now.closed.size]).toEqual([0, 0, 0]);
  });
});

describe("what a house shows", () => {
  const facts: HomeFacts = { residents: 8, arriving: 0, tier: 1, burns: false, fed: true, watered: true, closed: false };
  const seen = (more: Partial<HomeFacts>): ReturnType<typeof homeLook> => homeLook({ ...facts, ...more }, look);

  it("a lit hearth and full jars, or a cold one and dry ones", () => {
    expect(seen({})).toEqual({ hearth: "lit", jars: "full", barred: false, bed: false, dust: 0 });
    expect(seen({ watered: false })).toMatchObject({ hearth: "lit", jars: "dry", dust: 0 });
    expect(seen({ fed: false })).toMatchObject({ hearth: "cold", jars: "full", barred: false });
    expect(seen({ fed: false, watered: false }).dust).toBeGreaterThan(seen({ fed: false }).dust);
  });

  it("a barred gate once nobody lives there, until a family is on its way", () => {
    expect(seen({ residents: 0 })).toMatchObject({ barred: true, jars: null });
    expect(seen({ residents: 0, tier: 0, closed: true }).barred).toBe(true);
    expect(seen({ residents: 0, tier: 0, closed: true, arriving: 4 }).barred).toBe(false);
    // A lot that was only marked out has nothing to bar.
    expect(seen({ residents: 0, tier: 0 })).toEqual({ hearth: null, jars: null, barred: false, bed: false, dust: 0 });
  });

  it("a bed under a cloth while people are ill there", () => {
    expect(seen({ sick: true })).toMatchObject({ hearth: "lit", bed: true });
    expect(seen({ sick: true, residents: 0 }).bed).toBe(false);
    expect(seen({ sick: true, burns: true }).bed).toBe(false);
  });

  it("nothing of it while it burns", () => {
    expect(seen({ burns: true, fed: false })).toEqual({ hearth: null, jars: null, barred: false, bed: false, dust: 0 });
  });
});

describe("where a model burns", () => {
  const model = buildSoup([
    { shape: "box", center: [0, 0.5, 0], size: [1.6, 1, 1.2], color: slotHex("soil_dry") },
    { shape: "box", center: [0.3, 0.3, -0.61], size: [0.3, 0.6, 0.04], color: slotHex("opening_dark") },
  ], true);

  it("on its roof, spread out, and at its door, outwards", () => {
    const spots = modelSpots(model, 6, 3);
    expect(spots.roof).toHaveLength(6);
    for (const spot of spots.roof) expect(spot.y).toBeCloseTo(1, 3);
    const apart = spots.roof.flatMap((a, i) => spots.roof.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z)));
    expect(Math.min(...apart)).toBeGreaterThan(0.3);
    expect(spots.openings[0]?.x).toBeCloseTo(0.3, 1);
    expect(spots.openings[0]?.outZ).toBeLessThan(-0.7);
  });

  it("at the same places every time", () => {
    expect(modelSpots(model, 6, 3)).toEqual(modelSpots(model, 6, 3));
  });
});
