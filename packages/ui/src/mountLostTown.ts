// Mounting the last screen of a lost town into the interface's root (decision D_town_lost). It
// stands over the title's picture at the hour "leftEvening", which the caller puts under it.
// The screen is fetched on demand: nothing of it is part of the page's first download.

import { effect } from "@preact/signals";
import { h, render } from "preact";

import styles from "./components/App.module.css";
import type { LostTown } from "./lostTown";
import { language, setLanguage, type Language } from "./text/runtime";
import "./theme.css";
import { watchWindowClass } from "./windowClass";

export interface LostTownOptions {
  readonly town: LostTown;
  readonly language?: Language;
  /** "Start the mission again". */
  readonly onAgain: () => void;
  /** The quiet way to the title, where the older saves are. */
  readonly onTitle: () => void;
}

/** Shows the screen; the answer takes it away again. */
export async function mountLostTown(root: HTMLElement, options: LostTownOptions): Promise<() => void> {
  if (options.language !== undefined) setLanguage(options.language);
  const { LostEvening } = await import("./components/lost/LostEvening");
  const rootClass = styles.root;
  if (rootClass !== undefined) root.classList.add(rootClass);
  const stopLanguage = effect(() => {
    root.lang = language.value;
  });
  const stopWindow = watchWindowClass();
  render(h(LostEvening, { town: options.town, onAgain: options.onAgain, onTitle: options.onTitle }), root);
  root.hidden = false;
  return () => {
    render(null, root);
    stopLanguage();
    stopWindow();
    if (rootClass !== undefined) root.classList.remove(rootClass);
  };
}
