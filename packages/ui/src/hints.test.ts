// When a hint comes and goes, without a page and without a clock; and where a small plate stands.
import { loadHints, type HintCardId, type HintId } from "@rc/content";
import { describe, expect, it } from "vitest";

import { hintChooser } from "./hints";
import type { HintsSetting } from "./settings";
import { placeTip, tipWords } from "./tips";

const def = loadHints();
const S = 1000;
const GAP = def.gapSeconds * S;
const FRESH: HintsSetting = { on: true, seen: [] };

function run(first: HintsSetting = FRESH) {
  const had: HintId[] = [];
  let setting = first;
  const chooser = hintChooser(def, (id) => void had.push(id));
  return {
    had, chooser,
    set: (next: HintsSetting) => void (setting = next),
    look: (ms: number, due: readonly HintCardId[] = [], done: readonly HintId[] = []) => chooser.look(ms, new Set(due), new Set(done), setting),
  };
}

describe("the hints", () => {
  it("come one at a time when their moment has held a little, in the order of the data, with a pause between them", () => {
    const { look, had } = run();
    expect(look(0, ["layers", "turn"])).toBeNull();
    expect(look(def.settleMs, ["layers", "turn"])).toBe("turn");
    expect(look(2 * S, ["layers", "turn"])).toBe("turn");
    const over = def.settleMs + def.showSeconds * S;
    expect(look(over, ["layers", "turn"])).toBeNull();
    expect(had).toEqual(["turn"]);
    expect(look(over + GAP - 1, ["layers", "turn"])).toBeNull();
    expect(look(over + GAP, ["layers", "turn"])).toBe("layers");
  });
  it("go with their moment: one that was not up long enough to be read comes again, one that was does not", () => {
    const { look, had } = run();
    look(0, ["sheet"]);
    expect(look(2 * S, ["sheet"])).toBe("sheet");
    expect(look(3 * S)).toBeNull();
    expect(had).toEqual([]);
    look(3 * S + GAP, ["sheet"]);
    expect(look(6 * S + GAP, ["sheet"])).toBe("sheet");
    expect(look((6 + def.seenSeconds) * S + GAP)).toBeNull();
    expect(had).toEqual(["sheet"]);
    look(1000 * S, ["sheet"]);
    expect(look(1100 * S, ["sheet"])).toBeNull();
  });
  it("are not for a player who does the thing unasked, and end when it is done", () => {
    const { look, had } = run();
    look(0, ["layers"], ["layers"]);
    expect(look(5 * S, ["layers"])).toBeNull();
    look(6 * S, ["sheet"]);
    expect(look(8 * S, ["sheet"])).toBe("sheet");
    expect(look(9 * S, ["sheet"], ["sheet"])).toBeNull();
    expect(had).toEqual(["layers", "sheet"]);
  });
  it("stay away when they were had in another town, or are switched off, and come back when asked for", () => {
    const { look, set, had, chooser } = run({ on: true, seen: ["turn"] });
    look(0, ["turn"]);
    expect(look(5 * S, ["turn"])).toBeNull();
    set({ on: false, seen: ["turn"] });
    look(6 * S, ["layers"]);
    expect(look(9 * S, ["layers"])).toBeNull();
    set(FRESH);
    look(10 * S, ["turn"]);
    expect(look(12 * S, ["turn"])).toBe("turn");
    chooser.dismiss(13 * S);
    expect(had).toEqual(["turn"]);
    expect(look(14 * S, ["turn"])).toBeNull();
  });
});

describe("a small plate beside its thing", () => {
  const view = { width: 400, height: 800 };
  const size = { width: 200, height: 60 };
  it("stands on the first side with room, inside the window, with its pointer at the thing", () => {
    expect(placeTip({ left: 180, top: 20, right: 220, bottom: 60 }, size, view)).toEqual({ side: "below", left: 100, top: 68, tip: 100 });
    // At the right edge the plate is pushed in and its pointer moves out.
    expect(placeTip({ left: 360, top: 740, right: 396, bottom: 780 }, size, view)).toEqual({ side: "above", left: 194, top: 672, tip: 184 });
    expect(placeTip({ left: 350, top: 300, right: 396, bottom: 500 }, size, view, ["left", "above"])).toMatchObject({ side: "left", left: 142, top: 370, tip: 30 });
  });
  it("takes the side with the most room when none has enough", () => {
    expect(placeTip({ left: 0, top: 50, right: 400, bottom: 780 }, size, view, ["left", "above", "below"])).toMatchObject({ side: "above", top: 6 });
  });
  it("reads the first line of a title as the name", () => {
    expect(tipWords("Казна\nНалог 12\nЖалованье 8")).toEqual({ name: "Казна", more: "Налог 12\nЖалованье 8" });
    expect(tipWords("Свернуть")).toEqual({ name: "Свернуть", more: "" });
  });
});
