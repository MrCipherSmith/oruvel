import { readFileSync } from "node:fs";
import { packContainer, unpackContainer } from "@rc/save";
import { describe, expect, it } from "vitest";
import { decodeMap, encodeMap, mapHash } from "./codec";
import { generateMap } from "./generator/generate";
import { MAP_LAYER_NAMES, TERRAIN_IDS, toMapDoc } from "./model";
import type { MapData } from "./model";
import { SMALL_PARAMS, copyMap, handMap } from "./test-support";

function encoded(map: MapData): { json: string; layers: Uint8Array; hash: string } {
  const result = encodeMap(map);
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

/** `map.json` with one change, and its `hash` left as it was. */
function editJson(json: string, change: (doc: Record<string, unknown>) => void): string {
  const doc = JSON.parse(json) as Record<string, unknown>;
  change(doc);
  return JSON.stringify(doc);
}

describe("map codec", () => {
  it("round-trips a hand-written map: every field and every layer", () => {
    const map = handMap();
    const files = encoded(map);
    const back = decodeMap(files.json, files.layers);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.value.map).toEqual(map);
    expect(back.value.hash).toBe(files.hash);
    // Writing what was read gives the same two files, byte for byte.
    const again = encoded(back.value.map);
    expect(again.json).toBe(files.json);
    expect(again.layers).toEqual(files.layers);
  });

  it("round-trips a generated map with the optional decor layer", () => {
    const { map } = generateMap({ id: "small", nameKey: "map.small.name", seed: 77, params: SMALL_PARAMS });
    expect(map.layers.decor).not.toBeNull();
    const files = encoded(map);
    const back = decodeMap(files.json, files.layers, { expectedHash: files.hash });
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.value.map).toEqual(map);
    const table = (JSON.parse(files.json) as { layers: { name: string }[] }).layers.map((row) => row.name);
    expect(table).toEqual([...MAP_LAYER_NAMES]);
  });

  it("writes map.json with a version, a layer table and a hash, and layers.bin as a save container", () => {
    const files = encoded(handMap());
    const doc = JSON.parse(files.json) as Record<string, unknown>;
    expect(doc["format"]).toBe("rc-map");
    expect(doc["mapVersion"]).toBe(1);
    expect(doc["hash"]).toBe(files.hash);
    expect(files.hash).toMatch(/^[0-9a-f]{8}$/);
    expect(doc["layers"]).toEqual([
      expect.objectContaining({ name: "height", type: "u8", length: 1024 }),
      expect.objectContaining({ name: "terrain", type: "u8", length: 1024 }),
      expect.objectContaining({ name: "fertility", type: "u8", length: 1024 }),
      expect.objectContaining({ name: "resource", type: "u8", length: 1024 }),
    ]);
    const container = unpackContainer(files.layers);
    expect(container.ok).toBe(true);
    if (container.ok) expect(container.value.sections.map((s) => s.name)).toEqual(["height", "terrain", "fertility", "resource"]);
  });

  it("gives a different hash when one tile or one metadata field changes", () => {
    const map = handMap();
    const base = mapHash(map);
    const tile = copyMap(map);
    tile.layers.fertility[5] = 1;
    const moved = { ...map, exit: { x: 25, y: 31 } };
    expect(base.ok && mapHash(tile).ok && mapHash(moved).ok).toBe(true);
    expect(mapHash(tile)).not.toEqual(base);
    expect(mapHash(moved)).not.toEqual(base);
    expect(mapHash(handMap())).toEqual(base);
  });

  it("refuses layers.bin with a flipped byte", () => {
    const files = encoded(handMap());
    const damaged = files.layers.slice();
    damaged[damaged.length - 40] = (damaged[damaged.length - 40] as number) ^ 1;
    const result = decodeMap(files.json, damaged);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("map.corrupt.badLayersFile");
  });

  it("refuses layers that are well-formed but are not the ones map.json describes", () => {
    const files = encoded(handMap());
    const other = copyMap(handMap());
    other.layers.terrain[100] = 3;
    const result = decodeMap(files.json, encoded(other).layers);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("map.corrupt.layerHashMismatch");
  });

  it("refuses map.json whose content no longer matches its hash", () => {
    const files = encoded(handMap());
    const edited = editJson(files.json, (doc) => {
      doc["seed"] = 5;
    });
    const result = decodeMap(edited, files.layers);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("map.corrupt.hashMismatch");
  });

  it("refuses a map whose hash is not the one a mission recorded", () => {
    const files = encoded(handMap());
    expect(decodeMap(files.json, files.layers, { expectedHash: files.hash }).ok).toBe(true);
    const result = decodeMap(files.json, files.layers, { expectedHash: "00000000" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("map.corrupt.frozenHashMismatch");
  });

  it("never accepts a flood layer, in the table or in the file (MAP-M2)", () => {
    const map = handMap();
    const files = encoded(map);
    const inTable = editJson(files.json, (doc) => {
      (doc["layers"] as unknown[]).push({ name: "flood", type: "u8", length: 1024, hash: "00000000" });
    });
    const tableResult = decodeMap(inTable, files.layers);
    expect(tableResult.ok).toBe(false);
    if (!tableResult.ok) expect(tableResult.reason).toBe("map.corrupt.unknownLayer");

    const packed = packContainer(
      { kind: "maplayers", mapVersion: 1, width: map.width, height: map.height },
      [
        { name: "height", data: map.layers.height }, { name: "terrain", data: map.layers.terrain },
        { name: "fertility", data: map.layers.fertility }, { name: "resource", data: map.layers.resource },
        { name: "flood", data: new Uint8Array(map.width * map.height) },
      ],
    );
    expect(packed.ok).toBe(true);
    if (!packed.ok) return;
    const fileResult = decodeMap(files.json, packed.value);
    expect(fileResult.ok).toBe(false);
    if (!fileResult.ok) expect(fileResult.reason).toBe("map.corrupt.unknownLayer");
  });

  it("refuses other formats and versions with a reason, and never throws on rubbish", () => {
    const files = encoded(handMap());
    const reasonOf = (json: string, layers: Uint8Array = files.layers): string => {
      const result = decodeMap(json, layers);
      return result.ok ? "ok" : result.reason;
    };
    expect(reasonOf("{ not json")).toBe("map.corrupt.badJson");
    expect(reasonOf("[1,2,3]")).toBe("map.corrupt.badJson");
    expect(reasonOf(editJson(files.json, (doc) => { doc["format"] = "something-else"; }))).toBe("map.unsupported.format");
    expect(reasonOf(editJson(files.json, (doc) => { doc["mapVersion"] = 2; }))).toBe("map.unsupported.versionTooNew");
    expect(reasonOf(editJson(files.json, (doc) => { doc["mapVersion"] = 0; }))).toBe("map.unsupported.versionTooOld");
    expect(reasonOf(editJson(files.json, (doc) => { doc["width"] = 100000; }))).toBe("map.corrupt.badField");
    expect(reasonOf(editJson(files.json, (doc) => { doc["layers"] = []; }))).toBe("map.corrupt.badLayerTable");
    expect(reasonOf(files.json, new Uint8Array(3))).toBe("map.corrupt.badLayersFile");
    expect(reasonOf(files.json, new Uint8Array(0))).toBe("map.corrupt.badLayersFile");
  });

  it("refuses to write a map whose tiles point outside its id tables", () => {
    const map = copyMap(handMap());
    map.layers.resource[0] = 9;
    const result = encodeMap(map);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("map.unsupported.notEncodable");
  });

  it("uses the terrain ids of the content package, and hands the simulation its part of a map", () => {
    const file = new URL("../../content/data/terrain.json", import.meta.url);
    const content = JSON.parse(readFileSync(file, "utf8")) as { kinds: { id: string }[] };
    expect([...TERRAIN_IDS]).toEqual(content.kinds.map((kind) => kind.id));
    const map = handMap();
    const doc = toMapDoc(map);
    expect(doc.terrainIds).toEqual(map.terrainIds);
    expect(doc.layers.terrain).toBe(map.layers.terrain);
    expect(doc.layers.height).toBe(map.layers.height);
  });
});
