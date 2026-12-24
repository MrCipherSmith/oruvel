// Where things go: pure geometry over plain arrays, with no simulation in sight. A town is
// a main street that runs east from the edge of the floodplain, further streets parallel
// to it, and one field road that runs west from it into the plain. The land beside the plain
// climbs in narrow bands that take no house (a footprint lies on one level), so the homes
// begin some columns east of the edge, where the ground is level.

export interface Ground {
  readonly width: number;
  readonly height: number;
  /** 1 where a house may stand, row-major. */
  readonly dry: ArrayLike<number>;
  /** 1 on floodplain. */
  readonly plain: ArrayLike<number>;
  /** 1 where a house lot with its north-west corner on the tile would stand on level, free ground. */
  readonly lot: ArrayLike<number>;
  /** 1 where a well can serve a house that touches the tile. */
  readonly watered: ArrayLike<number>;
  /** How often the flood reaches a tile, 0..1000 (share of the years, by the mission's weights). */
  readonly reached: ArrayLike<number>;
}

export interface Site {
  /** Row of the main street. */
  readonly row: number;
  /** Column where the main street leaves the plain and the field road begins. */
  readonly edge: number;
  /** First (western) and last column of the streets with homes; x0 is `edge` or lies east of it. */
  readonly x0: number;
  readonly x1: number;
  readonly score: number;
  /** Lots of 2x2 that find level ground within reach of a well along all the streets planned here. */
  readonly lots: number;
}

export interface Rect { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

export interface SiteRules {
  readonly rowMin: number;
  readonly rowMax: number;
  readonly plainDepth: number;
  readonly plainHalfWidth: number;
  readonly pointsPerPlainTile: number;
  readonly pointsPerRoadTile: number;
  readonly streetLength: number;
  /** Most columns between the edge of the plain and the first column of homes. */
  readonly homesWithin: number;
  readonly civicColumns: number;
  /** Rows of the planned streets, counted from the main street. */
  readonly offsets: readonly number[];
  /** Lots the town is to have: ground with room for fewer goes to the end of the list. */
  readonly lotsWanted: number;
}

/** True when a rectangle lies on the map and is dry throughout. */
function allDry(ground: Ground, r: Rect): boolean {
  if (r.x0 < 0 || r.y0 < 0 || r.x1 >= ground.width || r.y1 >= ground.height) return false;
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (ground.dry[y * ground.width + x] !== 1) return false;
  return true;
}

/**
 * One candidate per row: the street starts on the first column from which the whole street
 * and the two rows of lots on each side are dry, with floodplain directly west of it. Its
 * homes begin where the most level lots within reach of a well fit along the planned streets
 * (the nearest such column to the plain). The score is what the plain in front of it is worth
 * less what the road from the entry costs. Sites with room for all the lots come first, then
 * by score; ties go to the lower row.
 */
export function rankSites(ground: Ground, entryX: number, entryY: number, rules: SiteRules): Site[] {
  const { width, height } = ground;
  const sites: Site[] = [];
  const lotDepth = 2;
  const lotsAt = (row: number, x0: number, x1: number): number => {
    let lots = 0;
    for (const offset of rules.offsets) {
      for (const strip of lotStrips({ row, x0, x1 }, offset, rules.civicColumns)) {
        if (strip.y0 < 0 || strip.y1 >= height) continue;
        for (let x = strip.x0; x + 1 <= strip.x1; x += 2) {
          const t = strip.y0 * width + x;
          const water = ground.watered[t] === 1 || ground.watered[t + 1] === 1 || ground.watered[t + width] === 1 || ground.watered[t + width + 1] === 1;
          if (ground.lot[t] === 1 && water) lots++;
        }
      }
    }
    return lots;
  };
  for (let row = Math.max(rules.rowMin, lotDepth); row <= rules.rowMax && row + lotDepth < height; row++) {
    // The rows beside the street may leave the plain a column or two later than the street's own.
    let edge = -1;
    for (let x = 1; x + rules.streetLength <= width && edge < 0; x++) {
      let near = false;
      for (let back = 1; back <= 3 && x - back >= 0; back++) if (ground.plain[row * width + x - back] === 1) near = true;
      if (near && allDry(ground, { x0: x, y0: row - lotDepth, x1: x + rules.streetLength - 1, y1: row + lotDepth })) edge = x;
    }
    if (edge < 0) continue;
    let plain = 0;
    for (let y = row - rules.plainHalfWidth; y <= row + rules.plainHalfWidth; y++) {
      if (y < 0 || y >= height) continue;
      for (let x = Math.max(0, edge - rules.plainDepth); x < edge; x++) if (ground.plain[y * width + x] === 1) plain += ground.reached[y * width + x] ?? 0;
    }
    let x0 = edge;
    let lots = -1;
    for (let x = edge; x <= edge + rules.homesWithin && x + rules.streetLength <= width; x++) {
      const found = lotsAt(row, x, x + rules.streetLength - 1);
      if (found > lots) { lots = found; x0 = x; }
    }
    const x1 = x0 + rules.streetLength - 1;
    const road = Math.abs(entryX - x1) + Math.abs(entryY - row) + x0 - edge;
    sites.push({ row, edge, x0, x1, lots, score: Math.trunc((plain * rules.pointsPerPlainTile) / 1000) - road * rules.pointsPerRoadTile });
  }
  const short = (site: Site): number => Math.max(0, rules.lotsWanted - site.lots);
  return sites.sort((a, b) => short(a) - short(b) || b.score - a.score || a.row - b.row);
}

/** The first and last column of the middle strip a street keeps for granary, stalls and posts. */
export function civicSpan(site: Pick<Site, "x0" | "x1">, civicColumns: number): readonly [number, number] {
  const inner = site.x1 - site.x0 - 1;
  const half = Math.trunc((inner - civicColumns) / 2);
  const start = site.x0 + 1 + (half - (half % 2));
  return [start, start + civicColumns - 1];
}

/** The strips of lots along a street: west and east of the civic strip, north side first. */
export function lotStrips(site: Pick<Site, "row" | "x0" | "x1">, offset: number, civicColumns: number): Rect[] {
  const y = site.row + offset;
  const [c0, c1] = civicSpan(site, civicColumns);
  const strips: Rect[] = [];
  for (const [y0, y1] of [[y - 2, y - 1], [y + 1, y + 2]] as const) {
    if (c0 - 1 >= site.x0 + 1) strips.push({ x0: site.x0 + 1, y0, x1: c0 - 1, y1 });
    if (site.x1 - 1 >= c1 + 1) strips.push({ x0: c1 + 1, y0, x1: site.x1 - 1, y1 });
  }
  return strips;
}

/**
 * The path that opens a street: down (or up) one end column from the street it hangs on,
 * along its own row, and back by the other end column, so that every new street closes a loop.
 */
export function streetPath(site: Pick<Site, "row" | "x0" | "x1">, from: number, to: number): number[] {
  const path: number[] = [];
  const step = to > from ? 1 : -1;
  for (let y = site.row + from; y !== site.row + to; y += step) path.push(site.x0, y);
  for (let x = site.x0; x <= site.x1; x++) path.push(x, site.row + to);
  for (let y = site.row + to - step; y !== site.row + from - step; y -= step) path.push(site.x1, y);
  return path;
}

/**
 * The ways to open a street, best first: the closed loop, then the street with one link only,
 * at its west or its east end, for ground too steep for the other.
 */
export function streetPaths(site: Pick<Site, "row" | "x0" | "x1">, from: number, to: number): number[][] {
  const loop = streetPath(site, from, to);
  const link = Math.abs(to - from) * 2;
  return [loop, loop.slice(0, loop.length - link), loop.slice(link)];
}

/** The street that `to` hangs on: the open one on the same side that is nearest, else the main street. */
export function parentStreet(open: readonly number[], to: number): number {
  let best = 0;
  for (const offset of open) {
    if (Math.sign(offset) === Math.sign(to) && Math.abs(offset) < Math.abs(to) && Math.abs(offset) > Math.abs(best)) best = offset;
  }
  return best;
}

/** Distance between a tile and a rectangle, diagonals counted as one step; 0 inside. */
export function distanceTo(x: number, y: number, r: Rect): number {
  const dx = x < r.x0 ? r.x0 - x : x > r.x1 ? x - r.x1 : 0;
  const dy = y < r.y0 ? r.y0 - y : y > r.y1 ? y - r.y1 : 0;
  return dx > dy ? dx : dy;
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
}
