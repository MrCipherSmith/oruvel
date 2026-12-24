// The title's picture as one thing that outlives the screens: it stands under the title, under
// the saves list and under the "waking" card until the town is there. The shell gives it an
// element of its own under the interface's root and closes it when the town is drawn.

import styles from "./TitlePicture.module.css";
import type { Drawing } from "./drawing";
import type { PictureAsked } from "./pictureSetting";
import type { ValleyHour } from "./valleyPlan";

/**
 * title: the words' shade lies over it. sheet: dimmed and still under a sheet. waking: a town
 * is being opened; the picture stands still and holds no graphics memory.
 */
export type PictureScene = "title" | "sheet" | "waking";

export interface TitlePicture {
  show(scene: PictureScene): void;
  close(): void;
}

export interface TitlePictureOptions {
  /** Where the game's own models lie, with a slash at the end. */
  readonly kitUrl: string;
  readonly scene?: PictureScene;
  readonly asked?: PictureAsked | null;
  /** The first hour of a day (the title), or the evening after a town was left. */
  readonly hour?: ValleyHour;
  /** The drawing begins after this: what the menu shows comes first. Its code is fetched at once. */
  readonly after?: Promise<unknown>;
}

const LESS_MOVEMENT = "(prefers-reduced-motion: reduce)";

export function mountTitlePicture(host: HTMLElement, { kitUrl, scene: first = "title", asked = null, hour = "morning", after }: TitlePictureOptions): TitlePicture {
  let scene = first;
  let closed = false;
  let drawing: Drawing | null = null;
  let start: (() => void) | null = null;
  const veil = document.createElement("div");
  if (styles.veil !== undefined) veil.className = styles.veil;
  if (styles.picture !== undefined) host.classList.add(styles.picture);
  host.setAttribute("aria-hidden", "true");
  host.dataset["testid"] = "title-picture";
  host.dataset["scene"] = scene;
  host.dataset["hour"] = hour;
  host.dataset["shown"] = "no";
  host.append(veil);
  host.hidden = false;

  const obey = (): void => {
    if (scene === "title") drawing?.wake();
    else if (scene === "sheet") drawing?.rest();
    else drawing?.settle();
  };
  const query = window.matchMedia(LESS_MOVEMENT);
  const again = (): void => {
    if (scene !== "waking") start?.();
  };
  query.addEventListener("change", again);
  Promise.all([import("./titleDrawing"), after]).then(([{ startDrawing }]) => {
    if (closed) return;
    start = () => {
      drawing?.stop();
      host.replaceChildren(veil);
      drawing = startDrawing(host, {
        asked, kitUrl, hour, moving: scene !== "waking", lessMovement: () => query.matches,
        onShown() {
          if (closed) return;
          host.dataset["shown"] = "yes";
          performance.mark("title-picture");
        },
      });
      obey();
    };
    start();
  }).catch((error: unknown) => console.warn(error)); // The menu needs none of it.

  return {
    show(next) {
      if (closed || next === scene) return;
      const settled = scene === "waking";
      scene = next;
      host.dataset["scene"] = next;
      // Back from a town that did not open: the settled picture has nothing left to draw with.
      if (settled) start?.();
      else obey();
    },
    close() {
      if (closed) return;
      closed = true;
      query.removeEventListener("change", again);
      drawing?.stop();
      host.replaceChildren();
      host.hidden = true;
      if (styles.picture !== undefined) host.classList.remove(styles.picture);
    },
  };
}
