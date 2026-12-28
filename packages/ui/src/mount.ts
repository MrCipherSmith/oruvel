// Mounting the interface over the map (M1-33).

import { effect } from "@preact/signals";
import { h, render } from "preact";

import { chooseCardAt, closeTopLayer, connectBridge, connectTapHint, dismissRefusal, foldTray, refreshInspector, toggleCategoryAt, toggleCouncilSheet } from "./actions";
import type { BuildCategoryId, UiBridge, UiSample } from "./bridge";
import { App } from "./components/App";
import styles from "./components/App.module.css";
import { askQuickLoad, connectGameMenu, menuPage, quickSaveKey, showMenuPage } from "./gameMenu";
import { connectNewVersion } from "./newVersion";
import { connectControls } from "./controls";
import { connectGuidance, logOpen, setLogOpen } from "./guidance"; // guidance
import { watchCardHold } from "./newsNow"; // guidance
import { watchHints } from "./hints";
import { watchKeyboard } from "./keyboard";
import { connectOverview } from "./overview";
import { bookOpen, connectRefBook, toggleBook } from "./refbook";
import { guests } from "./guests";
import { shopOpen } from "./shop";
import * as store from "./store";
import { connectMusic } from "./music";
import { connectValleyMap, toggleValleyMap, valleyMapOpen } from "./valleyMap";
import { connectVoice } from "./voice"; // voice
import { language, setLanguage, type Language } from "./text/runtime";
import { watchWindowClass } from "./windowClass";
import "./theme.css";

export interface UiOptions {
  readonly language?: Language;
  readonly scale?: store.UiScale;
  /** The clock of the hints on how the game is handled; without it none comes. */
  readonly hintClock?: () => number;
}

export interface UiHandle {
  /** Switches the catalogue; every visible text follows at once, with no restart. */
  setLanguage(language: Language): void;
  /** Sets the interface scale: the root font size, which every `rem` size follows. */
  setScale(scale: store.UiScale): void;
  // For the game's input router, which owns the keyboard (UI-M2): the interface never
  // listens for hotkeys itself.
  /** The category hotkeys: opens or closes the tray of the dock button at `index` (from 0). */
  toggleCategoryAt(index: number): void;
  /** The card hotkeys: picks the card at `slot` (from 0) of the open tray. False when there is none. */
  chooseCardAt(slot: number): boolean;
  /** Escape and the right click: closes the topmost open layer. False when nothing was open. */
  closeTopLayer(): boolean;
  /** Closes the tray and keeps the tool in hand: for the first press on the map. */
  foldTray(): void;
  /** The category whose tray is open, or null: decides whether the card hotkeys are live. */
  openCategory(): BuildCategoryId | null;
  /** True while a confirmation, the victory card, the caravan's shop, the guests' window or the menu is open: the router then gives it every key and pointer event. */
  modalOpen(): boolean;
  /** True when the last press closed an open note: a finger's tap on the map has then done its work, and opens nothing. */
  pressClosedNote(): boolean;
  /** The Almanac's key: opens the book (at the entry about a refusal just seen, else at its contents) or closes it. */
  toggleBook(): void;
  /** The key of the town's sheet: opens it at its first page, or closes it. Nothing in a town without one. */
  toggleCouncil(): void;
  /** The key of the Valley Map: opens or closes it. Nothing in a mission without one. */
  toggleValleyMap(): void;
  /** The key of the Herald's log: opens or closes it. */
  toggleLog(): void;
  /** Opens the game's menu, when the shell connected one: for a key of the shell's choice. */
  openMenu(): void;
  /** The quick-load key: asks whether to load the quick save. */
  askQuickLoad(): void;
  /** The quick-save key: saves from under the menu too, which then closes. */
  quickSave(): void;
  /** Two fingers turned the view by a quarter: the camera buttons give a small sign of it. */
  viewTwisted(direction: 1 | -1): void;
  unmount(): void;
}

/**
 * Draws the interface into `root` (the game's `#ui-root`, above the canvas) and connects it
 * to the game through `bridge`. The root itself ignores the pointer; panels take it.
 */
export function mountUi(root: HTMLElement, bridge: UiBridge, options: UiOptions = {}): UiHandle {
  const page = root.ownerDocument.documentElement;
  connectBridge(bridge);
  store.calendar.value = bridge.calendar;
  if (options.language !== undefined) setLanguage(options.language);
  if (options.scale !== undefined) store.uiScale.value = options.scale;

  const rootClass = styles.root;
  if (rootClass !== undefined) root.classList.add(rootClass);
  const stopSamples = bridge.subscribe((sample: UiSample) => {
    store.applySample(sample);
    refreshInspector();
  });
  const stopLanguage = effect(() => {
    root.lang = language.value;
  });
  const stopScale = effect(() => {
    page.style.fontSize = `${store.uiScale.value}%`;
  });
  const stopWindowClass = watchWindowClass();
  // What pressed last, for the whole page (the map's canvas is not inside `root`). A touch
  // also takes away the refusal that is shown: it has been read, or it is in the way.
  const view = root.ownerDocument;
  const kindOf = (event: Event): "mouse" | "touch" | "pen" => {
    const kind = (event as PointerEvent).pointerType;
    return kind === "touch" || kind === "pen" ? kind : "mouse";
  };
  // Before the first press: a device whose main pointer is a finger begins with a finger's words.
  if (view.defaultView?.matchMedia?.("(pointer: coarse)").matches === true) store.pointerKind.value = "touch";
  // The style sheets make what is pressed as large as a finger needs (D_tablet_by_finger).
  const stopFinger = effect(() => {
    page.dataset["rcFinger"] = store.pointerKind.value === "touch" ? "yes" : "no";
  });
  let closedNote = false;
  const onPress = (event: Event): void => {
    const kind = kindOf(event);
    store.pointerKind.value = kind;
    // Not a press on the refusal's own "how it works": the button would be gone before the click.
    const target = event.target;
    // A press outside an open note closes it, also one on the map. What opened the note closes it by itself.
    closedNote = store.statusNote.value !== null && !(target instanceof Element && target.closest('[data-note-box], [aria-expanded="true"]') !== null);
    if (closedNote) store.statusNote.value = null;
    if (kind === "touch" && !(target instanceof Element && target.closest("[data-refusal-link]") !== null)) dismissRefusal();
  };
  // A mouse that moves is a mouse again, without a press: its hint follows it at once.
  const onMove = (event: Event): void => {
    if (store.pointerKind.value !== "mouse" && kindOf(event) === "mouse") store.pointerKind.value = "mouse";
  };
  view.addEventListener("pointerdown", onPress, true);
  view.addEventListener("pointermove", onMove, true);
  const stopKeyboard = watchKeyboard(root);
  render(h(App, null), root);
  const stopCardHold = watchCardHold(view); // guidance
  const stopHints = options.hintClock === undefined ? (): void => undefined : watchHints(root, options.hintClock);

  return {
    setLanguage,
    setScale(scale) {
      store.uiScale.value = scale;
    },
    toggleCategoryAt,
    chooseCardAt,
    closeTopLayer,
    foldTray,
    openCategory: () => store.openCategory.value,
    modalOpen: () => store.confirm.value !== null || store.victory.value !== null || menuPage.value !== "closed" || bookOpen() || valleyMapOpen() || shopOpen.value || guests.value?.open === true,
    pressClosedNote: () => closedNote,
    toggleBook,
    toggleCouncil: toggleCouncilSheet,
    toggleValleyMap,
    toggleLog: () => setLogOpen(!logOpen.value),
    openMenu: () => showMenuPage("menu"),
    askQuickLoad,
    quickSave: quickSaveKey,
    viewTwisted(direction) {
      store.viewTwist.value = { direction, count: (store.viewTwist.value?.count ?? 0) + 1 };
    },
    unmount() {
      stopHints();
      stopCardHold();
      stopKeyboard();
      render(null, root);
      stopSamples();
      connectGuidance(null); // guidance
      connectVoice(null); // voice
      connectMusic(null);
      connectNewVersion(null);
      connectControls(null);
      connectOverview(null);
      connectGameMenu(null);
      connectRefBook(null);
      connectValleyMap(null);
      store.resetPanels();
      stopLanguage();
      stopScale();
      stopWindowClass();
      stopFinger();
      delete page.dataset["rcFinger"];
      view.removeEventListener("pointerdown", onPress, true);
      view.removeEventListener("pointermove", onMove, true);
      store.pointerKind.value = "mouse";
      page.style.fontSize = "";
      if (rootClass !== undefined) root.classList.remove(rootClass);
      connectBridge(null);
      connectTapHint(null);
    },
  };
}
