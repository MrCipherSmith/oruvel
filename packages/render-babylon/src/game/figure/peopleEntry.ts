// The people without the engine (`@rc/render-babylon/people`): a posed, dressed person as plain
// coloured geometry, for a tool that draws people in Node. `tools/portraits` takes the portraits
// of the Almanac and the walking people of the title from here, so that both are the people of the map and
// not a second drawing.
//
// Nothing this file reaches when it runs may be the 3D engine: only types come from modules that
// use it. A test of that tool (`portraits.test.ts`) follows the imports and fails when that changes.

export { PEOPLE_PROPS } from "./carry.js";
export { mergeGeometry } from "./carry.js";
export { FIGURE_STILL_KINDS, figureCompany, figureStill, figureWalk, type FigureStill, type FigureWalk } from "./stills.js";
export { donkeyStill, type DonkeyStill } from "./donkeyStills.js";
export { parseKitGlb, type KitModel } from "../../spike/kitGlb.js";
export type { GameKit } from "../kit.js";
export type { SourceGeometry } from "../instanceSet.js";
