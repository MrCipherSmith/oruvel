import { describe, expect, it } from "vitest";

import { createSignPointer, type SignPointerPorts } from "./signPointer";

/** A map with a sign of building 7 at (100, 100), its body at (100, 140), and a body without a sign at (300, 140). */
function table() {
  const log: string[] = [];
  const state = { pose: "a", busy: false, person: false };
  const near = (x: number, y: number, ax: number, ay: number, reach: number): boolean => Math.abs(x - ax) <= reach && Math.abs(y - ay) <= reach;
  const ports: SignPointerPorts = {
    signAt: (x, y, reach) => (near(x, y, 100, 100, 10 + reach) ? 7 : -1),
    bodyAt: (x, y) => (near(x, y, 100, 140, 20) ? 7 : near(x, y, 300, 140, 20) ? 8 : -1),
    hasSign: (building) => building === 7,
    personAt: () => state.person,
    light: (building) => void log.push(`light ${String(building)}`),
    show: (pointed) => void log.push(pointed === null ? "hide" : `show ${String(pointed.building)}${pointed.pinned ? " pinned" : ""}`),
    open: (building) => void log.push(`open ${String(building)}`),
    pose: () => state.pose,
    busy: () => state.busy,
    reach: 12,
  };
  const pointer = createSignPointer(ports);
  return { pointer, state, take: () => log.splice(0) };
}

describe("pointing at a sign over a building", () => {
  it("shows the label at the sign and at its building, and nowhere else", () => {
    const { pointer, take } = table();
    expect(pointer.move(100, 100)).toBe(true);
    expect(pointer.onSign).toBe(true);
    expect(take()).toEqual(["light 7", "show 7"]);
    expect(pointer.move(100, 140)).toBe(true);
    expect(pointer.onSign).toBe(false);
    expect(take()).toEqual([]);
    expect(pointer.move(300, 140)).toBe(false);
    expect(take()).toEqual(["light -1", "hide"]);
    expect(pointer.under(100, 100)).toBe(7);
  });

  it("leaves a person before the building their own label", () => {
    const { pointer, state, take } = table();
    state.person = true;
    expect(pointer.move(100, 140)).toBe(false);
    expect(pointer.move(100, 100)).toBe(true);
    expect(take()).toEqual(["light 7", "show 7"]);
  });

  it("keeps the label a finger asked for, opens the panel at the second tap, and lets a tap elsewhere through", () => {
    const { pointer, take } = table();
    // Beside the sign, within a fingertip.
    expect(pointer.tap(118, 100)).toBe(true);
    expect(take()).toEqual(["light 7", "show 7 pinned"]);
    pointer.leave();
    pointer.frame();
    expect(take()).toEqual([]);
    expect(pointer.tap(100, 100)).toBe(true);
    expect(take()).toEqual(["light -1", "hide", "open 7"]);
    expect(pointer.tap(100, 100)).toBe(true);
    take();
    expect(pointer.tap(300, 140)).toBe(false);
    expect(take()).toEqual(["light -1", "hide"]);
    pointer.tap(100, 100);
    take();
    pointer.open();
    expect(take()).toEqual(["light -1", "hide", "open 7"]);
  });

  it("follows the view under a resting mouse, and ends a pinned label when the view moves or a tool is taken", () => {
    const { pointer, state, take } = table();
    pointer.tap(100, 100);
    take();
    state.pose = "b";
    pointer.frame();
    expect(take()).toEqual(["light -1", "hide"]);
    pointer.move(100, 100);
    take();
    state.pose = "c";
    pointer.frame();
    expect(take()).toEqual([]);
    state.busy = true;
    pointer.frame();
    expect(take()).toEqual(["light -1", "hide"]);
  });
});
