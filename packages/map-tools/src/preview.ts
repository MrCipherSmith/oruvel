// Top-down preview picture of a map (MAP-S2), as raw RGBA pixels. Every colour comes from
// the project palette in @rc/asset-kit; shades between two slots are whole-number mixes.
// The picture is a curation aid: it shows terrain classes, floodplain height bands, relief,
// resource spots, decor, the monument rectangle and the entry and exit points.
import { slotIndex, slotSrgb } from "@rc/asset-kit";
import type { SlotName } from "@rc/asset-kit";
import { plainTopSteps, wildTopSteps } from "./model";
import type { MapData } from "./model";

export interface PreviewImage {
  readonly width: number;
  readonly height: number;
  /** RGBA, 8 bits a channel, row-major from the top-left. */
  readonly rgba: Uint8Array;
}

type Rgb = readonly [number, number, number];

function slot(name: SlotName): Rgb {
  return slotSrgb(slotIndex(name));
}

/** Mix of two colours: `share` of 256 parts of `b`. */
function mix(a: Rgb, b: Rgb, share: number): Rgb {
  return [
    (a[0] * (256 - share) + b[0] * share) >> 8,
    (a[1] * (256 - share) + b[1] * share) >> 8,
    (a[2] * (256 - share) + b[2] * share) >> 8,
  ];
}

/** Brightness change in 256ths: above 256 lightens, below darkens. */
function lit(c: Rgb, level: number): Rgb {
  const f = (v: number): number => Math.min(255, (v * level) >> 8);
  return [f(c[0]), f(c[1]), f(c[2])];
}

const RESOURCE_SLOTS: Readonly<Record<string, SlotName>> = {
  clay: "terracotta",
  reeds: "reed_dry",
  chalkstone: "chalkstone_pale",
  granite: "granite_pink",
  copper: "copper_metal",
  thicket: "palm_green_dark",
};

const DECOR_SLOTS: Readonly<Record<string, SlotName>> = {
  palm: "palm_green_dark",
  shrub: "palm_green",
  reed_clump: "reed_green",
  boulder: "granite_dark",
};

/** Base colour of a tile by terrain class and height, before the relief shade. */
function groundColour(kind: string | undefined, h: number, low: number, plainTop: number, wildTop: number): Rgb {
  switch (kind) {
    case "river": return mix(slot("river_clear"), slot("river_mid"), Math.min(256, (low - Math.min(low, h)) * 64));
    case "floodplain": {
      // The lowest band is the wettest and greenest; each band up is a step drier.
      const band = Math.max(0, Math.min(plainTop - low - 1, h - low - 1));
      return mix(slot("floodplain_green"), slot("soil_dry"), band * 46);
    }
    case "marsh": return slot("marsh_olive");
    case "rock": return slot("rock_umber");
    case "dune": return slot("dune_ochre");
    default: return h <= wildTop ? mix(slot("packed_earth"), slot("floodplain_green"), 72) : slot("packed_earth");
  }
}

/** One line of a preview's legend: what a colour or mark of `renderPreview` stands for. */
export interface PreviewLegendEntry {
  /** In capitals, digits and the marks of the tools' pixel face. Not shown in the game. */
  readonly label: string;
  /** "ground": a whole tile. "spot": a resource tile. "dot": decor. "frame", "entry", "exit": the marks. */
  readonly mark: "ground" | "spot" | "dot" | "frame" | "entry" | "exit";
  readonly colour: Rgb;
  /** Ground colour a spot, dot or frame is drawn on. */
  readonly on: Rgb | null;
  /** Tiles of this kind on the map, or -1 where a count says nothing. */
  readonly tiles: number;
}

function words(id: string): string {
  return id.split("_").join(" ").toUpperCase();
}

/**
 * The legend of `renderPreview` for one map: only what the map has, in the colours the
 * picture uses (relief shading aside), with the number of tiles of each kind.
 */
export function previewLegend(map: MapData): PreviewLegendEntry[] {
  const low = map.water.lowWaterLevel;
  const plainTop = low + plainTopSteps(map.water);
  const wildTop = low + wildTopSteps(map.water);
  const tiles = map.width * map.height;
  const bands = Math.max(1, plainTop - low);
  const byKind = new Map<string, number>();
  const byBand = new Array<number>(bands).fill(0);
  let lowBank = 0;
  let dryLand = 0;
  const resources = new Array<number>(map.resourceIds.length).fill(0);
  const decor = new Array<number>(map.decorIds.length).fill(0);
  // The ground a mark is shown on in the legend: that of the first tile that carries it.
  const resourceGround: (Rgb | undefined)[] = [];
  const decorGround: (Rgb | undefined)[] = [];
  const colourOf = (kind: string, h: number): Rgb => groundColour(kind, h, low, plainTop, wildTop);
  for (let i = 0; i < tiles; i++) {
    const kind = map.terrainIds[map.layers.terrain[i] as number] ?? "";
    const h = map.layers.height[i] as number;
    byKind.set(kind, (byKind.get(kind) ?? 0) + 1);
    if (kind === "floodplain") {
      const band = Math.max(0, Math.min(bands - 1, h - low - 1));
      byBand[band] = (byBand[band] ?? 0) + 1;
    } else if (kind === "land" && h <= wildTop) lowBank++;
    else if (kind === "land") dryLand++;
    const resource = map.layers.resource[i] as number;
    if (resource !== 0 && resource <= resources.length) {
      resources[resource - 1] = (resources[resource - 1] ?? 0) + 1;
      resourceGround[resource - 1] ??= colourOf(kind, h);
    }
    const d = map.layers.decor === null ? 0 : (map.layers.decor[i] as number);
    if (d !== 0 && d <= decor.length) {
      decor[d - 1] = (decor[d - 1] ?? 0) + 1;
      decorGround[d - 1] ??= colourOf(kind, h);
    }
  }
  const land = colourOf("land", wildTop + 1);
  const out: PreviewLegendEntry[] = [];
  const ground = (label: string, colour: Rgb, count: number): void => {
    if (count > 0) out.push({ label, mark: "ground", colour, on: null, tiles: count });
  };
  ground(`RIVER (LOW WATER AT STEP ${String(low)})`, colourOf("river", low - 1), byKind.get("river") ?? 0);
  for (let band = 0; band < bands; band++) {
    ground(`FLOODPLAIN +${String(band + 1)} ${band === 0 ? "STEP" : "STEPS"}`, colourOf("floodplain", low + 1 + band), byBand[band] ?? 0);
  }
  ground("MARSH", colourOf("marsh", low), byKind.get("marsh") ?? 0);
  ground(`LOW BANK LAND +${String(wildTop - low)}`, colourOf("land", wildTop), lowBank);
  ground("DRY LAND", land, dryLand);
  ground("DUNE", colourOf("dune", wildTop + 1), byKind.get("dune") ?? 0);
  ground("ROCK", colourOf("rock", wildTop + 1), byKind.get("rock") ?? 0);
  map.resourceIds.forEach((id, n) => {
    const count = resources[n] ?? 0;
    if (count > 0) out.push({ label: `RESOURCE: ${words(id)}`, mark: "spot", colour: slot(RESOURCE_SLOTS[id] ?? "accent_white"), on: resourceGround[n] ?? land, tiles: count });
  });
  map.decorIds.forEach((id, n) => {
    const count = decor[n] ?? 0;
    if (count > 0) out.push({ label: `DECOR: ${words(id)}`, mark: "dot", colour: slot(DECOR_SLOTS[id] ?? "accent_white"), on: decorGround[n] ?? land, tiles: count });
  });
  if (map.monument !== null) {
    out.push({ label: `MONUMENT RESERVE ${String(map.monument.w)}X${String(map.monument.h)}`, mark: "frame", colour: slot("gold_leaf"), on: land, tiles: -1 });
  }
  out.push({ label: `ENTRY AT ${String(map.entry.x)},${String(map.entry.y)}`, mark: "entry", colour: slot("accent_madder"), on: slot("accent_white"), tiles: -1 });
  out.push({ label: `EXIT AT ${String(map.exit.x)},${String(map.exit.y)}`, mark: "exit", colour: slot("accent_indigo"), on: null, tiles: -1 });
  return out;
}

/** Draws a map at `scale` pixels per tile (at least 2; marks need 3 or more to read well). */
export function renderPreview(map: MapData, scale = 4): PreviewImage {
  const { width, height } = map;
  const out = new Uint8Array(width * scale * height * scale * 4);
  const low = map.water.lowWaterLevel;
  const plainTop = low + plainTopSteps(map.water);
  const wildTop = low + wildTopSteps(map.water);
  const kinds = map.terrainIds;
  const heights = map.layers.height;
  const put = (px: number, py: number, c: Rgb): void => {
    if (px < 0 || py < 0 || px >= width * scale || py >= height * scale) return;
    const o = (py * width * scale + px) * 4;
    out[o] = c[0];
    out[o + 1] = c[1];
    out[o + 2] = c[2];
    out[o + 3] = 255;
  };
  const block = (x: number, y: number, inset: number, c: Rgb): void => {
    for (let py = y * scale + inset; py < (y + 1) * scale - inset; py++) {
      for (let px = x * scale + inset; px < (x + 1) * scale - inset; px++) put(px, py, c);
    }
  };
  const ground = (i: number): Rgb => groundColour(kinds[map.layers.terrain[i] as number], heights[i] as number, low, plainTop, wildTop);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let colour = ground(i);
      if (kinds[map.layers.terrain[i] as number] !== "river") {
        // Relief: light from the north-west, one shade per step of difference.
        const towards = heights[(y > 0 ? y - 1 : y) * width + (x > 0 ? x - 1 : x)] as number;
        const slope = Math.max(-3, Math.min(3, (heights[i] as number) - towards));
        colour = lit(colour, 256 + slope * 14 + Math.min(40, Math.max(0, (heights[i] as number) - wildTop - 1) * 5));
      }
      block(x, y, 0, colour);
      const resource = map.layers.resource[i] as number;
      const decor = map.layers.decor === null ? 0 : (map.layers.decor[i] as number);
      if (resource !== 0) {
        const name = RESOURCE_SLOTS[map.resourceIds[resource - 1] ?? ""];
        block(x, y, scale >= 4 ? 1 : 0, slot(name ?? "accent_white"));
      } else if (decor !== 0) {
        const name = DECOR_SLOTS[map.decorIds[decor - 1] ?? ""];
        const inset = Math.max(1, (scale - 1) >> 1);
        if (scale - 2 * inset > 0) block(x, y, inset, slot(name ?? "accent_white"));
        else put(x * scale + (scale >> 1), y * scale + (scale >> 1), slot(name ?? "accent_white"));
      }
    }
  }
  if (map.monument !== null) {
    const m = map.monument;
    const gold = slot("gold_leaf");
    const thick = scale >= 4 ? 2 : 1;
    for (let t = 0; t < thick; t++) {
      for (let px = m.x * scale; px < (m.x + m.w) * scale; px++) {
        put(px, m.y * scale + t, gold);
        put(px, (m.y + m.h) * scale - 1 - t, gold);
      }
      for (let py = m.y * scale; py < (m.y + m.h) * scale; py++) {
        put(m.x * scale + t, py, gold);
        put((m.x + m.w) * scale - 1 - t, py, gold);
      }
    }
  }
  // Entry: a red square with a white heart. Exit: an indigo square.
  const mark = (x: number, y: number, c: Rgb, heart: Rgb | null): void => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx >= 0 && y + dy >= 0 && x + dx < width && y + dy < height) block(x + dx, y + dy, 0, c);
    }
    if (heart !== null) block(x, y, 0, heart);
  };
  mark(map.entry.x, map.entry.y, slot("accent_madder"), slot("accent_white"));
  mark(map.exit.x, map.exit.y, slot("accent_indigo"), null);
  return { width: width * scale, height: height * scale, rgba: out };
}
