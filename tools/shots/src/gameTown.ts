// The small town the game-view screenshots show (`pnpm shot --game`): plain commands for the
// simulation's public command API, laid out by hand on the mission 1 map of seed 10. It is
// test scaffolding, not content: a ring of dirt road on the dry plateau with one road down the
// bank and out over the floodplain (a plot must have a road within reach), lots and service buildings whose fronts face the default camera,
// and four flood plots, two of them on a band that a Fair flood covers. Every lot stands within
// reach of a well, and wells stand where there is groundwater (the west edge of the plateau):
// mood counts houses without water, and a town of dry houses gets too few families to staff the
// watch posts, whose warden the ramp pictures wait for.
//
// Coordinates are tiles (x east, y south); a building is named by its north-west corner.

export const GAME_SHOT_SEED = 10;

export interface TownCommand {
  readonly kind: "placeRoad" | "placeBuilding";
  readonly road?: string;
  readonly path?: readonly number[];
  readonly building?: string;
  readonly x?: number;
  readonly y?: number;
}

/** A straight run of tiles from (x0, y0) to (x1, y1), both included, as x,y pairs. */
export function straightPath(x0: number, y0: number, x1: number, y1: number): number[] {
  const path: number[] = [];
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  const dx = Math.sign(x1 - x0);
  const dy = Math.sign(y1 - y0);
  for (let i = 0; i <= steps; i++) {
    path.push(x0 + dx * i, y0 + dy * i);
  }
  return path;
}

const road = (x0: number, y0: number, x1: number, y1: number): TownCommand => ({ kind: "placeRoad", road: "road_dirt", path: straightPath(x0, y0, x1, y1) });
const building = (id: string, x: number, y: number): TownCommand => ({ kind: "placeBuilding", building: id, x, y });

export const GAME_SHOT_TOWN: readonly TownCommand[] = [
  // North-south street with two loose ends, the cross street down to the fields, and a ring:
  // together they use all six path pieces (end, straight, corner, tee, cross; no lone patch).
  road(57, 30, 57, 43),
  road(36, 36, 63, 36),
  road(57, 41, 63, 41),
  road(63, 36, 63, 41),
  // Lots north of the cross street: fronts to the south.
  building("house_lot", 55, 34),
  building("house_lot", 59, 34),
  // West of the north-south street, at the edge of the plateau.
  building("house_lot", 54, 31),
  building("house_lot", 54, 38),
  building("house_lot", 54, 40),
  building("granary", 58, 38),
  building("food_stall", 56, 37),
  building("watch_post", 58, 35),
  // Wells near the bank, where groundwater is in reach.
  building("well", 53, 37),
  building("well", 54, 33),
  // Fields: two plots on the highest floodplain band, two on the band below it.
  building("flood_plot", 42, 37),
  building("flood_plot", 44, 37),
  building("flood_plot", 36, 37),
  building("flood_plot", 38, 37),
];

/** A lone patch of road, placed apart: the sixth path piece. */
export const GAME_SHOT_LONE_ROAD: TownCommand = { kind: "placeRoad", road: "road_dirt", path: [51, 40] };

export const GAME_SHOT_CAMERA = { x: 39, y: 37, zoomStep: 1, headingDeg: 315 } as const;
/** A nearer view of the town for the ghost and the building fronts. */
export const GAME_SHOT_TOWN_CAMERA = { x: 57, y: 38, zoomStep: 3, headingDeg: 315 } as const;

/**
 * A road over the terraces of the bank, for the ramp pictures: heights 8 to 14 from west to
 * east, one level at a time. The branch to the south leaves from a T at the foot of a step (its
 * east arm climbs) and turns east at a corner that climbs as well. The watch post sends a
 * warden over it once the town has the ten workers that the plots and both posts need; the
 * well gives the lot beside it water.
 */
export const RAMP_SHOT_ROAD: readonly TownCommand[] = [
  road(42, 44, 56, 44),
  road(47, 45, 47, 47),
  road(48, 47, 53, 47),
  building("watch_post", 54, 43),
  building("house_lot", 54, 45),
  building("well", 53, 46),
];
/** The road's west-east part as tile indices of its ends, both included: walkers are waited for here. */
export const RAMP_SHOT_RUN = { x0: 45, x1: 54, y: 44 } as const;
export const RAMP_SHOT_CAMERA = { x: 49.5, y: 45, zoomStep: 2, headingDeg: 315 } as const;
/** The T at 47,44 and the corner at 47,47, both with a climbing arm. */
export const RAMP_SHOT_JUNCTION_CAMERA = { x: 48, y: 45.5, zoomStep: 5, headingDeg: 315 } as const;
