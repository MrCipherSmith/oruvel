// The signs of the town that pays its own way (mission 2), of the same family as glyphs.tsx:
// simple filled shapes on a 16-unit grid, in the colour of the text around them, no letters.

import { plateGlyph } from "./plateGlyph";

/** Two hands' work: a hoe and a mallet crossed. */
export const HandsGlyph = plateGlyph("M2.2 1 8 6.8 9.9 4.9 8.4 3.4 10.7 1.1 14.9 5.3 12.6 7.6 11.1 6.1 9.2 8 14.9 13.7 13.5 15.1 7.8 9.4 2.3 14.9.9 13.5 6.4 8 2.6 4.2 1 5.2 1 2.2Z", "hands");
/** The reed crown: a plaited band with three heads of reed. */
export const CrownGlyph = plateGlyph("M1.5 11h13v3.5h-13ZM3 10 2 4.5l2-2 1.6 7.5ZM7 10 6.7 3.5 8 1l1.3 2.5L9 10ZM13 10l1-5.5-2-2-1.6 7.5ZM3.5 12.2v1.1h1.8v-1.1ZM7.1 12.2v1.1h1.8v-1.1ZM10.7 12.2v1.1h1.8v-1.1Z", "crown");
/** A house under a hand's breadth of sky with a heart-shaped leaf in it: the health and the safety of the town. */
export const CareGlyph = plateGlyph("M8 1 15 6.6V15H1V6.6ZM8 12.6c2.9-1.6 4.2-3.1 4.2-4.7A2.1 2.1 0 0 0 8 7a2.1 2.1 0 0 0-4.2.9c0 1.6 1.3 3.1 4.2 4.7Z", "care");
/** A basket with a handle: household ware for Naveth. */
export const BasketGlyph = plateGlyph("M8 1.2c3 0 4.7 2 4.9 5H15v1.7h-.6L13 14.8H3L1.6 7.9H1V6.2h2.1c.2-3 1.9-5 4.9-5Zm0 1.7c-1.9 0-3 1.2-3.2 3.3h6.4C11 4.1 9.9 2.9 8 2.9ZM4 9.3l.4 1.6h7.2l.4-1.6ZM4.7 12.2l.2 1.1h6.2l.2-1.1Z", "basket");
/** Up one place. */
export const RaiseGlyph = plateGlyph("M8 2.2 14 9H10v5H6V9H2Z", "raise");
/** A cord with a tight knot in it: the knot holds. */
export const KnotTiedGlyph = plateGlyph("M7 1h2v3a4.2 4.2 0 0 1 0 8v3H7v-3a4.2 4.2 0 0 1 0-8Z", "knot-tied");
/** The same cord with an open loop: not tied yet, or coming loose. */
export const KnotLooseGlyph = plateGlyph("M7 1h2v3a4.2 4.2 0 0 1 0 8v3H7v-3a4.2 4.2 0 0 1 0-8Zm1 4.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Z", "knot-loose");
/** On and off: a stroke in an open ring. */
export const SwitchGlyph = plateGlyph("M7 1h2v6.5H7ZM4.6 3.2 5.7 4.9a4 4 0 1 0 4.6 0l1.1-1.7a6 6 0 1 1-6.8 0Z", "switch");
/** A house, for how soon it rises. */
export const RiseGlyph = plateGlyph("M8 1 15 7.3h-2V9H3V7.3H1ZM3 10.3h10v1.5H3ZM3 13h10v1.7H3Z", "rise");
/** A face: the mood. */
export const MoodGlyph = plateGlyph("M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1ZM5.5 5a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2ZM10.5 5a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2ZM4 9.2a4.1 4.1 0 0 0 8 0Z", "mood");
/** From what goes in to what comes out. */
export const BecomesGlyph = plateGlyph("M2 6.6h7V3l5.5 5L9 13V9.4H2Z", "becomes");
