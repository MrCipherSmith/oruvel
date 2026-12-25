// The menu of a running game and what feeds it: saving under a name, the quick save and the
// quick load, the saves list, a copy of the town in a file, and the way back to the title.
// An additive companion of the in-game bridge, like the guidance: the shell implements
// `GameMenuBridge` over the save store, and the interface never touches storage (UI-M4).
// Which page of the menu is open is interface state and lives here.

import { batch, signal } from "@preact/signals";
import type { CalendarDef, TextKey } from "@rc/content";

import type { ContinueSave, OfferedMission, SaveCity, SaveEntry } from "./front";
import { closeSettingsLayer, settingsPage } from "./settings";
import type { TextParams } from "./text/format";

/**
 * What the game says about a save: "done" for a save the player asked for, "failed" with the
 * reason and one next step (FR-SAVE-10). A save the game made by itself shows the quill only.
 */
export interface SaveNoticeSample {
  /** A new notice has a new id. */
  readonly id: number;
  readonly tone: "done" | "failed";
  readonly textKey: TextKey;
  readonly textParams?: TextParams;
  /** The one suggested next step. */
  readonly nextKey?: TextKey;
  /** The label of a step the notice offers to take itself. */
  readonly actionKey?: TextKey;
}

export interface GameMenuState {
  /** Every save in the store, grouped by city, as on the saves screen of the title. */
  readonly cities: readonly SaveCity[];
  readonly storageNotice: boolean;
  /** The towns of the other missions to go on with, as on the title. */
  readonly towns?: readonly ContinueSave[];
  /** Later missions that can be begun, as on the title. */
  readonly offered?: readonly OfferedMission[];
  /** The quick save of this town, or null when there is none to load. */
  readonly quickSave: SaveEntry | null;
  readonly notice: SaveNoticeSample | null;
  /** True for a moment after any save was written: the quill (FR-SAVE-02). */
  readonly quill: boolean;
  /** False when the town cannot be saved (after an internal error): saving is switched off and says why. */
  readonly canSave: boolean;
  /** Key caps of the two hotkeys, or null. */
  readonly hotkeys: { readonly quickSave: string | null; readonly quickLoad: string | null };
  /** Longest name of a save, in characters. */
  readonly maxNameLength: number;
}

export interface GameMenuBridge {
  readonly calendar: CalendarDef;
  readonly version: string;
  /** Registers the receiver of states and sends it the current one at once. Returns "stop". */
  subscribe(listener: (state: GameMenuState) => void): () => void;
  /** The menu was opened or closed: the clock stands while it is open. */
  setOpen(open: boolean): void;
  /** Saves under a name; an empty name is allowed. Always a new save: none is written over (FR-SAVE-04). */
  saveAs(name: string): void;
  quickSave(): void;
  /** Called only after the player confirmed. */
  quickLoad(): void;
  /** Writes the town as it is now to a file, without the store (FR-SAVE-10). */
  keepCopy(): void;
  toTitle(): void;
  /** Saves the town and begins a mission of those offered. */
  beginMission?(missionId: string): void;
  loadSave(saveId: string): void;
  exportSave(saveId: string): void;
  /** Called only after the player confirmed. */
  deleteSave(saveId: string): void;
  importSave(): void;
  dismissStorageNotice(): void;
  dismissNotice(id: number): void;
  /** Takes the step a notice offered. */
  noticeAction(id: number): void;
}

export type GameMenuPage = "closed" | "menu" | "name" | "quickLoad" | "saves" | "settings";

const EMPTY_STATE: GameMenuState = {
  cities: [], storageNotice: false, quickSave: null, notice: null, quill: false, canSave: false,
  hotkeys: { quickSave: null, quickLoad: null }, maxNameLength: 40,
};

export const menuState = signal<GameMenuState>(EMPTY_STATE);
export const menuPage = signal<GameMenuPage>("closed");
/** True when the shell gave a menu bridge: without one the interface shows no menu button. */
export const menuConnected = signal(false);

let port: GameMenuBridge | null = null;
let stop: (() => void) | null = null;

export const menuPort = (): GameMenuBridge | null => port;

/** Joins the interface to the shell's menu, or with null takes it away. */
export function connectGameMenu(next: GameMenuBridge | null): void {
  stop?.();
  stop = null;
  port = next;
  batch(() => {
    menuPage.value = "closed";
    menuConnected.value = next !== null;
    if (next === null) menuState.value = EMPTY_STATE;
  });
  if (next !== null) {
    stop = next.subscribe((state) => {
      menuState.value = state;
    });
  }
}

/** Opens a page of the menu, or closes the menu. The shell hears of open and closed only. */
export function showMenuPage(page: GameMenuPage): void {
  if (port === null || menuPage.value === page) return;
  if (page === "settings") settingsPage.value = "list";
  const wasOpen = menuPage.value !== "closed";
  menuPage.value = page;
  const isOpen = page !== "closed";
  if (wasOpen !== isOpen) port.setOpen(isOpen);
}

/** The quick-load key: asks first, and only when there is a quick save (FR-SAVE-04). */
export function askQuickLoad(): void {
  showMenuPage("quickLoad");
}

/** Escape and the right click: one step back inside the settings, a page goes back to the menu, the menu closes. False when the menu was not open. */
export function closeMenuLayer(): boolean {
  const page = menuPage.value;
  if (page === "closed") return false;
  if (page === "settings" && closeSettingsLayer()) return true;
  showMenuPage(page === "menu" || page === "quickLoad" ? "closed" : "menu");
  return true;
}

export function saveAs(name: string): void {
  port?.saveAs(name);
  showMenuPage("closed");
}

export function quickSave(): void {
  port?.quickSave();
  showMenuPage("closed");
}

let saveNamed: (() => void) | null = null;

/** The page that asks for a name hands over how it saves, for as long as it is there. */
export function whileNaming(save: () => void): () => void {
  saveNamed = save;
  return () => {
    if (saveNamed === save) saveNamed = null;
  };
}

/** The quick save's key, wherever it is pressed: the menu closes as after its own entry, so that what is said about the save is seen. */
export function quickSaveKey(): void {
  if (menuPage.value === "name" && saveNamed !== null) saveNamed();
  else quickSave();
}

export function confirmQuickLoad(): void {
  port?.quickLoad();
  showMenuPage("closed");
}

export function keepCopy(): void {
  port?.keepCopy();
  showMenuPage("closed");
}

export function toTitle(): void {
  port?.toTitle();
}

export function dismissSaveNotice(id: number): void {
  port?.dismissNotice(id);
}

export function saveNoticeAction(id: number): void {
  port?.noticeAction(id);
}
