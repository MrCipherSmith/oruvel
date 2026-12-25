// What a start of the page opens: the address, and what the running game left behind.
import { describe, expect, it } from "vitest";

import { INTENT_KEY, leaveIntent, parseIntent, planStart, takeIntent, type IntentStore } from "./startPlan";

function memoryStore(broken = false): IntentStore & { readonly items: Map<string, string> } {
  const items = new Map<string, string>();
  const check = (): void => {
    if (broken) throw new Error("storage is blocked");
  };
  return {
    items,
    getItem(key) {
      check();
      return items.get(key) ?? null;
    },
    setItem(key, value) {
      check();
      items.set(key, value);
    },
    removeItem(key) {
      check();
      items.delete(key);
    },
  };
}

describe("a later mission", () => {
  it("is begun by the intent that moving on leaves, and by the address of a check", () => {
    const intent = parseIntent('{"kind":"new","mission":"m02_clay_and_reed"}');
    expect(intent).toEqual({ kind: "new", mission: "m02_clay_and_reed" });
    expect(planStart("", intent)).toEqual({ kind: "new", fixedFolder: false, mission: "m02_clay_and_reed" });
    expect(planStart("?debug=1&new=1&mission=m02_clay_and_reed", null)).toEqual({ kind: "new", fixedFolder: true, mission: "m02_clay_and_reed" });
  });

  it("that the game does not have is not begun", () => {
    expect(parseIntent('{"kind":"new","mission":"m09"}')).toBeNull();
    expect(planStart("?new=1&mission=m09", null)).toEqual({ kind: "new", fixedFolder: true, mission: "m01_first_furrow" });
  });
});

describe("planStart", () => {
  it("shows a player the title, and the checks' addresses what they always opened", () => {
    expect(planStart("", null)).toEqual({ kind: "title" });
    expect(planStart("?lang=en&sw=0", null)).toEqual({ kind: "title" });
    expect(planStart("?debug=1&sw=0&dpr=1", null)).toEqual({ kind: "continue", otherwise: "newCity" });
    expect(planStart("?debug=1&new=1&seed=4", null)).toEqual({ kind: "new", fixedFolder: true, mission: "m01_first_furrow" });
    expect(planStart("?new=1", null)).toEqual({ kind: "new", fixedFolder: true, mission: "m01_first_furrow" });
    expect(planStart("?title=0", null)).toEqual({ kind: "continue", otherwise: "newCity" });
  });
  it("shows the title when the address asks for it, with the debug handle too", () => {
    expect(planStart("?title=1&debug=1", null)).toEqual({ kind: "title" });
    expect(planStart("?title=1&new=1", null)).toEqual({ kind: "title" });
  });
  it("puts what the running game asked for before the address", () => {
    expect(planStart("?new=1&debug=1", { kind: "load", slotId: "city-2/manual/7" })).toEqual({ kind: "load", slotId: "city-2/manual/7" });
    expect(planStart("?new=1", { kind: "title" })).toEqual({ kind: "title" });
    expect(planStart("?title=1", { kind: "new" })).toEqual({ kind: "new", fixedFolder: false, mission: "m01_first_furrow" });
    // After an internal error: the newest save, and the title when there is none.
    expect(planStart("?new=1", { kind: "continue" })).toEqual({ kind: "continue", otherwise: "title" });
  });
});

describe("the intent between two starts of the page", () => {
  it("is read once and then gone", () => {
    const store = memoryStore();
    expect(leaveIntent(store, { kind: "load", slotId: "city-1/quick/0" })).toBe(true);
    expect(takeIntent(store)).toEqual({ kind: "load", slotId: "city-1/quick/0" });
    expect(store.items.has(INTENT_KEY)).toBe(false);
    expect(takeIntent(store)).toBeNull();
  });
  it("is nothing when the storage is shut or missing, and says so when it cannot be left", () => {
    expect(takeIntent(null)).toBeNull();
    expect(takeIntent(memoryStore(true))).toBeNull();
    expect(leaveIntent(null, { kind: "title" })).toBe(false);
    expect(leaveIntent(memoryStore(true), { kind: "title" })).toBe(false);
  });
  it("takes nothing it does not know from the storage", () => {
    expect(parseIntent(null)).toBeNull();
    expect(parseIntent("not json")).toBeNull();
    expect(parseIntent('"title"')).toBeNull();
    expect(parseIntent('{"kind":"erase"}')).toBeNull();
    expect(parseIntent('{"kind":"load"}')).toBeNull();
    expect(parseIntent('{"kind":"load","slotId":""}')).toBeNull();
    expect(parseIntent(JSON.stringify({ kind: "load", slotId: "x".repeat(121) }))).toBeNull();
    expect(parseIntent('{"kind":"continue","more":1}')).toEqual({ kind: "continue" });
  });
});
