import { describe, expect, it } from "vitest";
import { SimInvariantError } from "../kernel/errors";
import { BUILDING_COLUMN_NAMES, addBuilding, buildingWalker, createBuildingStore, removeBuilding, setBuildingWalker } from "./buildings";
import { GEN_MASK, NO_ENTITY, generationOfId, idOfSlot, recountSlots, resolveId, slotOfId } from "./stores";
import { WALKER_COLUMN_NAMES, addWalker, createWalkerStore, removeWalker, walkerOwner } from "./walkers";

describe("struct-of-arrays stores", () => {
  it("keeps entities in typed-array columns, not in objects", () => {
    const store = createBuildingStore(4);
    for (const name of BUILDING_COLUMN_NAMES) expect(ArrayBuffer.isView(store[name])).toBe(true);
    const walkers = createWalkerStore(4);
    for (const name of WALKER_COLUMN_NAMES) expect(ArrayBuffer.isView(walkers[name])).toBe(true);
  });

  it("hands out ascending slots and reuses the lowest free one first", () => {
    const store = createBuildingStore(4);
    const slots = [0, 1, 2, 3, 4, 5].map((n) => addBuilding(store, n, n, n));
    expect(slots).toEqual([0, 1, 2, 3, 4, 5]);
    removeBuilding(store, 4);
    removeBuilding(store, 1);
    removeBuilding(store, 3);
    expect(store.count).toBe(3);
    // Freed in the order 4, 1, 3; reused in the order 1, 3, 4, then a new slot.
    expect(addBuilding(store, 9, 0, 0)).toBe(1);
    expect(addBuilding(store, 9, 0, 0)).toBe(3);
    expect(addBuilding(store, 9, 0, 0)).toBe(4);
    expect(addBuilding(store, 9, 0, 0)).toBe(6);
    expect(store.highWater).toBe(7);
    expect(store.count).toBe(7);
  });

  it("grows every column and keeps the data", () => {
    const store = createBuildingStore(2);
    for (let n = 0; n < 100; n++) addBuilding(store, n, n + 1, n + 2);
    expect(store.capacity).toBeGreaterThanOrEqual(100);
    for (const name of BUILDING_COLUMN_NAMES) expect(store[name].length).toBe(store.capacity);
    expect(store.kind[99]).toBe(99);
    expect(store.x[57]).toBe(58);
    expect(store.y[0]).toBe(2);
  });

  it("raises the generation when a slot is freed, so old ids stop resolving", () => {
    const store = createBuildingStore(4);
    const slot = addBuilding(store, 1, 5, 6);
    const oldId = idOfSlot(store, slot);
    expect(resolveId(store, oldId)).toBe(slot);
    removeBuilding(store, slot);
    expect(resolveId(store, oldId)).toBe(-1);
    const again = addBuilding(store, 2, 7, 8);
    expect(again).toBe(slot);
    const newId = idOfSlot(store, again);
    expect(newId).not.toBe(oldId);
    expect(slotOfId(newId)).toBe(slot);
    expect(generationOfId(newId)).toBe(generationOfId(oldId) + 1);
    expect(resolveId(store, oldId)).toBe(-1);
    expect(resolveId(store, newId)).toBe(slot);
    expect(resolveId(store, NO_ENTITY)).toBe(-1);
  });

  it("zeroes a freed slot so a reused slot starts clean", () => {
    const store = createBuildingStore(4);
    const slot = addBuilding(store, 3, 10, 11);
    store.timer[slot] = 77;
    setBuildingWalker(store, slot, 12345);
    removeBuilding(store, slot);
    for (const name of BUILDING_COLUMN_NAMES) {
      if (name !== "gen") expect(store[name][slot]).toBe(0);
    }
    const again = addBuilding(store, 3, 10, 11);
    expect(store.timer[again]).toBe(0);
    expect(buildingWalker(store, again)).toBe(NO_ENTITY);
  });

  it("keeps ids, and ids plus one, positive when the generation wraps", () => {
    const store = createWalkerStore(1);
    let id = 0;
    for (let n = 0; n <= GEN_MASK + 1; n++) {
      const slot = addWalker(store, 0, NO_ENTITY, 0, 1);
      id = idOfSlot(store, slot);
      expect(id).toBeGreaterThanOrEqual(0);
      removeWalker(store, slot);
    }
    expect(generationOfId(id)).toBe(0); // wrapped once
    expect(((GEN_MASK << 16) | 0xffff) + 1).toBeLessThanOrEqual(0x7fffffff);
  });

  it("stores owner links so that an empty slot means no owner", () => {
    const store = createWalkerStore(4);
    const slot = addWalker(store, 0, 42, 100, 30);
    expect(walkerOwner(store, slot)).toBe(42);
    expect(store.fromTile[slot]).toBe(100);
    expect(store.toTile[slot]).toBe(100);
    expect(store.stepsLeft[slot]).toBe(30);
    const free = addWalker(store, 0, NO_ENTITY, 0, 1);
    expect(walkerOwner(store, free)).toBe(NO_ENTITY);
  });

  it("refuses to free a slot that is not alive", () => {
    const store = createBuildingStore(4);
    expect(() => removeBuilding(store, 0)).toThrow(SimInvariantError);
    const slot = addBuilding(store, 0, 0, 0);
    removeBuilding(store, slot);
    expect(() => removeBuilding(store, slot)).toThrow(SimInvariantError);
  });

  it("rebuilds the derived counters from the alive column", () => {
    const store = createBuildingStore(8);
    for (let n = 0; n < 6; n++) addBuilding(store, n, 0, 0);
    removeBuilding(store, 2);
    removeBuilding(store, 0);
    store.count = 0;
    store.firstFree = 99;
    recountSlots(store);
    expect(store.count).toBe(4);
    expect(store.firstFree).toBe(0);
    expect(addBuilding(store, 0, 0, 0)).toBe(0);
    expect(addBuilding(store, 0, 0, 0)).toBe(2);
  });
});
