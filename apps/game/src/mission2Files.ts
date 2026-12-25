// The map of mission 2. A file of its own that is imported only when the mission is opened
// (`mission.ts`), so that a player who has not come so far downloads none of it. The build
// keeps it out of the first download by its name (vite.config.ts).

import layersUrl from "../../../packages/content/data/missions/m02_clay_and_reed/layers.bin?url";
import mapText from "../../../packages/content/data/missions/m02_clay_and_reed/map.json?raw";

export { layersUrl, mapText };
