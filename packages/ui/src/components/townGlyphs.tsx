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

/* The Keepers' page and the shrines (D_keepers_page). */
/** A shrine with its lamp: a gable on two posts over a step. */
export const KeepersGlyph = plateGlyph("M7.200 1h1.600v2.100L14.400 6.400V8H1.600V6.400L7.200 3.100ZM2.900 9h2.200v4.300H2.900ZM10.900 9h2.200v4.300h-2.200ZM1.600 14h12.800v1.500H1.600ZM8 9c1 0 1.700.800 1.700 1.700 0 .700-.300 1.200-.900 1.500v1.100H7.200v-1.100c-.600-.300-.900-.800-.900-1.500C6.300 9.800 7 9 8 9Z", "keepers");
/** Three waves: Ummelu, the rising water. */
export const UmmeluGlyph = plateGlyph("M1 3.700C2.300 2.300 3.500 1.700 4.800 1.700c2.600 0 3.500 2.200 5.900 2.200 1.500 0 2.800-.700 4.300-2.100v2.300c-1.400 1.300-2.800 2-4.300 2C8 6.100 7.100 3.900 4.800 3.900 3.500 3.900 2.300 4.600 1 6ZM1 8.300c1.300-1.400 2.500-2 3.800-2 2.600 0 3.500 2.200 5.900 2.200 1.500 0 2.800-.700 4.300-2.100v2.300c-1.400 1.300-2.800 2-4.300 2-2.700 0-3.600-2.200-5.900-2.200-1.300 0-2.500.700-3.800 2.100ZM1 12.900c1.300-1.400 2.500-2 3.800-2 2.600 0 3.500 2.200 5.900 2.200 1.500 0 2.800-.700 4.300-2.100v2.300c-1.400 1.300-2.800 2-4.300 2-2.700 0-3.600-2.200-5.900-2.200-1.300 0-2.500.700-3.800 2.100Z", "ummelu");
/** Ears of grain in a basket: Kesti, the full baskets. */
export const KestiGlyph = plateGlyph("M1.600 9.600h12.800L12.700 15H3.300ZM7.200 8.700V6h1.600v2.700ZM8 .800C9.300 2 9.800 3 9.800 3.900 9.800 4.900 9.100 5.500 8 5.900 6.900 5.500 6.200 4.900 6.200 3.900 6.200 3 6.700 2 8 .800ZM4.400 8.700 3.900 7.300l1.500-.5.600 1.900ZM1.900 2.500c1.700.5 2.600 1.200 3 2 .4.900 0 1.700-.8 2.500C3 6.900 2.200 6.500 1.800 5.600 1.500 4.800 1.500 3.900 1.900 2.500ZM11.600 8.700l.5-1.400-1.500-.5-.6 1.900ZM14.100 2.500c-1.700.5-2.600 1.200-3 2-.4.900 0 1.700.8 2.500 1.100-.1 1.900-.5 2.300-1.400.3-.8.3-1.700-.1-3.100Z", "kesti");
/** An open hand over a round jar: Dovar, who fills the jars. */
export const DovarGlyph = plateGlyph("M1.500 2.200 5.800 2.200V1h1.100v1.200H8V.700h1.100v1.500h1.100V1h1.100v1.200h.900V1.700h1.100V4.200c0 1-.800 1.800-1.800 1.800H6.200L4.600 4.100H1.500ZM5.200 7.300h5.600v1.500H10.300c1.700.700 2.800 2 2.800 3.500 0 1.200-.700 2.200-1.800 2.900H4.700C3.600 14.500 2.900 13.500 2.900 12.300c0-1.500 1.100-2.800 2.800-3.500H5.200Z", "dovar");
/** A slab with a slanted top and notches down one side: Nehiru, who remembers. */
export const NehiruGlyph = plateGlyph("M5 4.200 12 .800V13.200H5V12H6.800V10.900H5V9.300H6.800V8.200H5V6.600H6.800V5.500H5ZM2.500 14h11v1.500h-11Z", "nehiru");
/** A drum with its two sticks: a feast (D_keepers_feast). */
export const FeastGlyph = plateGlyph("M2.300.900 7 4.300 6.100 5.500 1.400 2.100ZM13.700.900 14.600 2.100 9.900 5.500 9 4.300ZM1.500 6.300h13v2.200h-13ZM2.200 9.500h11.600L12.600 15H3.400ZM5 10.700l1.500 3.100h.900L5.900 10.700ZM10.100 10.700 8.600 13.800h.900L11 10.700Z", "feast");
/** A house with an open door: the shrine-keeper comes by. */
export const VisitedGlyph = plateGlyph("M8 1 15.200 7.400H13.300V15H10V9.600H6V15H2.700V7.400H.800Z", "visited");

/* The pages of trade and of requests (D_trade_pages). */
/** Two sacks tied over a pole: what goes from town to town. */
export const TradeGlyph = plateGlyph("M1 3h14v1.700h-2.600C13.700 5.900 14.700 7.700 14.700 9.700 14.700 11.900 13.500 13 11.600 13S8.500 11.900 8.500 9.700c0-2 1-3.800 2.300-5H5.200c1.300 1.200 2.300 3 2.300 5C7.500 11.900 6.300 13 4.400 13S1.300 11.900 1.300 9.700c0-2 1-3.800 2.300-5H1Z", "trade");
/** A tied cord under a speech of two lines: a word that was given. */
export const WordGlyph = plateGlyph("M1.500 1.500h13v7.300H9.200L6 11.600V8.800H1.500ZM3.500 3.500v1.200h9V3.500ZM3.500 5.900v1.200h6V5.900ZM1.500 13h4.200a2.400 2.400 0 0 1 4.600 0h4.200v1.400h-4.200a2.400 2.400 0 0 1-4.600 0H1.500Z", "word");
/** A laden donkey: they come by road. */
export const CaravanGlyph = plateGlyph("M12.500 1.500l.900 2 1.900 1.300-.600 1.500-1.900-.200L12 9v5.500h-1.600v-4H5v4H3.400V10L1.800 8.600 1.400 11H.300l.700-4L3.500 6V3.200h6V6h1l1.400-2.300ZM5 4.700v1.500h3V4.700Z", "caravan");
/** A boat with its load on a wave: they come by the river. */
export const BoatGlyph = plateGlyph("M5 3h2.700v3H5ZM8.300 4.200H11V6H8.300ZM1 6.500h1.800l1 .800h8.400l1-.800H15l-1.700 4H2.700ZM1 12c1.200-.900 2.300-.900 3.500 0s2.300.900 3.500 0 2.300-.900 3.500 0 2.300.900 3.500 0v1.600c-1.200.900-2.300.900-3.500 0s-2.300-.900-3.500 0-2.300.900-3.500 0-2.300-.900-3.500 0Z", "boat");
/** One step less, one step more. */
export const LessGlyph = plateGlyph("M2.500 6.900h11v2.200h-11Z", "less");
export const MoreGlyph = plateGlyph("M6.900 2.500h2.200v4.400h4.400v2.200H9.100v4.400H6.900V9.100H2.500V6.900h4.400Z", "more");
/** The Valley Map: a river between two towns. */
export const ValleyGlyph = plateGlyph("M9.600 1h2.600c-.200 2.400-1.500 3.600-3.100 4.900C7.600 7.100 6.600 8 6.600 9.500c0 1.700 1.400 2.600 1.400 5.500H5.400c0-2.200-1.300-3.100-1.300-5.500 0-2.500 1.700-3.900 3.300-5.200C8.600 3.300 9.500 2.500 9.600 1ZM1 4.500l2-1.700 2 1.700V7H1ZM10.500 10.300l2.200-1.800 2.300 1.800v2.900h-4.500Z", "valley");
/** A knot tied in a cord: a town that is finished. */
export const KnotGlyph = plateGlyph("M1 7h3.200A4 4 0 0 1 8 4a4 4 0 0 1 3.800 3H15v2h-3.200A4 4 0 0 1 8 12a4 4 0 0 1-3.800-3H1ZM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z", "knot");
