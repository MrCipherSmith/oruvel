// The one hotkey table (FR-UI-02, UI-M3). Keys are physical keys (`KeyboardEvent.code`), so
// they are the same under a Russian and a Latin layout. Which key does what follows PRD
// section 9.3 and nothing else; the card letters are this project's own choice of the
// letters that section leaves free.
//
// A binding lives in one context. "map" is live whenever the map has the keyboard; "tool"
// is added while a placing tool is in hand and "free" while none is, "tray" while a dock
// tray is open; "modal"
// replaces all of them while a confirmation is open. Hotkeys are off while a text field
// has focus. Tab is never bound: it moves the focus (FR-UI-07). The table's rules are
// checked by `hotkeys.test.ts`.

import type { SpeedStep } from "@rc/ui";

export type HotkeyContext = "map" | "tool" | "free" | "tray" | "modal";

/** "mod" is the platform's command key: Cmd on a Mac, Ctrl elsewhere. */
export type HotkeyMods = "none" | "shift" | "mod";

export type HotkeyAction =
  // Camera (the router sends these to the view port).
  | { readonly kind: "pan"; readonly right: -1 | 0 | 1; readonly up: -1 | 0 | 1 }
  | { readonly kind: "zoom"; readonly direction: 1 | -1 }
  | { readonly kind: "rotate"; readonly direction: 1 | -1 }
  // Tools (the router sends these to the tool in hand).
  | { readonly kind: "toolRotate" }
  | { readonly kind: "toolConfirm" }
  // The Escape chain: top layer, then the tool, then the menu.
  | { readonly kind: "escape" }
  // Everything below goes to the shell.
  | { readonly kind: "pause" }
  | { readonly kind: "speed"; readonly speed: SpeedStep }
  | { readonly kind: "category"; readonly index: number }
  | { readonly kind: "card"; readonly slot: number }
  | { readonly kind: "problem"; readonly direction: 1 | -1 }
  /** The map's layers: the fitting one or the next at hand (after the last, none), and one of those at hand by its place in the row. */
  | { readonly kind: "layerNext" }
  | { readonly kind: "layerAt"; readonly slot: number }
  /** Folds the overview of the valley to its button, or opens it. */
  | { readonly kind: "overview" }
  /** The building or road chosen last, in hand again. */
  | { readonly kind: "takeLast" }
  | { readonly kind: "open"; readonly panel: "council" | "valleyMap" | "almanac" | "heraldLog" }
  | { readonly kind: "undo" }
  | { readonly kind: "quickSave" }
  | { readonly kind: "quickLoad" };

export type ShellAction = Exclude<HotkeyAction, { readonly kind: "pan" | "zoom" | "rotate" | "toolRotate" | "toolConfirm" | "escape" }>;

export interface Hotkey {
  readonly code: string;
  readonly mods: HotkeyMods;
  readonly context: HotkeyContext;
  readonly action: HotkeyAction;
  /** A held key: the action lasts from key down to key up (pan). */
  readonly hold?: true;
}

const key = (context: HotkeyContext, code: string, action: HotkeyAction, mods: HotkeyMods = "none"): Hotkey => ({ code, mods, context, action });
const held = (context: HotkeyContext, code: string, action: HotkeyAction): Hotkey => ({ code, mods: "none", context, action, hold: true });

const range = (count: number): number[] => Array.from({ length: count }, (_, index) => index);

/**
 * Card letters by slot: the letters PRD 9.3 leaves free (not W A S D, Q E, R, P, Z X C, L,
 * G M H N), left hand first. A tray never shows more cards than this without scrolling to
 * a click.
 */
export const CARD_CODES: readonly string[] = ["KeyF", "KeyV", "KeyB", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyJ", "KeyK"];

/** How many layers have a key: the three at hand, as many as the overview has buttons for (`overview/overview.ts`). */
export const LAYER_KEYS = 3;

export const HOTKEYS: readonly Hotkey[] = [
  // Move the view: W A S D or the arrow keys.
  held("map", "KeyW", { kind: "pan", right: 0, up: 1 }),
  held("map", "KeyA", { kind: "pan", right: -1, up: 0 }),
  held("map", "KeyS", { kind: "pan", right: 0, up: -1 }),
  held("map", "KeyD", { kind: "pan", right: 1, up: 0 }),
  held("map", "ArrowUp", { kind: "pan", right: 0, up: 1 }),
  held("map", "ArrowLeft", { kind: "pan", right: -1, up: 0 }),
  held("map", "ArrowDown", { kind: "pan", right: 0, up: -1 }),
  held("map", "ArrowRight", { kind: "pan", right: 1, up: 0 }),
  // Zoom: - and =.
  key("map", "Minus", { kind: "zoom", direction: -1 }),
  key("map", "Equal", { kind: "zoom", direction: 1 }),
  // Rotate by 90 degrees: Q and E.
  key("map", "KeyQ", { kind: "rotate", direction: -1 }),
  key("map", "KeyE", { kind: "rotate", direction: 1 }),
  // Next and previous building with a problem: P and Shift+P.
  key("map", "KeyP", { kind: "problem", direction: 1 }),
  key("map", "KeyP", { kind: "problem", direction: -1 }, "shift"),
  // Choose a building: category keys 1 to 9, then the letter shown on the card.
  ...range(9).map((index) => key("map", `Digit${index + 1}`, { kind: "category", index })),
  ...CARD_CODES.map((code, slot) => key("tray", code, { kind: "card", slot })),
  // With nothing in hand, R takes the building chosen last again (D_desktop_controls). With a
  // tool in hand the same key stays the ghost's turn (PRD 9.3): the two are never live together.
  key("free", "KeyR", { kind: "takeLast" }),
  // Place: R rotates the ghost, Enter confirms.
  key("tool", "KeyR", { kind: "toolRotate" }),
  key("tool", "Enter", { kind: "toolConfirm" }),
  // Cancel the tool, close the top panel.
  key("map", "Escape", { kind: "escape" }),
  key("modal", "Escape", { kind: "escape" }),
  // Pause and speeds: Space; Z X C.
  key("map", "Space", { kind: "pause" }),
  key("map", "KeyZ", { kind: "speed", speed: 1 }),
  key("map", "KeyX", { kind: "speed", speed: 2 }),
  key("map", "KeyC", { kind: "speed", speed: 4 }),
  // The map's layers: Shift+1..3 for one of the three at hand, L for the one that fits what is in
  // hand or selected, else for the next of the three (D_layers_and_routes).
  key("map", "KeyL", { kind: "layerNext" }),
  ...range(LAYER_KEYS).map((slot) => key("map", `Digit${slot + 1}`, { kind: "layerAt", slot }, "shift")),
  // The overview of the valley: Shift+M. M alone stays with the Valley Map of the campaign.
  key("map", "KeyM", { kind: "overview" }, "shift"),
  // Council, Valley Map, Almanac, Herald log: G, M, H, N.
  key("map", "KeyG", { kind: "open", panel: "council" }),
  key("map", "KeyM", { kind: "open", panel: "valleyMap" }),
  key("map", "KeyH", { kind: "open", panel: "almanac" }),
  key("map", "KeyN", { kind: "open", panel: "heraldLog" }),
  // Undo the last placement: Cmd+Z. Quick save: Cmd+S.
  key("map", "KeyZ", { kind: "undo" }, "mod"),
  key("map", "KeyS", { kind: "quickSave" }, "mod"),
  // Under the menu, the Almanac or a question as well: the menu prints this key beside its entry,
  // and a browser left with it opens its own "save page".
  key("modal", "KeyS", { kind: "quickSave" }, "mod"),
  // Quick load: Cmd+L ("load"), which asks before it loads (PRD 9.3 names the menu and the
  // question, and leaves the key open). L without a modifier takes the map's next layer, as S
  // without one moves the view; no card letter is taken.
  key("map", "KeyL", { kind: "quickLoad" }, "mod"),
];

/**
 * Modifiers that change a gesture while they are held. They are not chords: each is one
 * modifier on its own (FR-A11Y-06). The bend of a road drag is flipped by Alt (FR-ROAD-01
 * leaves the key open). Shift beside a pan key moves the view faster (D_desktop_controls); it
 * may come before or after the key. A tool stays in hand after placing without any key
 * (D_tools_stay).
 */
export const GESTURE_MODIFIERS = { flipBend: "alt", fastPan: "shift" } as const;

/** The contexts that are live together with `context`. */
export function liveContexts(state: { readonly modal: boolean; readonly toolInHand: boolean; readonly trayOpen: boolean }): HotkeyContext[] {
  if (state.modal) return ["modal"];
  const live: HotkeyContext[] = [];
  // The more particular context is asked first.
  if (state.trayOpen) live.push("tray");
  live.push(state.toolInHand ? "tool" : "free");
  live.push("map");
  return live;
}

export interface KeyChord {
  readonly code: string;
  readonly shift: boolean;
  /** Ctrl or Cmd is down. */
  readonly mod: boolean;
}

const modsOf = (chord: KeyChord): HotkeyMods | null => (chord.mod ? (chord.shift ? null : "mod") : chord.shift ? "shift" : "none");

/** The binding for a key press in the live contexts, or undefined. */
export function findHotkey(live: readonly HotkeyContext[], chord: KeyChord, table: readonly Hotkey[] = HOTKEYS): Hotkey | undefined {
  const mods = modsOf(chord);
  if (mods === null) return undefined;
  for (const context of live) {
    const found = table.find((hotkey) => hotkey.context === context && hotkey.code === chord.code && hotkey.mods === mods);
    if (found !== undefined) return found;
  }
  return undefined;
}

const CAPS: Readonly<Record<string, string>> = {
  Shift: "\u21E7", Minus: "-", Equal: "=", Space: "\u2423", Enter: "\u21B5", Escape: "Esc",
  ArrowUp: "\u2191", ArrowDown: "\u2193", ArrowLeft: "\u2190", ArrowRight: "\u2192",
};

/** What is printed on the key in the Latin layout: the cap shown on cards and in settings. */
export function keyCap(code: string): string {
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter?.[1] !== undefined) return letter[1];
  const digit = /^Digit([0-9])$/.exec(code);
  if (digit?.[1] !== undefined) return digit[1];
  return CAPS[code] ?? code;
}

/** A binding's cap with its modifier, for example "⌘Z" on a Mac and "Ctrl+Z" elsewhere. */
export function hotkeyCap(hotkey: Hotkey, mac: boolean): string {
  const cap = keyCap(hotkey.code);
  if (hotkey.mods === "mod") return mac ? `\u2318${cap}` : `Ctrl+${cap}`;
  return hotkey.mods === "shift" ? `\u21E7${cap}` : cap;
}

/** The caps the bridge prints on the dock, the cards and the undo chip (`HotkeyCaps` of the loop). */
export function hotkeyCaps(mac: boolean, table: readonly Hotkey[] = HOTKEYS): {
  category(index: number): string | null; card(slot: number): string | null; readonly undo: string | null;
  readonly quickSave: string | null; readonly quickLoad: string | null;
  layer(slot: number): string | null; readonly layerNext: string | null; readonly overview: string | null; readonly valleyMap: { readonly cap: string; readonly code: string } | null; readonly takeLast: string | null;
  readonly turnBuilding: string | null;
  speed(speed: SpeedStep): string | null;
} {
  const capOf = (match: (action: HotkeyAction) => boolean): string | null => {
    const found = table.find((hotkey) => match(hotkey.action));
    return found === undefined ? null : hotkeyCap(found, mac);
  };
  return {
    category: (index) => capOf((action) => action.kind === "category" && action.index === index),
    card: (slot) => capOf((action) => action.kind === "card" && action.slot === slot),
    undo: capOf((action) => action.kind === "undo"),
    quickSave: capOf((action) => action.kind === "quickSave"),
    quickLoad: capOf((action) => action.kind === "quickLoad"),
    layer: (slot) => capOf((action) => action.kind === "layerAt" && action.slot === slot),
    layerNext: capOf((action) => action.kind === "layerNext"),
    overview: capOf((action) => action.kind === "overview"),
    valleyMap: ((found) => (found === undefined ? null : { cap: hotkeyCap(found, mac), code: found.code }))(table.find(({ action }) => action.kind === "open" && action.panel === "valleyMap")),
    takeLast: capOf((action) => action.kind === "takeLast"),
    turnBuilding: capOf((action) => action.kind === "toolRotate"),
    speed: (speed) => capOf((action) => action.kind === "speed" && action.speed === speed),
  };
}
