// Mounting the front screens (title, saves, settings) into the same root the in-game interface
// uses. The shell shows one or the other: the front before a city is open, `mountUi` after.

import { effect, signal } from "@preact/signals";
import { h, render } from "preact";

import styles from "./components/App.module.css";
import { Front } from "./components/Front";
import type { TitlePicture } from "./components/title/titlePicture";
import type { FrontBridge, FrontScreenName, FrontState } from "./front";
import { watchKeyboard } from "./keyboard";
import * as store from "./store";
import { language, setLanguage, type Language } from "./text/runtime";
import { watchWindowClass } from "./windowClass";
import "./theme.css";

export interface FrontOptions {
  readonly language?: Language;
  readonly scale?: store.UiScale;
  /** The screen shown first (default: the title). */
  readonly screen?: FrontScreenName;
  /** Time zone of the real dates of saves; the player's own when left out. */
  readonly timeZone?: string;
  /** The picture under the screens (`mountTitlePicture`). It outlives them: the caller closes it. */
  readonly picture?: TitlePicture;
}

export interface FrontHandle {
  setLanguage(language: Language): void;
  setScale(scale: store.UiScale): void;
  show(screen: FrontScreenName): void;
  unmount(): void;
}

const EMPTY_STATE: FrontState = { continueSave: null, cities: [], storageNotice: false };

export function mountFront(root: HTMLElement, bridge: FrontBridge, options: FrontOptions = {}): FrontHandle {
  const page = root.ownerDocument.documentElement;
  if (options.language !== undefined) setLanguage(options.language);
  if (options.scale !== undefined) store.uiScale.value = options.scale;

  const state = signal<FrontState>(EMPTY_STATE);
  const screen = signal<FrontScreenName>(options.screen ?? "title");
  const rootClass = styles.root;
  if (rootClass !== undefined) root.classList.add(rootClass);
  const stopStates = bridge.subscribe((next) => {
    state.value = next;
  });
  const stopLanguage = effect(() => {
    root.lang = language.value;
  });
  const stopScale = effect(() => {
    page.style.fontSize = `${store.uiScale.value}%`;
  });
  const stopScene = effect(() => {
    options.picture?.show(screen.value === "title" ? "title" : "sheet");
  });
  const stopWindowClass = watchWindowClass();
  const stopKeyboard = watchKeyboard(root);
  render(h(Front, { bridge, state, screen, ...(options.timeZone === undefined ? {} : { timeZone: options.timeZone }) }), root);

  return {
    setLanguage,
    setScale(scale) {
      store.uiScale.value = scale;
    },
    show(next) {
      screen.value = next;
    },
    unmount() {
      stopKeyboard();
      render(null, root);
      stopStates();
      stopLanguage();
      stopScale();
      stopScene();
      stopWindowClass();
      page.style.fontSize = "";
      if (rootClass !== undefined) root.classList.remove(rootClass);
    },
  };
}
