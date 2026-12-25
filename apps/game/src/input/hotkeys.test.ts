// The rules of the hotkey table (FR-UI-02, UI-M3), checked over the table itself.
import { describe, expect, it } from "vitest";

import { keyList } from "./keyList";
import { CARD_CODES, GESTURE_MODIFIERS, HOTKEYS, LAYER_KEYS, findHotkey, hotkeyCap, hotkeyCaps, keyCap, liveContexts, type Hotkey, type HotkeyContext } from "./hotkeys";

const chordOf = (hotkey: Hotkey): string => `${hotkey.mods}+${hotkey.code}`;

/** Every set of contexts that can be live at the same time. */
const LIVE_SETS: readonly (readonly HotkeyContext[])[] = [
  liveContexts({ modal: false, toolInHand: false, trayOpen: false }),
  liveContexts({ modal: false, toolInHand: true, trayOpen: false }),
  liveContexts({ modal: false, toolInHand: false, trayOpen: true }),
  liveContexts({ modal: false, toolInHand: true, trayOpen: true }),
  liveContexts({ modal: true, toolInHand: true, trayOpen: true }),
];

describe("hotkey table", () => {
  it("binds physical keys only: every code is a KeyboardEvent.code (UI-M3)", () => {
    const CODE = /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Minus|Equal|Space|Enter|Escape)$/;
    for (const hotkey of HOTKEYS) expect(hotkey.code, chordOf(hotkey)).toMatch(CODE);
  });

  it("never uses Tab: it moves the focus between controls (FR-UI-07)", () => {
    expect(HOTKEYS.filter((hotkey) => hotkey.code === "Tab")).toEqual([]);
    expect(CARD_CODES).not.toContain("Tab");
  });

  it("binds no key twice in one context", () => {
    const seen = new Map<string, Hotkey>();
    for (const hotkey of HOTKEYS) {
      const id = `${hotkey.context}/${chordOf(hotkey)}`;
      expect(seen.has(id), `${id} is bound twice`).toBe(false);
      seen.set(id, hotkey);
    }
  });

  it("binds no key twice among contexts that are live together", () => {
    for (const live of LIVE_SETS) {
      const seen = new Set<string>();
      for (const hotkey of HOTKEYS.filter((found) => live.includes(found.context))) {
        const chord = chordOf(hotkey);
        expect(seen.has(chord), `${chord} is bound twice while [${live.join(", ")}] are live`).toBe(false);
        seen.add(chord);
      }
    }
  });

  it("uses no plain letter for two things while a tool is in hand and a tray is open", () => {
    const letters = HOTKEYS.filter((hotkey) => hotkey.context !== "modal" && hotkey.context !== "free" && hotkey.mods === "none" && hotkey.code.startsWith("Key")).map((hotkey) => hotkey.code);
    expect(new Set(letters).size).toBe(letters.length);
    // The card letters are the ones PRD 9.3 leaves free.
    const taken = new Set(HOTKEYS.filter((hotkey) => hotkey.context !== "tray").map((hotkey) => hotkey.code));
    expect(CARD_CODES.filter((code) => taken.has(code))).toEqual([]);
    expect(new Set(CARD_CODES).size).toBe(CARD_CODES.length);
  });

  it("uses at most one modifier per binding, and gesture modifiers are single keys (FR-A11Y-06)", () => {
    for (const hotkey of HOTKEYS) expect(["none", "shift", "mod"]).toContain(hotkey.mods);
    expect(GESTURE_MODIFIERS).toEqual({ flipBend: "alt", fastPan: "shift" });
    // A press with two modifiers matches nothing.
    expect(findHotkey(["map"], { code: "KeyZ", shift: true, mod: true })).toBeUndefined();
  });

  it("holds the key choices of PRD 9.3", () => {
    const at = (code: string, mods: Hotkey["mods"] = "none", context: HotkeyContext = "map") =>
      HOTKEYS.find((hotkey) => hotkey.code === code && hotkey.mods === mods && hotkey.context === context)?.action;
    expect(at("KeyW")).toEqual({ kind: "pan", right: 0, up: 1 });
    expect(at("ArrowLeft")).toEqual({ kind: "pan", right: -1, up: 0 });
    expect(at("Minus")).toEqual({ kind: "zoom", direction: -1 });
    expect(at("Equal")).toEqual({ kind: "zoom", direction: 1 });
    expect(at("KeyQ")?.kind).toBe("rotate");
    expect(at("KeyE")?.kind).toBe("rotate");
    expect(at("KeyP")).toEqual({ kind: "problem", direction: 1 });
    expect(at("KeyP", "shift")).toEqual({ kind: "problem", direction: -1 });
    expect(at("Digit1")).toEqual({ kind: "category", index: 0 });
    expect(at("Digit9")).toEqual({ kind: "category", index: 8 });
    expect(at("Digit2", "shift")).toEqual({ kind: "layerAt", slot: 1 });
    expect(at("KeyR", "none", "tool")).toEqual({ kind: "toolRotate" });
    expect(at("KeyR", "none", "free")).toEqual({ kind: "takeLast" });
    expect(at("Enter", "none", "tool")).toEqual({ kind: "toolConfirm" });
    expect(at("Escape")).toEqual({ kind: "escape" });
    expect(at("Space")).toEqual({ kind: "pause" });
    expect([at("KeyZ"), at("KeyX"), at("KeyC")]).toEqual([{ kind: "speed", speed: 1 }, { kind: "speed", speed: 2 }, { kind: "speed", speed: 4 }]);
    expect(at("KeyL")).toEqual({ kind: "layerNext" });
    expect([at("KeyG"), at("KeyM"), at("KeyH"), at("KeyN")]).toEqual([
      { kind: "open", panel: "council" }, { kind: "open", panel: "valleyMap" }, { kind: "open", panel: "almanac" }, { kind: "open", panel: "heraldLog" },
    ]);
    expect(at("KeyZ", "mod")).toEqual({ kind: "undo" });
    expect(at("KeyS", "mod")).toEqual({ kind: "quickSave" });
    // Quick load: PRD 9.3 names the menu and leaves the key open; the project's own choice.
    expect(at("KeyL", "mod")).toEqual({ kind: "quickLoad" });
  });
});

describe("hotkey lookup", () => {
  it("finds a binding by physical key, whatever letter the layout would type", () => {
    // Under a Russian layout the key at KeyZ types another letter; the code is the same.
    expect(findHotkey(["map"], { code: "KeyZ", shift: false, mod: false })?.action).toEqual({ kind: "speed", speed: 1 });
    expect(findHotkey(["map"], { code: "KeyZ", shift: false, mod: true })?.action).toEqual({ kind: "undo" });
  });

  it("asks the more particular context first, and only live ones", () => {
    const withTray = liveContexts({ modal: false, toolInHand: false, trayOpen: true });
    expect(findHotkey(withTray, { code: "KeyF", shift: false, mod: false })?.action).toEqual({ kind: "card", slot: 0 });
    expect(findHotkey(["map"], { code: "KeyF", shift: false, mod: false })).toBeUndefined();
    expect(findHotkey(["map"], { code: "KeyR", shift: false, mod: false })).toBeUndefined();
    expect(findHotkey(["modal"], { code: "Space", shift: false, mod: false })).toBeUndefined();
    expect(findHotkey(["modal"], { code: "KeyS", shift: false, mod: true })?.action.kind).toBe("quickSave");
    expect(findHotkey(["modal"], { code: "KeyL", shift: false, mod: true })).toBeUndefined();
    expect(findHotkey(["modal"], { code: "Escape", shift: false, mod: false })?.action.kind).toBe("escape");
  });

  it("prints key caps for the dock, the cards and the undo chip", () => {
    expect(keyCap("KeyF")).toBe("F");
    expect(keyCap("Digit7")).toBe("7");
    expect(keyCap("Minus")).toBe("-");
    const mac = hotkeyCaps(true);
    expect([mac.category(0), mac.category(8), mac.category(9)]).toEqual(["1", "9", null]);
    expect([mac.card(0), mac.card(1), mac.card(10)]).toEqual(["F", "V", null]);
    expect(mac.undo).toBe("\u2318Z");
    expect(hotkeyCaps(false).undo).toBe("Ctrl+Z");
    const shifted = HOTKEYS.find((hotkey) => hotkey.mods === "shift" && hotkey.code === "KeyP");
    expect(shifted === undefined ? "" : hotkeyCap(shifted, true)).toBe("\u21E7P");
  });
});

describe("the list of the keys (menu, Almanac)", () => {
  /** Keys that open a panel which does not exist yet, and the shell's own keys that do nothing now. */
  const NOTHING_YET = new Set(["problem", "open council", "open valleyMap", "open heraldLog"]);
  const nameOf = ({ action }: Hotkey): string => (action.kind === "open" ? `open ${action.panel}` : action.kind);

  it("names every key that does something, by its own cap, and none that does nothing yet", () => {
    const rows = keyList(false);
    const caps = new Set(rows.flatMap((row) => row.caps));
    // The card letters stand on the cards, R in hand is the tool's; a run of keys is given by its ends.
    const elsewhere = new Set(["card", "toolRotate", "category", "layerAt"]);
    for (const hotkey of HOTKEYS) {
      const name = nameOf(hotkey);
      if (NOTHING_YET.has(name)) expect(caps.has(hotkeyCap(hotkey, false)), name).toBe(false);
      else if (!elsewhere.has(name)) expect(caps.has(hotkeyCap(hotkey, false)), name).toBe(true);
    }
    expect(rows.find((row) => row.labelKey === "ui.keys.category")).toMatchObject({ caps: ["1", "9"], range: true });
    expect(rows.find((row) => row.labelKey === "ui.keys.layerAt")).toMatchObject({ caps: ["\u21E71", `\u21E7${LAYER_KEYS}`], range: true });
    expect(new Set(rows.map((row) => row.labelKey)).size).toBe(rows.length);
  });

  it("lists the key of the town's sheet only in a town that has one", () => {
    expect(keyList(false).some((row) => row.labelKey === "ui.keys.town")).toBe(false);
    expect(keyList(false, HOTKEYS, true).find((row) => row.labelKey === "ui.keys.town")?.caps).toEqual(["G"]);
  });

  it("prints a Mac's caps on a Mac", () => {
    expect(keyList(true).find((row) => row.labelKey === "ui.keys.undo")?.caps).toEqual(["\u2318Z"]);
  });
});
