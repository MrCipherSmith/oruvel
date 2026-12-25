// Contact sheets (AST-M14, NFR-ART-03): one PNG per asset category for review by a person or a
// model. Every item is drawn from the game camera's angle under the game's light at three
// sizes: large (the default zoom step on a 2x display) and, to the right, the default and the
// farthest zoom steps at 1x, where the silhouette has to carry the meaning.
//
// Each item stands on its footprint tiles; buildings also get the road row in front (+Z) and a
// walker-height peg, so that scale and proportions can be judged.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CAMERA, PART_NAMES, STYLE, Soup, bounds, finalize, partGeometry, pathPlacement, slotIndex, slotLinear, slotSrgb,
  triangleBudget, triangleCount, type AssetCategory, type Geometry, type SlotName,
} from "@rc/asset-kit";
import { PNG } from "pngjs";
import { listFiles } from "./files.js";
import { drawText, GLYPH_HEIGHT, textWidth } from "./font.js";
import { loadGlbMesh, type LoadedMesh } from "./glb.js";
import { Canvas, projectBox, type RasterMesh } from "./raster.js";

export interface SheetItem {
  readonly title: string;
  readonly detail: string;
  readonly mesh: RasterMesh;
  /** Tiles: [width along X, depth along Z]. */
  readonly footprint: readonly [number, number];
  /** Draw the road row and the walker-height peg in front. */
  readonly road: boolean;
  /** Palette slot of the ground tiles. Default: dry upland. */
  readonly ground?: SlotName;
}

export interface SheetImage {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

const PAD = 14;
const TEXT_SCALE = 2;
const LINE = GLYPH_HEIGHT * TEXT_SCALE + 6;
const MAIN_SCALE = 2 * (CAMERA.zoomSteps[CAMERA.defaultZoomStep] ?? 36);
const INSET_SCALES: readonly number[] = [CAMERA.zoomSteps[CAMERA.defaultZoomStep] ?? 36, CAMERA.zoomSteps[0] ?? 16];

/** Pixels per world unit of the large picture and of the small ones beside it. */
export interface SheetScales {
  readonly main: number;
  readonly insets: readonly number[];
}

/** The three sizes of every sheet: the default zoom step at 2x, the default step, the farthest step. */
export const SHEET_SCALES: SheetScales = { main: MAIN_SCALE, insets: INSET_SCALES };

/** Figures are a third of a tile wide: a close-up comes first, then the three sheet sizes. */
export const FIGURE_SHEET_SCALES: SheetScales = { main: 2 * MAIN_SCALE, insets: [MAIN_SCALE, ...INSET_SCALES] };

export function toRasterMesh(geometry: Geometry): RasterMesh {
  const colours = new Float32Array(geometry.slots.length * 3);
  for (let v = 0; v < geometry.slots.length; v++) colours.set(slotLinear(geometry.slots[v] ?? 0), v * 3);
  return { positions: geometry.positions, normals: geometry.normals, colours, indices: geometry.indices };
}

function flatQuad(soup: Soup, x0: number, x1: number, z0: number, z1: number, y: number, slot: SlotName): void {
  soup.polyToward([[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]], [0, 1, 0], slotIndex(slot));
}

/** Footprint tiles, the road row in front, and a walker-height peg. */
function groundMesh(w: number, d: number, road: boolean, ground: SlotName = "dune_ochre"): RasterMesh {
  const soup = new Soup();
  const gap = 0.02;
  const zFront = d / 2 + (road ? 1 : 0);
  flatQuad(soup, -w / 2, w / 2, -d / 2, zFront, -0.004, "rock_umber");
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < d + (road ? 1 : 0); j++) {
      const x0 = -w / 2 + i;
      const z0 = -d / 2 + j;
      flatQuad(soup, x0 + gap, x0 + 1 - gap, z0 + gap, z0 + 1 - gap, 0, j < d ? ground : "soil_dry");
    }
  }
  if (road) {
    const px = w / 2 - 0.3;
    const pz = d / 2 + 0.5;
    const body = slotIndex("linen_undyed");
    const head = slotIndex("mud_brick_dark");
    const column = (half: number, y0: number, y1: number, slot: number): void => {
      const ring = (y: number): [number, number, number][] => [
        [px + half, y, pz + half], [px - half, y, pz + half], [px - half, y, pz - half], [px + half, y, pz - half],
      ];
      const lo = ring(y0);
      const hi = ring(y1);
      for (let k = 0; k < 4; k++) {
        const a = lo[k], b = hi[k], c = hi[(k + 1) % 4], e = lo[(k + 1) % 4];
        if (a !== undefined && b !== undefined && c !== undefined && e !== undefined) soup.poly([a, b, c, e], slot);
      }
      soup.poly([...hi].reverse(), slot);
    };
    column(0.07, 0, STYLE.walkerHeight - 0.12, body);
    column(0.055, STYLE.walkerHeight - 0.12, STYLE.walkerHeight, head);
  }
  return toRasterMesh(finalize(soup));
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function itemBox(item: SheetItem, scale: number): Box {
  const [w, d] = item.footprint;
  const b = bounds(item.mesh.positions);
  const maxY = Math.max(b.max[1], item.road ? STYLE.walkerHeight : 0);
  return projectBox([-w / 2, 0, -d / 2], [w / 2, maxY, d / 2 + (item.road ? 1 : 0)], scale);
}

function blit(target: Uint8Array, targetWidth: number, source: Uint8Array, sw: number, sh: number, x: number, y: number): void {
  for (let sy = 0; sy < sh; sy++) {
    for (let sx = 0; sx < sw; sx++) {
      const s = (sy * sw + sx) * 4;
      const alpha = (source[s + 3] ?? 0) / 255;
      if (alpha === 0) continue;
      const t = ((y + sy) * targetWidth + (x + sx)) * 4;
      for (let c = 0; c < 3; c++) {
        target[t + c] = Math.round((source[s + c] ?? 0) * alpha + (target[t + c] ?? 0) * (1 - alpha));
      }
    }
  }
}

function renderAt(item: SheetItem, scale: number): { rgba: Uint8Array; width: number; height: number } {
  const box = itemBox(item, scale);
  const width = Math.ceil(box.right - box.left) + 2;
  const height = Math.ceil(box.bottom - box.top) + 2;
  const canvas = new Canvas(width, height);
  const view = { originX: 1 - box.left, originY: 1 - box.top, scale };
  canvas.draw(groundMesh(item.footprint[0], item.footprint[1], item.road, item.ground), view);
  canvas.draw(item.mesh, view);
  return { rgba: canvas.resolve(), width, height };
}

/** Lays the items out in a grid and draws them. */
export function renderSheet(heading: string, items: readonly SheetItem[], columns = 3, scales: SheetScales = SHEET_SCALES): SheetImage {
  if (items.length === 0) throw new Error("A contact sheet needs at least one item");
  const renders = items.map((item) => ({
    item,
    main: renderAt(item, scales.main),
    insets: scales.insets.map((scale) => renderAt(item, scale)),
  }));
  const insetWidth = Math.max(...renders.map((r) => Math.max(...r.insets.map((i) => i.width))));
  const mainWidth = Math.max(...renders.map((r) => r.main.width));
  const bodyHeight = Math.max(...renders.map((r) => Math.max(r.main.height, r.insets.reduce((sum, i) => sum + i.height + PAD, 0))));
  const longest = Math.max(...items.map((i) => Math.max(textWidth(i.title, TEXT_SCALE), textWidth(i.detail, TEXT_SCALE))));
  const cellWidth = Math.max(mainWidth + PAD + insetWidth, longest) + 2 * PAD;
  const cellHeight = bodyHeight + 2 * LINE + 3 * PAD;
  const cols = Math.min(columns, items.length);
  const rows = Math.ceil(items.length / cols);
  const headerHeight = LINE + 2 * PAD;
  const width = Math.max(cols * cellWidth + 1, textWidth(heading, TEXT_SCALE) + 2 * PAD);
  const height = headerHeight + rows * cellHeight + 1;

  const background = slotSrgb(slotIndex("lime_wash"));
  const line = slotSrgb(slotIndex("chalkstone_shade"));
  const ink = slotSrgb(slotIndex("opening_dark"));
  const faint = slotSrgb(slotIndex("granite_dark"));
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) rgba.set([background[0], background[1], background[2], 255], i * 4);
  const setPixel = (x: number, y: number): void => {
    if (x >= 0 && y >= 0 && x < width && y < height) rgba.set([line[0], line[1], line[2], 255], (y * width + x) * 4);
  };

  drawText(rgba, width, height, PAD, PAD, heading, TEXT_SCALE, ink);
  renders.forEach((r, index) => {
    const cx = (index % cols) * cellWidth;
    const cy = headerHeight + Math.floor(index / cols) * cellHeight;
    for (let x = cx; x <= cx + cellWidth; x++) {
      setPixel(x, cy);
      setPixel(x, cy + cellHeight);
    }
    for (let y = cy; y <= cy + cellHeight; y++) {
      setPixel(cx, y);
      setPixel(cx + cellWidth, y);
    }
    drawText(rgba, width, height, cx + PAD, cy + PAD, r.item.title, TEXT_SCALE, ink);
    drawText(rgba, width, height, cx + PAD, cy + PAD + LINE, r.item.detail, TEXT_SCALE, faint);
    const bodyTop = cy + 2 * PAD + 2 * LINE;
    blit(rgba, width, r.main.rgba, r.main.width, r.main.height, cx + PAD, bodyTop + bodyHeight - r.main.height);
    let insetBottom = bodyTop + bodyHeight;
    for (const inset of [...r.insets].reverse()) {
      blit(rgba, width, inset.rgba, inset.width, inset.height, cx + cellWidth - PAD - inset.width, insetBottom - inset.height);
      insetBottom -= inset.height + PAD;
    }
  });
  return { width, height, rgba };
}

export function encodePng(image: SheetImage): Uint8Array {
  const png = new PNG({ width: image.width, height: image.height });
  png.data.set(image.rgba);
  return new Uint8Array(PNG.sync.write(png));
}

function kilobytes(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/** Sheet items for every built `.glb` of one category. */
export async function categoryItems(builtDir: string, category: AssetCategory): Promise<SheetItem[]> {
  const items: SheetItem[] = [];
  for (const file of listFiles(join(builtDir, category), ".glb")) {
    const bytes = new Uint8Array(readFileSync(file));
    const mesh = await loadGlbMesh(bytes);
    const [w, d] = mesh.footprint;
    const triangles = mesh.indices.length / 3;
    items.push({
      title: mesh.name,
      detail: `${w}x${d}  ${triangles}/${triangleBudget(category, w, d)} TRIS  ${kilobytes(bytes.length)}`,
      mesh,
      footprint: [w, d],
      road: category === "buildings",
      ...(category === "figures" ? { ground: "soil_dry" as const } : {}),
    });
  }
  return items;
}

/** One built mesh placed in a preview scene: its centre in tiles from the scene's centre, and a turn. */
interface Stamp {
  readonly file: string;
  readonly x: number;
  readonly z: number;
  readonly rotY?: 0 | 90 | 180 | 270;
}

const TURNS: Readonly<Record<number, readonly [number, number]>> = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] };

/** Joins placed meshes into one. Returns null when a file is missing (nothing built yet). */
function compose(meshes: ReadonlyMap<string, LoadedMesh>, stamps: readonly Stamp[]): RasterMesh | null {
  const positions: number[] = [];
  const normals: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  for (const stamp of stamps) {
    const mesh = meshes.get(stamp.file);
    if (mesh === undefined) return null;
    const [c, s] = TURNS[stamp.rotY ?? 0] ?? [1, 0];
    const base = positions.length / 3;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i] ?? 0, y = mesh.positions[i + 1] ?? 0, z = mesh.positions[i + 2] ?? 0;
      const nx = mesh.normals[i] ?? 0, ny = mesh.normals[i + 1] ?? 0, nz = mesh.normals[i + 2] ?? 0;
      // The same turn as a recipe placement: positive turns +Z towards +X.
      positions.push(x * c + z * s + stamp.x, y, -x * s + z * c + stamp.z);
      normals.push(nx * c + nz * s, ny, -nx * s + nz * c);
    }
    for (const v of mesh.colours) colours.push(v);
    for (const i of mesh.indices) indices.push(base + i);
  }
  return { positions, normals, colours, indices };
}

/** Stamps for a map of path tiles: rows run along +X, the first row is the farthest (-Z). */
function pathStamps(prefix: string, rows: readonly string[]): Stamp[] {
  const depth = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  const isPath = (i: number, j: number): boolean => rows[j]?.[i] === "#";
  const stamps: Stamp[] = [];
  for (let j = 0; j < depth; j++) {
    for (let i = 0; i < width; i++) {
      if (!isPath(i, j)) continue;
      const { piece, rotY } = pathPlacement(isPath(i, j + 1), isPath(i + 1, j), isPath(i, j - 1), isPath(i - 1, j));
      stamps.push({ file: `${prefix}_${piece}`, x: -width / 2 + i + 0.5, z: -depth / 2 + j + 0.5, rotY });
    }
  }
  return stamps;
}

/** The same tile on every tile of a w x d rectangle. */
function fillStamps(file: string, w: number, d: number): Stamp[] {
  const stamps: Stamp[] = [];
  for (let j = 0; j < d; j++) {
    for (let i = 0; i < w; i++) stamps.push({ file, x: -w / 2 + i + 0.5, z: -d / 2 + j + 0.5 });
  }
  return stamps;
}

/** A network that uses every path piece: a loop, a crossing, a branch, three dead ends and a lone patch. */
const PATH_PREVIEW_MAP: readonly string[] = [
  ".###.",
  ".#.#.",
  "#####",
  ".#...",
  ".#..#",
];

/** Every built mesh of the categories a preview scene can use, by output name. */
async function loadBuilt(builtDir: string): Promise<Map<string, LoadedMesh>> {
  const meshes = new Map<string, LoadedMesh>();
  for (const category of ["ground", "buildings", "props", "figures", "goods"] as const) {
    for (const file of listFiles(join(builtDir, category), ".glb")) {
      const mesh = await loadGlbMesh(new Uint8Array(readFileSync(file)));
      meshes.set(mesh.name, mesh);
    }
  }
  return meshes;
}

function sceneItem(
  meshes: ReadonlyMap<string, LoadedMesh>, title: string, detail: string, footprint: readonly [number, number],
  stamps: readonly Stamp[], ground?: SlotName,
): SheetItem[] {
  const mesh = compose(meshes, stamps);
  if (mesh === null) return [];
  return [{ title, detail, mesh, footprint, road: false, ...(ground === undefined ? {} : { ground }) }];
}

/**
 * Tiling previews (the `tiling.png` sheet): ground pieces laid side by side the way the game
 * lays them, so that joins can be judged. A preview whose meshes are not built is left out.
 */
export async function tilingItems(builtDir: string): Promise<SheetItem[]> {
  const meshes = await loadBuilt(builtDir);
  const items = sceneItem(meshes, "road_dirt joined", "5x5  ALL SIX PIECES BY PATHPLACEMENT", [5, 5], pathStamps("road_dirt", PATH_PREVIEW_MAP));
  // A paved row and column among dirt paths: the two kinds have to meet on the tile edge.
  items.push(...sceneItem(meshes, "road_paved joined to road_dirt", "5x5  PAVED WHERE THE TWO STREETS CROSS", [5, 5], pathStamps("road_dirt", PATH_PREVIEW_MAP).map((stamp) =>
    stamp.z === 0 || stamp.x === -1 ? { ...stamp, file: stamp.file.replace("road_dirt", "road_paved") } : stamp)));
  for (const state of ["bare", "sown", "growing", "ripe"]) {
    items.push(...sceneItem(
      meshes, `flood_plot_${state} tiled`, "3x2 TILES ON FLOODPLAIN", [3, 2], fillStamps(`flood_plot_${state}`, 3, 2), "floodplain_green",
    ));
  }
  return items;
}

/**
 * The mission 1 set in one small hamlet (the `set_m1.png` sheet), to judge whether the items
 * look like one family and how tiers and services read next to each other. The patch is 8x7
 * tiles: x from -4 to 4, z from -3.5 to 3.5, one street along X with a lane to the front.
 */
export async function setItems(builtDir: string): Promise<SheetItem[]> {
  const meshes = await loadBuilt(builtDir);
  const street = pathStamps("road_dirt", [
    "........",
    "........",
    "........",
    "########",
    "...#....",
    "...#....",
    "...#....",
  ]);
  const field = (state: string, x: number, z: number): Stamp => ({ file: `flood_plot_${state}`, x, z });
  return sceneItem(meshes, "mission 1 set together", "8x7  HOUSES, SERVICES, STORAGE, FIELD, RUBBLE, DECOR", [8, 7], [
    ...street,
    { file: "house_lot_tier1", x: -3, z: -1.5 },
    { file: "house_lot_tier2", x: -1, z: -1.5 },
    { file: "house_lot_tier4", x: 1, z: -1.5 },
    { file: "well", x: 2.5, z: -1 },
    { file: "watch_post", x: 3.5, z: -1 },
    { file: "palm_a", x: 2.5, z: -2 },
    { file: "rock_a", x: 3.5, z: -2 },
    { file: "granary_half", x: -3, z: 2 },
    { file: "food_stall_stocked", x: -1.5, z: 1 },
    { file: "rubble_1x1", x: -1.5, z: 2 },
    { file: "palm_b", x: -1.5, z: 3 },
    field("ripe", 0.5, 1), field("ripe", 1.5, 1), field("growing", 2.5, 1), field("growing", 3.5, 1),
    field("ripe", 0.5, 2), field("ripe", 1.5, 2), field("growing", 2.5, 2), field("growing", 3.5, 2),
    field("sown", 0.5, 3), field("sown", 1.5, 3), field("bare", 2.5, 3),
    { file: "reed_clump_a", x: 3.5, z: 3 },
  ]);
}

/**
 * The mission 2 river trades on two streets with buildings they must not be mistaken for (the
 * `set_trades.png` sheet). The patch is 10x7 tiles: x from -5 to 5, z from -3.5 to 3.5. Every
 * front faces +Z, towards the street in front of its row.
 */
export async function tradeItems(builtDir: string): Promise<SheetItem[]> {
  const meshes = await loadBuilt(builtDir);
  const streets = pathStamps("road_dirt", [
    "..........",
    "..........",
    "..........",
    "##########",
    ".........#",
    ".........#",
    "##########",
  ]);
  return sceneItem(meshes, "water carriers, reed camp, basket weaver, clay pit", "10x7  FRONT: REED_CAMP, BASKET_WEAVER, KILN, HOUSE, FOOD_STALL. BACK: CLAY_PIT, CARRIER_STATION, GRANARY, WELL", [10, 7], [
    ...streets,
    { file: "clay_pit", x: -4, z: -1.5 },
    { file: "carrier_station", x: -2, z: -1.5 },
    // An empty tile beside the station, so that the granary does not hide its cistern.
    { file: "granary_half", x: 1, z: -2 },
    { file: "well", x: 2.5, z: -1 },
    { file: "palm_b", x: 3.5, z: -2 },
    { file: "reed_camp", x: -4, z: 1.5 },
    { file: "basket_weaver", x: -2, z: 1.5 },
    { file: "kiln_working", x: 0, z: 1.5 },
    { file: "house_lot_tier2", x: 2, z: 1.5 },
    { file: "food_stall_stocked", x: 3.5, z: 2 },
    { file: "rock_a", x: 3.5, z: 1 },
  ], "floodplain_green");
}

/**
 * Everything mission 2 adds, on three streets among the buildings of mission 1 (the
 * `set_m2.png` sheet). The patch is 16x11 tiles: x from -8 to 8, z from -5.5 to 5.5. Every front
 * faces +Z, towards the street in front of its row; the first two streets are paved.
 */
export async function mission2Items(builtDir: string): Promise<SheetItem[]> {
  const meshes = await loadBuilt(builtDir);
  const paths = pathStamps("road_dirt", [
    "................",
    "................",
    "................",
    "................",
    "################",
    "...............#",
    "...............#",
    "################",
    "...............#",
    "...............#",
    "################",
  ]).map((stamp) => (stamp.z < 3 ? { ...stamp, file: stamp.file.replace("road_dirt", "road_paved") } : stamp));
  return sceneItem(meshes, "mission 2 set together", "16x11  BACK: HALL, GOODS YARD, TRADING COURT, RECKONER, MENDER, HEALER. MIDDLE: HOUSE TIERS 2 TO 4, GARDEN, PALM ROW. FRONT: RIVER TRADES", [16, 11], [
    ...paths,
    { file: "steward_hall_working", x: -5.8, z: -3.5 },
    { file: "goods_yard_half", x: -1.6, z: -3 },
    { file: "trading_court_stocked", x: 1.6, z: -2.5 },
    { file: "reckoner_office_working", x: 3.7, z: -2.5 },
    { file: "mender_yard_working", x: 5.8, z: -2.5 },
    { file: "healer_hut_working", x: 7.4, z: -2 },
    { file: "house_lot_tier2", x: -7, z: 0.5 },
    { file: "house_lot_tier3", x: -5, z: 0.5 },
    { file: "house_lot_tier3b", x: -3, z: 0.5 },
    { file: "house_lot_tier4", x: -1, z: 0.5 },
    { file: "house_lot_tier4b", x: 1, z: 0.5 },
    { file: "palm_row", x: 2.5, z: 1 },
    { file: "palm_row", x: 3.5, z: 1 },
    { file: "garden_bed", x: 2.5, z: 0 },
    { file: "garden_bed", x: 3.5, z: 0 },
    { file: "watch_post", x: 4.5, z: 1 },
    { file: "well", x: 5.5, z: 1 },
    { file: "food_stall_stocked", x: 6.5, z: 1 },
    { file: "clay_pit", x: -7, z: 3.5 },
    { file: "reed_camp", x: -5, z: 3.5 },
    { file: "basket_weaver", x: -3, z: 3.5 },
    { file: "kiln_working", x: -1, z: 3.5 },
    { file: "kiln_idle", x: 1, z: 3.5 },
    { file: "carrier_station", x: 3, z: 3.5 },
    { file: "house_lot_tier1", x: 5, z: 3.5 },
  ], "floodplain_green");
}

/** The walker roles of mission 1 in the order of the line-up, left to right. */
export const FIGURE_LINEUP: readonly string[] = ["vendor", "warden", "carter", "buyer", "migrant_family", "leaving_family", "field_hand"];

/**
 * The figures side by side (the `figures_lineup.png` sheet): one to a tile, on a dirt path, on
 * floodplain grass and on dry ground, so that the seven can be compared at the farthest zoom on
 * every ground they walk over. Roles that are not built are left out.
 */
export async function figureLineupItems(builtDir: string): Promise<SheetItem[]> {
  const meshes = await loadBuilt(builtDir);
  const names = FIGURE_LINEUP.filter((name) => meshes.has(name));
  if (names.length === 0) return [];
  const n = names.length;
  const row = (z: number, rotY: 0 | 90 | 180 | 270): Stamp[] => names.map((file, i) => ({ file, x: -n / 2 + i + 0.5, z, rotY }));
  const detail = names.join(", ").toUpperCase();
  const items: SheetItem[] = [];
  const grounds: readonly (readonly [string, SlotName])[] = [["dirt path", "soil_dry"], ["floodplain", "floodplain_green"], ["dry ground", "dune_ochre"]];
  for (const [label, ground] of grounds) {
    items.push(...sceneItem(meshes, `roles on ${label}: facing the camera, then walking away`, detail, [n, 2], [...row(0.5, 0), ...row(-0.5, 180)], ground));
  }
  return items;
}

/** Params that differ from the defaults on the kit sheet, so that a part reads on its own. */
const KIT_SHEET_PARAMS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  battered_wall: { top: 1, band: 0.1, bandAt: 0.5 },
  awning: { stripes: 4 },
  frame: { hang: 0.4 },
  paved_tile: { px: 1 },
};

/** Sheet items for every kit part with its default params (plus the few above). */
export function kitItems(): SheetItem[] {
  return PART_NAMES.map((name) => {
    const params = KIT_SHEET_PARAMS[name];
    const geometry = partGeometry(name, params === undefined ? {} : { params });
    const b = bounds(geometry.positions);
    const w = Math.max(1, Math.ceil(2 * Math.max(b.max[0], -b.min[0]) - 1e-6));
    const d = Math.max(1, Math.ceil(2 * Math.max(b.max[2], -b.min[2]) - 1e-6));
    return {
      title: name,
      detail: `${triangleCount(geometry)} TRIS`,
      mesh: toRasterMesh(geometry),
      footprint: [w, d],
      road: false,
    };
  });
}
