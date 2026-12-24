// @rc/portraits: the portraits of people the Almanac shows, drawn in Node from the people of the map.

export { buildPortraits, lintPortraits, loadPeopleKit, portraitScene, renderPortrait } from "./portraits.js";
export type { BuiltPortrait, PortraitIndex } from "./portraits.js";
export { drawPortrait } from "./raster.js";
export type { PortraitLight, PortraitMesh, PortraitView } from "./raster.js";
