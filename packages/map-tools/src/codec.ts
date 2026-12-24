// The map codec (M1-08; MAP-M1, MAP-M2, MAP-X2). A map is two files:
//
//   map.json    metadata: format and version, id, size, seed, generator version and
//               parameters, id tables, water levels, entry and exit, monument rectangle,
//               river control points, the layer table (name, type, length, hash of each
//               layer) and `hash`, the content hash of the whole map.
//   layers.bin  the layers as one binary container of the save package ("RCB1": JSON
//               header, raw little-endian typed arrays, closing checksum), one section
//               per layer in the order of the layer table.
//
// `hash` is the 32-bit FNV-1a (the project's `hashBytes`) of the canonical JSON of
// `map.json` without its `hash` field. That text holds the hash of every layer, so the one
// value covers metadata and tiles. A mission file records it for a frozen map (MAP-M4).
//
// The flood is never stored: only the five named layers are accepted, in both directions.
// Reading trusts nothing: every field is checked and all hashes are recomputed.
import { hashBytes, packContainer, unpackContainer } from "@rc/save";
import type { JsonObject, JsonValue } from "@rc/save";
import { canonicalJson, isJsonValue } from "./json";
import {
  MAP_FORMAT, MAP_LAYER_NAMES, MAP_LAYERS_FILE, MAP_SIDES, MAP_VERSION, MAX_MAP_SIDE, MIN_MAP_SIDE, REQUIRED_MAP_LAYERS,
} from "./model";
import type { MapData, MapLayerName, MapPoint, MapRect, MapSide } from "./model";
import { mapFail, mapOk } from "./result";
import type { MapResult } from "./result";

export interface EncodedMap {
  /** Text of `map.json` (indented, ends with a newline). */
  readonly json: string;
  /** Bytes of `layers.bin`. */
  readonly layers: Uint8Array;
  /** The content hash, eight lower-case hex digits. */
  readonly hash: string;
}

export interface DecodedMap {
  readonly map: MapData;
  readonly hash: string;
}

export interface DecodeOptions {
  /** Hash recorded for a frozen map (mission file). Loading fails when it differs. */
  readonly expectedHash?: string;
}

const LAYERS_KIND = "maplayers";
const MAX_TABLE_ENTRIES = 255;
const MAX_ID_LENGTH = 64;
const MAX_CONTROL_POINTS = 256;

function hex32(value: number): string {
  return (value >>> 0).toString(16).padStart(8, "0");
}

function layerHash(data: Uint8Array): string {
  return hex32(hashBytes(data));
}

function hashOfDoc(doc: JsonObject): string {
  const rest: JsonObject = {};
  for (const key of Object.keys(doc)) if (key !== "hash") rest[key] = doc[key] as JsonValue;
  return hex32(hashBytes(new TextEncoder().encode(canonicalJson(rest))));
}

function layerList(map: MapData): { name: MapLayerName; data: Uint8Array }[] {
  const list: { name: MapLayerName; data: Uint8Array }[] = [
    { name: "height", data: map.layers.height },
    { name: "terrain", data: map.layers.terrain },
    { name: "fertility", data: map.layers.fertility },
    { name: "resource", data: map.layers.resource },
  ];
  if (map.layers.decor !== null) list.push({ name: "decor", data: map.layers.decor });
  return list;
}

function point(p: MapPoint): JsonObject {
  return { x: p.x, y: p.y };
}

/** Writes a map as the two files. Fails only for a map object that is itself malformed. */
export function encodeMap(map: MapData): MapResult<EncodedMap> {
  const problem = checkMap(map);
  if (problem !== null) return mapFail("map.unsupported.notEncodable", problem);
  const layers = layerList(map);
  const packed = packContainer(
    { kind: LAYERS_KIND, mapVersion: MAP_VERSION, width: map.width, height: map.height },
    layers.map((layer) => ({ name: layer.name, data: layer.data })),
  );
  if (!packed.ok) return mapFail("map.unsupported.notEncodable", `${packed.reason}: ${packed.detail}`);
  const doc: JsonObject = {
    format: MAP_FORMAT,
    mapVersion: MAP_VERSION,
    id: map.id,
    nameKey: map.nameKey,
    width: map.width,
    height: map.height,
    seed: map.seed,
    generator: map.generator === null ? null : { version: map.generator.version, params: map.generator.params },
    terrainIds: [...map.terrainIds],
    resourceIds: [...map.resourceIds],
    decorIds: [...map.decorIds],
    water: { lowWaterLevel: map.water.lowWaterLevel, floodSteps: [...map.water.floodSteps] },
    entry: point(map.entry),
    exit: point(map.exit),
    monument: map.monument === null ? null : { x: map.monument.x, y: map.monument.y, w: map.monument.w, h: map.monument.h },
    river: { side: map.river.side, controlPoints: map.river.controlPoints.map(point) },
    layersFile: MAP_LAYERS_FILE,
    layers: layers.map((layer) => ({ name: layer.name, type: "u8", length: layer.data.length, hash: layerHash(layer.data) })),
  };
  const hash = hashOfDoc(doc);
  doc["hash"] = hash;
  return mapOk({ json: `${JSON.stringify(doc, null, 2)}\n`, layers: packed.value, hash });
}

/** The content hash of a map: what `encodeMap` writes into `map.json`. */
export function mapHash(map: MapData): MapResult<string> {
  const encoded = encodeMap(map);
  return encoded.ok ? mapOk(encoded.value.hash) : encoded;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_ID_LENGTH;
}

function idTable(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_TABLE_ENTRIES) return null;
  const out: string[] = [];
  for (const item of value as unknown[]) {
    if (!isId(item) || out.includes(item)) return null;
    out.push(item);
  }
  return out;
}

function readPoint(value: unknown, width: number, height: number): MapPoint | null {
  if (!isRecord(value)) return null;
  const { x, y } = value;
  return isInt(x, 0, width - 1) && isInt(y, 0, height - 1) ? { x, y } : null;
}

/** A looser point: river control points may lie a little outside the map. */
function readControlPoint(value: unknown): MapPoint | null {
  if (!isRecord(value)) return null;
  const { x, y } = value;
  return isInt(x, -MAX_MAP_SIDE, 2 * MAX_MAP_SIDE) && isInt(y, -MAX_MAP_SIDE, 2 * MAX_MAP_SIDE) ? { x, y } : null;
}

function readRect(value: unknown, width: number, height: number): MapRect | null {
  if (!isRecord(value)) return null;
  const { x, y, w, h } = value;
  if (!isInt(x, 0, width - 1) || !isInt(y, 0, height - 1) || !isInt(w, 1, width) || !isInt(h, 1, height)) return null;
  return x + w <= width && y + h <= height ? { x, y, w, h } : null;
}

/** Checks of the tile values against the id tables. Returns a problem text or null. */
function checkLayerValues(map: MapData): string | null {
  const tiles = map.width * map.height;
  const { terrain, resource, decor } = map.layers;
  for (let i = 0; i < tiles; i++) {
    if ((terrain[i] as number) >= map.terrainIds.length) return `terrain value at tile ${String(i)}`;
    if ((resource[i] as number) > map.resourceIds.length) return `resource value at tile ${String(i)}`;
    if (decor !== null && (decor[i] as number) > map.decorIds.length) return `decor value at tile ${String(i)}`;
  }
  return null;
}

/** Shape checks shared by writing and reading. Returns a problem text or null. */
function checkMap(map: MapData): string | null {
  if (!isId(map.id) || !isId(map.nameKey)) return "id or nameKey";
  if (!isInt(map.width, MIN_MAP_SIDE, MAX_MAP_SIDE) || !isInt(map.height, MIN_MAP_SIDE, MAX_MAP_SIDE)) return "size";
  if (!isInt(map.seed, 0, 0xffffffff)) return "seed";
  if (map.generator !== null && (!isInt(map.generator.version, 1, 0xffff) || !isJsonValue(map.generator.params))) return "generator";
  if (idTable(map.terrainIds) === null || map.terrainIds.length === 0) return "terrainIds";
  if (idTable(map.resourceIds) === null || idTable(map.decorIds) === null) return "resourceIds or decorIds";
  if (!isInt(map.water.lowWaterLevel, 0, 255)) return "water.lowWaterLevel";
  const steps = map.water.floodSteps;
  if (steps.length < 2 || steps.length > 16) return "water.floodSteps";
  for (let i = 0; i < steps.length; i++) {
    if (!isInt(steps[i], 1, 255) || (i > 0 && (steps[i] as number) <= (steps[i - 1] as number))) return "water.floodSteps";
  }
  if (readPoint(map.entry, map.width, map.height) === null || readPoint(map.exit, map.width, map.height) === null) return "entry or exit";
  if (map.monument !== null && readRect(map.monument, map.width, map.height) === null) return "monument";
  if (map.river.side !== null && !(MAP_SIDES as readonly string[]).includes(map.river.side)) return "river.side";
  if (map.river.controlPoints.length > MAX_CONTROL_POINTS) return "river.controlPoints";
  for (const p of map.river.controlPoints) if (readControlPoint(p) === null) return "river.controlPoints";
  const tiles = map.width * map.height;
  for (const layer of layerList(map)) {
    if (!(layer.data instanceof Uint8Array) || layer.data.length !== tiles) return `layer ${layer.name}`;
  }
  return checkLayerValues(map);
}

/**
 * Reads a map from the text of `map.json` and the bytes of `layers.bin`. Every hash is
 * recomputed; a difference is a failure, never a warning.
 */
export function decodeMap(json: string, layersBytes: Uint8Array, options: DecodeOptions = {}): MapResult<DecodedMap> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json) as unknown;
  } catch (error) {
    return mapFail("map.corrupt.badJson", error instanceof Error ? error.message : String(error));
  }
  if (!isRecord(parsed) || !isJsonValue(parsed)) return mapFail("map.corrupt.badJson", "not an object");
  const doc = parsed as JsonObject;
  if (doc["format"] !== MAP_FORMAT) return mapFail("map.unsupported.format", String(doc["format"]));
  const version = doc["mapVersion"];
  if (!isInt(version, 0, 0xffff)) return mapFail("map.corrupt.badField", "mapVersion");
  if (version > MAP_VERSION) return mapFail("map.unsupported.versionTooNew", String(version));
  if (version < MAP_VERSION) return mapFail("map.unsupported.versionTooOld", String(version));

  const bad = (field: string): MapResult<DecodedMap> => mapFail("map.corrupt.badField", field);
  const { id, nameKey, width, height, seed, hash } = doc;
  if (!isId(id)) return bad("id");
  if (!isId(nameKey)) return bad("nameKey");
  if (!isInt(width, MIN_MAP_SIDE, MAX_MAP_SIDE)) return bad("width");
  if (!isInt(height, MIN_MAP_SIDE, MAX_MAP_SIDE)) return bad("height");
  if (!isInt(seed, 0, 0xffffffff)) return bad("seed");
  if (typeof hash !== "string") return bad("hash");
  if (doc["layersFile"] !== MAP_LAYERS_FILE) return bad("layersFile");

  let generator: MapData["generator"] = null;
  const rawGenerator = doc["generator"];
  if (rawGenerator !== null) {
    if (!isRecord(rawGenerator) || !isInt(rawGenerator["version"], 1, 0xffff) || rawGenerator["params"] === undefined) return bad("generator");
    generator = { version: rawGenerator["version"], params: rawGenerator["params"] as JsonValue };
  }
  const terrainIds = idTable(doc["terrainIds"]);
  const resourceIds = idTable(doc["resourceIds"]);
  const decorIds = idTable(doc["decorIds"]);
  if (terrainIds === null || terrainIds.length === 0) return bad("terrainIds");
  if (resourceIds === null) return bad("resourceIds");
  if (decorIds === null) return bad("decorIds");

  const water = doc["water"];
  if (!isRecord(water) || !isInt(water["lowWaterLevel"], 0, 255) || !Array.isArray(water["floodSteps"])) return bad("water");
  const floodSteps: number[] = [];
  for (const step of water["floodSteps"] as unknown[]) {
    if (!isInt(step, 1, 255)) return bad("water.floodSteps");
    floodSteps.push(step);
  }
  const entry = readPoint(doc["entry"], width, height);
  const exit = readPoint(doc["exit"], width, height);
  if (entry === null) return bad("entry");
  if (exit === null) return bad("exit");
  const monument = doc["monument"] === null ? null : readRect(doc["monument"], width, height);
  if (doc["monument"] !== null && monument === null) return bad("monument");
  const river = doc["river"];
  if (!isRecord(river) || !Array.isArray(river["controlPoints"])) return bad("river");
  const side = river["side"];
  if (side !== null && !(typeof side === "string" && (MAP_SIDES as readonly string[]).includes(side))) return bad("river.side");
  const controlPoints: MapPoint[] = [];
  for (const raw of river["controlPoints"] as unknown[]) {
    const p = readControlPoint(raw);
    if (p === null) return bad("river.controlPoints");
    controlPoints.push(p);
  }

  // The layer table: known names only, in file order, each once, required ones present.
  const table = doc["layers"];
  if (!Array.isArray(table) || table.length > MAP_LAYER_NAMES.length) return mapFail("map.corrupt.badLayerTable", "layers");
  const tiles = width * height;
  const rows: { name: MapLayerName; hash: string }[] = [];
  let lastOrder = -1;
  for (const raw of table as unknown[]) {
    if (!isRecord(raw) || typeof raw["name"] !== "string" || typeof raw["hash"] !== "string") {
      return mapFail("map.corrupt.badLayerTable", "entry");
    }
    const order = (MAP_LAYER_NAMES as readonly string[]).indexOf(raw["name"]);
    if (order < 0) return mapFail("map.corrupt.unknownLayer", raw["name"]);
    if (order <= lastOrder) return mapFail("map.corrupt.badLayerTable", `order of ${raw["name"]}`);
    lastOrder = order;
    if (raw["type"] !== "u8" || raw["length"] !== tiles) return mapFail("map.corrupt.badLayerTable", `type or length of ${raw["name"]}`);
    rows.push({ name: MAP_LAYER_NAMES[order] as MapLayerName, hash: raw["hash"] });
  }
  for (const name of REQUIRED_MAP_LAYERS) {
    if (!rows.some((row) => row.name === name)) return mapFail("map.corrupt.badLayerTable", `no ${name} layer`);
  }

  // The content hash covers the table above; check it before the layer bytes are opened.
  const actualHash = hashOfDoc(doc);
  if (actualHash !== hash) return mapFail("map.corrupt.hashMismatch", `map.json says ${hash}, content is ${actualHash}`);
  if (options.expectedHash !== undefined && options.expectedHash !== hash) {
    return mapFail("map.corrupt.frozenHashMismatch", `expected ${options.expectedHash}, map is ${hash}`);
  }

  const container = unpackContainer(layersBytes);
  if (!container.ok) return mapFail("map.corrupt.badLayersFile", `${container.reason}: ${container.detail}`);
  const meta = container.value.meta;
  if (!isRecord(meta) || meta["kind"] !== LAYERS_KIND || meta["mapVersion"] !== version || meta["width"] !== width || meta["height"] !== height) {
    return mapFail("map.corrupt.layerMismatch", "layers.bin belongs to another map or version");
  }
  const sections = container.value.sections;
  for (const section of sections) {
    if (!(MAP_LAYER_NAMES as readonly string[]).includes(section.name)) return mapFail("map.corrupt.unknownLayer", section.name);
  }
  if (sections.length !== rows.length) return mapFail("map.corrupt.layerMismatch", "layer count");
  const data: Partial<Record<MapLayerName, Uint8Array>> = {};
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] as { name: MapLayerName; hash: string };
    const section = sections[i];
    if (section === undefined || section.name !== row.name || !(section.data instanceof Uint8Array) || section.data.length !== tiles) {
      return mapFail("map.corrupt.layerMismatch", `layer ${row.name}`);
    }
    if (layerHash(section.data) !== row.hash) return mapFail("map.corrupt.layerHashMismatch", `layer ${row.name}`);
    data[row.name] = section.data;
  }
  const { height: heightLayer, terrain, fertility, resource } = data;
  if (heightLayer === undefined || terrain === undefined || fertility === undefined || resource === undefined) {
    return mapFail("map.corrupt.layerMismatch", "required layer");
  }
  const map: MapData = {
    id, nameKey, width, height, seed, generator, terrainIds, resourceIds, decorIds,
    water: { lowWaterLevel: water["lowWaterLevel"], floodSteps },
    entry, exit, monument,
    river: { side: side as MapSide | null, controlPoints },
    layers: { height: heightLayer, terrain, fertility, resource, decor: data.decor ?? null },
  };
  const problem = checkMap(map);
  if (problem !== null) return mapFail("map.corrupt.badValue", problem);
  return mapOk({ map, hash });
}
