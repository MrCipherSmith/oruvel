// @rc/portraits: the portraits of people the Almanac shows, drawn in Node from the people of the map,
// and the same people walking, for the picture of the title.

export { buildPortraits, lintPortraits, loadPeopleKit, portraitScene, renderPortrait } from "./portraits.js";
export type { BuiltPortrait, PortraitIndex } from "./portraits.js";
export { buildTitlePeople, lintTitlePeople, LEAVING_PEOPLE_FILE, LEAVING_WALKERS, TITLE_PEOPLE_FILE, TITLE_WALKERS } from "./titlePeople.js";
export { drawPortrait } from "./raster.js";
export type { PortraitLight, PortraitMesh, PortraitView } from "./raster.js";
