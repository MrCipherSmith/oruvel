// Mounting the interface over the map (M1-33).

import { effect } from "@preact/signals";
import { h, render } from "preact";

import { chooseCardAt, closeTopLayer, connectBridge, foldTray, refreshInspector, toggleCategoryAt } from "./actions";
import type { BuildCategoryId, UiBridge, UiSample } from "./bridge";
import { App } from "./components/App";
import styles from "./components/App.module.css";
import { askQuickLoad, connectGameMenu, menuPage, showMenuPage } from "./gameMenu";
import { connectGuidance } from "./guidance"; // guidance
import * as store from "./store";
import { connectVoice } from "./voice"; // voice
import { language, setLanguage, type Language } from "./text/runtime";
import "./theme.css";

export interface UiOptions {
  readonly language?: Language;
  readonly scale?: store.UiScale;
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
  /** True while a confirmation, the victory card or the menu is open: the router then gives it every key and pointer event. */
  modalOpen(): boolean;
  /** Opens the game's menu, when the shell connected one: for a key of the shell's choice. */
  openMenu(): void;
  /** The quick-load key: asks whether to load the quick save. */
  askQuickLoad(): void;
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
  render(h(App, null), root);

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
    modalOpen: () => store.confirm.value !== null || store.victory.value !== null || menuPage.value !== "closed",
    openMenu: () => showMenuPage("menu"),
    askQuickLoad,
    unmount() {
      render(null, root);
      stopSamples();
      connectGuidance(null); // guidance
      connectVoice(null); // voice
      connectGameMenu(null);
      store.resetPanels();
      stopLanguage();
      stopScale();
      page.style.fontSize = "";
      if (rootClass !== undefined) root.classList.remove(rootClass);
      connectBridge(null);
    },
  };
}
