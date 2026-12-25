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
/** Two houses side by side, a low and a high one: the town at a glance. */
export const TownGlyph = plateGlyph("M1 7.5h6V15H1ZM8.2 2H15v13H8.200ZM2.700 9.300V11h2.600V9.300ZM10 4.200V6h3.200V4.200ZM10 8v1.800h3.200V8ZM10.700 11.600V15h1.800v-3.400Z", "town");
/** Two jars, the smaller before the larger: what lies in the stores. */
export const StoresGlyph = plateGlyph("M6.200 1h6.600v1.700l-.9.9C13.900 4.600 15 6.300 15 8.400c0 2.700-1.500 4.900-3.300 6.600H9.600c.3-.7.4-1.400.4-2.100 0-2-.9-3.800-2.500-4.900l.6-.8V5.700H4.300c.6-.9 1.500-1.600 2.800-2.100l-.9-.9ZM2.400 7h4.400v1.100l-.6.7c1.500.7 2.400 2 2.400 3.700 0 1-.3 1.800-.8 2.500H1.800C1.300 14.300 1 13.500 1 12.500c0-1.700.9-3 2-3.700l-.6-.7Z", "stores");
/** Onward: a press leads to another page. */
export const ChevronGlyph = plateGlyph("M5.400 2.400 11 8l-5.600 5.600L4 12.200 8.200 8 4 3.800Z", "chevron");
/** Back to where one came from. */
export const BackChevronGlyph = plateGlyph("M10.600 2.400 5 8l5.600 5.600 1.400-1.400L7.800 8 12 3.800Z", "chevron-back");
/** More than goes out, less, and as much. */
export const UpGlyph = plateGlyph("M8 3 14.500 11.500h-13Z", "up");
export const DownGlyph = plateGlyph("M8 13 1.500 4.500h13Z", "down");
export const EvenGlyph = plateGlyph("M2 4.800h12v2.200H2ZM2 9h12v2.200H2Z", "even");
