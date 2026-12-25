// The keys of the game as a list for people: the menu's page "Controls" and the Almanac print
// it (D_desktop_controls). Every cap comes from the one hotkey table, so the list cannot say
// another key than the one that works; `hotkeys.test.ts` checks that each key that does
// something is in the list, and that a key whose panel does not exist yet is not.

import type { TextKey } from "@rc/content";

import { HOTKEYS, hotkeyCap, keyCap, type Hotkey, type HotkeyAction } from "./hotkeys";

export interface KeyListRow {
  readonly labelKey: TextKey;
  /** Key caps, in order. A range is given by its ends. */
  readonly caps: readonly string[];
  /** The caps are the two ends of a run of keys. */
  readonly range?: true;
}

/** What each row lists. A row with `range` prints its first and its last key only. */
const ROWS: readonly { readonly labelKey: TextKey; readonly match: (action: HotkeyAction) => boolean; readonly range?: true }[] = [
  { labelKey: "ui.keys.move", match: (action) => action.kind === "pan" },
  { labelKey: "ui.keys.zoom", match: (action) => action.kind === "zoom" },
  { labelKey: "ui.keys.turn", match: (action) => action.kind === "rotate" },
  { labelKey: "ui.keys.overview", match: (action) => action.kind === "overview" },
  { labelKey: "ui.keys.layerNext", match: (action) => action.kind === "layerNext" },
  { labelKey: "ui.keys.layerAt", match: (action) => action.kind === "layerAt", range: true },
  { labelKey: "ui.keys.category", match: (action) => action.kind === "category", range: true },
  { labelKey: "ui.keys.takeLast", match: (action) => action.kind === "takeLast" },
  { labelKey: "ui.keys.turnBuilding", match: (action) => action.kind === "toolRotate" },
  { labelKey: "ui.keys.confirm", match: (action) => action.kind === "toolConfirm" },
  { labelKey: "ui.keys.undo", match: (action) => action.kind === "undo" },
  { labelKey: "ui.keys.back", match: (action) => action.kind === "escape" },
  { labelKey: "ui.keys.pause", match: (action) => action.kind === "pause" },
  { labelKey: "ui.keys.speed", match: (action) => action.kind === "speed" },
  { labelKey: "ui.keys.book", match: (action) => action.kind === "open" && action.panel === "almanac" },
  { labelKey: "ui.keys.log", match: (action) => action.kind === "open" && action.panel === "heraldLog" },
  // The town's sheet: only in a town that has one (mission 2; D_m2_panels).
  { labelKey: "ui.keys.town", match: (action) => action.kind === "open" && action.panel === "council" },
  { labelKey: "ui.keys.quickSave", match: (action) => action.kind === "quickSave" },
  { labelKey: "ui.keys.quickLoad", match: (action) => action.kind === "quickLoad" },
];

/** The list, with the row about Shift beside the pan keys, which is no key of its own, after the first. `town`: the town pays its own way and has a sheet. */
export function keyList(mac: boolean, table: readonly Hotkey[] = HOTKEYS, town = false): KeyListRow[] {
  const rows: KeyListRow[] = [];
  for (const { labelKey, match, range } of ROWS) {
    if (labelKey === "ui.keys.town" && !town) continue;
    const caps = [...new Set(table.filter((hotkey) => match(hotkey.action)).map((hotkey) => hotkeyCap(hotkey, mac)))];
    const first = caps[0];
    const last = caps[caps.length - 1];
    if (first === undefined || last === undefined) continue;
    rows.push(range === true && caps.length > 2 ? { labelKey, caps: [first, last], range } : { labelKey, caps });
    if (labelKey === "ui.keys.move") rows.push({ labelKey: "ui.keys.moveFast", caps: [keyCap("Shift")] });
  }
  return rows;
}
