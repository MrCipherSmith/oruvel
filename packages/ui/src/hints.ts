// The hints on how the game is handled (D_hints_and_topics; FR-TUTR-03): small cards that point at
// the thing they speak of, one at a time, each once for a player, and only while it helps. A hint
// never takes the pointer from the map or a panel, and nothing waits for it.
//
// `hintChooser` holds the rules and knows neither a page nor a clock. `watchHints` asks it a few
// times a second with what the interface knows now: whose moment it is, and what the player has
// done already. A thing done without its hint needs no hint: it counts as had.

import { computed, signal } from "@preact/signals";
import { HINT_CARDS, loadHints, type HintCardId, type HintId, type HintsDef } from "@rc/content";

import { bookOpen } from "./refbook";
import { valleyMapOpen } from "./valleyMap";
import { menuPage } from "./gameMenu";
import { guide, letter, logOpen, question, townLetter } from "./guidance";
import { cardStands, newsNow } from "./newsNow";
import { layerListOpen, overview } from "./overview";
import { hintSeen, settings, type HintsSetting } from "./settings";
import * as store from "./store";
import type { Rect } from "./tips";
import { councilShown, town } from "./town";
import { windowClass } from "./windowClass";

export interface HintChooser {
  /** What to show now, or null. `due`: whose moment it is; `done`: what the player has just shown to know. */
  look(nowMs: number, due: ReadonlySet<HintCardId>, done: ReadonlySet<HintId>, setting: HintsSetting): HintCardId | null;
  /** The player put the card away. */
  dismiss(nowMs: number): void;
}

const HOUR_MS = 3_600_000;

export function hintChooser(def: HintsDef, had: (id: HintId) => void): HintChooser {
  let shown: { readonly id: HintCardId; readonly sinceMs: number } | null = null;
  let nextMs = 0;
  /** Since when a moment holds. */
  const since = new Map<HintCardId, number>();
  let cameMs: number[] = [];
  /** Had since the page was opened: the setting that says so may take a moment to come back. */
  const known = new Set<HintId>();
  const note = (id: HintId, setting: HintsSetting | null): void => {
    if (known.has(id)) return;
    known.add(id);
    if (setting?.seen.includes(id) !== true) had(id);
  };
  const end = (nowMs: number): void => {
    shown = null;
    nextMs = nowMs + def.gapSeconds * 1000;
  };
  let before: HintsSetting | null = null;
  return {
    look(nowMs, due, done, setting) {
      // "Show the hints again": what was had in this visit is forgotten too.
      if (before !== null && before.seen.length > 0 && setting.seen.length === 0) known.clear();
      before = setting;
      for (const id of done) note(id, setting);
      for (const id of HINT_CARDS) {
        if (!due.has(id)) since.delete(id);
        else if (!since.has(id)) since.set(id, nowMs);
      }
      if (shown !== null) {
        const openMs = nowMs - shown.sinceMs;
        if (setting.on && due.has(shown.id) && !known.has(shown.id) && openMs < def.showSeconds * 1000) return shown.id;
        if (openMs >= def.seenSeconds * 1000) note(shown.id, setting);
        end(nowMs);
        return null;
      }
      if (!setting.on || nowMs < nextMs) return null;
      cameMs = cameMs.filter((ms) => nowMs - ms < HOUR_MS);
      if (cameMs.length >= def.mostPerHour) return null;
      const id = def.order.find((one) => !known.has(one) && !setting.seen.includes(one) && nowMs - (since.get(one) ?? nowMs) >= def.settleMs);
      if (id === undefined) return null;
      shown = { id, sinceMs: nowMs };
      cameMs.push(nowMs);
      return id;
    },
    dismiss(nowMs) {
      if (shown === null) return;
      note(shown.id, before);
      end(nowMs);
    },
  };
}

/** How the view is moved stands in the guide's line until it was moved, for a player who has not had it and wants hints. */
export const moveHintDue = computed(() => {
  const known = settings.value?.hints;
  return known === undefined || (known.on && !known.seen.includes("move"));
});

/** What a hint points at: the first of these that is on the screen. */
const TARGETS: Readonly<Record<HintCardId, string>> = {
  turn: '[data-testid="draft-turn"], [data-testid="hand-turn"]',
  layers: '[data-testid="layer-offer"], [data-testid="hand-layer"]',
  layerList: '[data-testid="layer-all"]',
  sheet: '[data-testid="town-strip"]',
  press: '[data-testid="status-cluster"]',
};

/** A finger has held a sign and read its words (components/Tips.tsx). */
export const heldSign = signal(false);

/** Something is read or answered: a hint would be one thing more. */
const reading = (): boolean =>
  store.confirm.value !== null || store.victory.value !== null || menuPage.value !== "closed" || bookOpen() || valleyMapOpen() || store.statusNote.value !== null || logOpen.value ||
  letter.value?.open === true || question.value?.open === true || (townLetter.value ?? null) !== null || councilShown.value !== null || layerListOpen.value ||
  cardStands.value || (windowClass.value === "tall" && newsNow.value.kind !== "none");

export function hintMoments(): { readonly due: ReadonlySet<HintCardId>; readonly done: ReadonlySet<HintId> } {
  const due = new Set<HintCardId>();
  const done = new Set<HintId>();
  const { offer = null, layer = null, open = false } = overview.value ?? {};
  const free = store.tool.value === null && store.openCategory.value === null && store.selection.value === null;
  if (guide.value !== null && guide.value.hintKey === undefined) done.add("move");
  if (layer !== null && layer.id === offer?.id) done.add("layers");
  if (layerListOpen.value) done.add("layerList");
  if (councilShown.value !== null) done.add("sheet");
  if (heldSign.value) done.add("press");
  if (reading()) return { due, done };
  if (store.tool.value?.turn !== undefined) due.add("turn");
  if (offer !== null) due.add("layers");
  if (layer !== null && open) due.add("layerList");
  if (town.value !== null && free) due.add("sheet");
  // The first words of a new town are the guide's: signs are asked about once something stands.
  if (store.pointerKind.value === "touch" && free && done.has("move")) due.add("press");
  return { due, done };
}

export interface HintShown {
  readonly id: HintCardId;
  /** Where the thing is, in pixels of the window. */
  readonly at: Rect;
}

export const hint = signal<HintShown | null>(null);
let chooser: HintChooser | null = null;
let clock: () => number = () => 0;

export function dismissHint(): void {
  chooser?.dismiss(clock());
  hint.value = null;
}

const LOOK_MS = 250;

/** Starts the hints over the interface in `root`. Returns "stop". */
export function watchHints(root: HTMLElement, now: () => number): () => void {
  clock = now;
  chooser = hintChooser(loadHints(), hintSeen);
  const find = (id: HintCardId): Rect | null => {
    for (const element of root.querySelectorAll(TARGETS[id])) {
      const { left, top, right, bottom } = element.getBoundingClientRect();
      if (right - left <= 1 || bottom - top <= 1) continue;
      // The bar of a marked place says over its buttons why nothing can stand there: the card goes over the whole bar.
      const bar = element.closest('[data-testid="draft-bar"]')?.getBoundingClientRect();
      return bar === undefined ? { left, top, right, bottom } : { left, top: bar.top, right, bottom: bar.bottom };
    }
    return null;
  };
  const look = (): void => {
    const setting = settings.value?.hints;
    if (setting === undefined || chooser === null) return;
    const { due, done } = hintMoments();
    // A thing that is not on the screen has no moment.
    const id = chooser.look(now(), new Set([...due].filter((one) => find(one) !== null)), done, setting);
    const at = id === null ? null : find(id);
    if (id === null || at === null) {
      if (hint.value !== null) hint.value = null;
      return;
    }
    const last = hint.value;
    if (last?.id === id && last.at.left === at.left && last.at.top === at.top && last.at.right === at.right && last.at.bottom === at.bottom) return;
    hint.value = { id, at };
  };
  const timer = window.setInterval(look, LOOK_MS);
  return () => {
    window.clearInterval(timer);
    chooser = null;
    hint.value = null;
  };
}
