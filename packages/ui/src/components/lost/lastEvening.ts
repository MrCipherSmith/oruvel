// The last evening of a lost town (decision D_town_lost; docs/planning/town-lost.md, section 4):
// twelve seconds over the town as it stands on the map. The light goes down, a lamp comes on
// in every house that still stands, the lamps go out one after the other until one is left,
// and then the bank of the title's picture is there, where the last family walks away. The
// town's own renderer draws nothing for it: a shade lies over the map and the lamps are small
// lights at the places the caller names, asked again in every frame because the view moves.
//
// A press, Enter, the space bar or Escape goes on at once. With "less movement" set the
// caller does not play it at all: the last screen with its still picture says the same.

import { t } from "../../text/runtime";
import styles from "./lastEvening.module.css";

/** Seconds from the beginning at which each part of the evening starts or ends. */
export const EVENING = {
  /** The shade has come down. */
  dark: 6,
  /** The first lamp comes on, the last of them is on. */
  lampsFrom: 1.2,
  lampsOn: 3.2,
  /** The first lamp goes out, the last but one is out. */
  outFrom: 4,
  outTo: 7.6,
  /** The picture of the bank comes in under the shade; the shade lifts from it. */
  bank: 8.2,
  liftFrom: 9.4,
  liftTo: 10.8,
  end: 12,
} as const;
/** Seconds a lamp takes to come on or to go out. */
const LAMP_FADE = 0.5;

export interface EveningLamp {
  /** Client (viewport) pixels. */
  readonly x: number;
  readonly y: number;
}

export interface LastEveningOptions {
  /** How many lamps there are; the last one is the herald's and stays lit. */
  readonly lamps: number;
  /** Where a lamp is now, or null when it is off the map. */
  lampAt(index: number): EveningLamp | null;
  /** Called in every frame with the seconds gone, before the lamps are placed: the caller moves its view. */
  onFrame?(seconds: number): void;
  /** The bank is to appear under the shade now. Also called when the evening is cut short. */
  onBank(): void;
}

export interface LastEvening {
  /** Resolves when the evening is over or was cut short; its shade is gone then. */
  readonly over: Promise<void>;
  goOn(): void;
}

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** How much of the shade lies over the picture, 0 to 1. */
export function shadeAt(seconds: number): number {
  const down = clamp(seconds / EVENING.dark);
  const lifted = clamp((seconds - EVENING.liftFrom) / (EVENING.liftTo - EVENING.liftFrom));
  return down * down * (3 - 2 * down) * (1 - lifted);
}

/** How bright a lamp is, 0 to 1. They come on and go out in the order of their index; the last one goes with the town itself. */
export function lampAtTime(index: number, count: number, seconds: number): number {
  const place = count <= 1 ? 0 : index / (count - 1);
  const on = clamp((seconds - EVENING.lampsFrom - place * (EVENING.lampsOn - EVENING.lampsFrom)) / LAMP_FADE);
  const last = index === count - 1;
  const goes = last ? EVENING.bank : EVENING.outFrom + (count <= 2 ? 0 : index / (count - 2)) * (EVENING.outTo - EVENING.outFrom);
  return on * (1 - clamp((seconds - goes) / LAMP_FADE));
}

export function playLastEvening(root: HTMLElement, { lamps, lampAt, onFrame, onBank }: LastEveningOptions): LastEvening {
  const page = root.ownerDocument;
  const view = page.defaultView ?? window;
  const make = (tag: "div" | "span" | "button", name: string | undefined): HTMLElement => {
    const made = page.createElement(tag);
    if (name !== undefined) made.className = name;
    return made;
  };
  const layer = make("div", styles.evening);
  layer.dataset["testid"] = "last-evening";
  layer.setAttribute("role", "img");
  layer.setAttribute("aria-label", t("ui.lost.evening"));
  const shade = make("div", styles.shade);
  const lights = Array.from({ length: lamps }, () => make("span", styles.lamp));
  const skip = make("button", styles.skip);
  skip.setAttribute("type", "button");
  skip.dataset["testid"] = "evening-skip";
  skip.textContent = t("ui.lost.evening.skip");
  layer.append(shade, ...lights);
  root.append(layer, skip);
  root.hidden = false;
  skip.focus({ preventScroll: true });

  let finish = (): void => undefined;
  const over = new Promise<void>((done) => {
    finish = done;
  });
  let ended = false;
  let bankThere = false;
  let startedMs = -1;
  let frame = 0;
  const bank = (): void => {
    if (bankThere) return;
    bankThere = true;
    onBank();
  };
  const goOn = (): void => {
    if (ended) return;
    ended = true;
    view.cancelAnimationFrame(frame);
    view.removeEventListener("keydown", onKey, true);
    layer.remove();
    skip.remove();
    bank();
    finish();
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" && event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    goOn();
  };
  const draw = (nowMs: number): void => {
    if (startedMs < 0) startedMs = nowMs;
    const seconds = (nowMs - startedMs) / 1000;
    if (seconds >= EVENING.end) return goOn();
    onFrame?.(seconds);
    shade.style.opacity = shadeAt(seconds).toFixed(3);
    lights.forEach((light, index) => {
      const bright = lampAtTime(index, lamps, seconds);
      const at = bright === 0 ? null : lampAt(index);
      light.style.opacity = at === null ? "0" : bright.toFixed(3);
      if (at !== null) light.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    });
    if (seconds >= EVENING.bank) bank();
    frame = view.requestAnimationFrame(draw);
  };
  layer.addEventListener("click", goOn);
  skip.addEventListener("click", goOn);
  view.addEventListener("keydown", onKey, true);
  frame = view.requestAnimationFrame(draw);
  return { over, goOn };
}
