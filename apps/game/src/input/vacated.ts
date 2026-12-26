// The places that a notice has just left (D_round_3_first_player). A card folds, a chip moves
// up, the herald's strip goes: a click that was already on its way to its button would fall on
// the map behind it, and build there or open the panel of the ground. For a moment such a
// place takes no press for the map; the press is dropped, and the next one is the map's again.
// The same holds for a button whose first press shuts the window it stands in: the second press of
// a double click on "It's a deal" opened the house beneath the shop (D_breaker_mission_2).
//
// `createVacated` is the rule, on plain boxes and a clock from outside. `watchNotices` reads
// the boxes from the page: once in the frame after something came or went, never per frame.

/** A box on the page, in CSS pixels. */
export interface PlateBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Vacated {
  /** The notices as they stand now: what the list before held and this one does not was left just now. */
  update(boxes: readonly PlateBox[], nowMs: number): void;
  /** Whether a notice stood at this point until a moment ago. */
  justLeft(x: number, y: number, nowMs: number): boolean;
}

const holds = (box: PlateBox, x: number, y: number): boolean => x >= box.left && x < box.right && y >= box.top && y < box.bottom;
const same = (a: PlateBox, b: PlateBox): boolean =>
  Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 && Math.abs(a.right - b.right) < 1 && Math.abs(a.bottom - b.bottom) < 1;

export function createVacated(graceMs: number): Vacated {
  let standing: readonly PlateBox[] = [];
  let left: { readonly box: PlateBox; readonly atMs: number }[] = [];
  return {
    update(boxes, nowMs) {
      left = left.filter((old) => nowMs - old.atMs < graceMs);
      for (const box of standing) if (!boxes.some((now) => same(now, box))) left.push({ box, atMs: nowMs });
      standing = boxes;
    },
    justLeft: (x, y, nowMs) => !standing.some((box) => holds(box, x, y)) && left.some((old) => nowMs - old.atMs < graceMs && holds(old.box, x, y)),
  };
}

/** What comes and goes by itself and has something to press on it, and the buttons that shut a window over the map. */
const NOTICES = [
  "herald-card", "herald-chip", "herald-chips-more", "herald-fold-all", "news-line", "voice-dismiss", "undo-chip", "guide-open", "guide-dismiss",
  "shop-deal", "shop-later", "shop-close", "confirm-accept", "confirm-decline",
]
  .map((id) => `[data-testid="${id}"]`).join(",");

/** Follows the notices of the interface under `root`. The answer is for `InputBindingOptions.justLeft`. */
export function watchNotices(root: Element, graceMs: number, now: () => number): { justLeft(x: number, y: number): boolean; stop(): void } {
  const vacated = createVacated(graceMs);
  let asked = 0;
  const read = (): void => {
    asked = 0;
    vacated.update([...root.querySelectorAll(NOTICES)].map((element) => element.getBoundingClientRect()), now());
  };
  const observer = new MutationObserver(() => {
    if (asked === 0) asked = requestAnimationFrame(read);
  });
  observer.observe(root, { childList: true, subtree: true });
  read();
  return {
    justLeft(x, y) {
      // A press before the frame that looks: look now.
      if (asked !== 0) {
        cancelAnimationFrame(asked);
        read();
      }
      return vacated.justLeft(x, y, now());
    },
    stop() {
      observer.disconnect();
      if (asked !== 0) cancelAnimationFrame(asked);
    },
  };
}
