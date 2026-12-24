// The whole chain without a renderer or a page: pointer and key descriptions go into the
// router, the tools turn them into commands, the loop applies them, the bridge reports.
import type { MissionSpec } from "@rc/content";
import type { UiSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createGameLoop } from "../loop/gameLoop";
import { createSimBridge } from "../loop/simBridge";
import { content, fakeClock, manualFrames, openLand, testSim } from "../loop/testSupport";
import { createSimTools } from "../tools/simPorts";
import { hotkeyCaps } from "./hotkeys";
import { createInputRouter, type KeyInput, type PointerInput } from "./router";
import { createShellPort } from "./shellPort";
import type { ViewPort } from "./viewPort";

/** The fake view shows one tile per 20 pixels, with tile 0,0 at the window's corner. */
const TILE_PX = 20;

function setup() {
  const sim = testSim(openLand(24, 16));
  const clock = fakeClock();
  const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs, paused: true });
  const bridge = createSimBridge({ sim, content, mission: content.missions[0] as MissionSpec, loop, clock, hotkeys: hotkeyCaps(true) });
  let sample = null as UiSample | null;
  bridge.subscribe((next) => (sample = next));
  const camera: string[] = [];
  const view: ViewPort = {
    panByPixels: (dx, dy) => void camera.push(`pan ${dx},${dy}`),
    setPanVelocity: (right, up) => void camera.push(`velocity ${right},${up}`),
    zoomStep: (direction) => void camera.push(`zoom ${direction}`),
    rotateStep: (direction) => void camera.push(`rotate ${direction}`),
    pickTile: (x, y) => ({ x: Math.floor(x / TILE_PX), y: Math.floor(y / TILE_PX) }),
    camera: () => ({ centreX: 0, centreY: 0, zoomStep: 1, heading: 0 }),
    setCamera: () => undefined,
  };
  // The interface's own state, as far as the router asks for it.
  const ui = { tray: null as number | null, menu: 0 };
  const roads = sample?.build?.categories.findIndex((category) => category.id === "roads") ?? -1;
  const tools = createSimTools({ view: sim.view, content, loop, bridge, pointer: () => router.pointer });
  const shell = createShellPort({
    ui: {
      toggleCategoryAt: (index) => void (ui.tray = ui.tray === index ? null : index),
      chooseCardAt(slot) {
        const entry = sample?.build?.categories[ui.tray ?? -1]?.entries[slot];
        if (entry === undefined) return false;
        bridge.chooseTool?.(entry.choice);
        ui.tray = null;
        return true;
      },
      closeTopLayer() {
        if (sample?.confirm != null) {
          bridge.answerConfirm?.(false);
          return true;
        }
        if (ui.tray === null) return false;
        ui.tray = null;
        return true;
      },
      openCategory: () => ui.tray,
      modalOpen: () => sample?.confirm != null,
    },
    time: loop,
    undo: () => tools.controller.undo(),
    openMenu: () => void (ui.menu += 1),
  });
  const router = createInputRouter({ view, tools: tools.controller, shell, now: () => clock.now(), settings: () => ({ scrollGesture: "zoom", edgeScroll: false, panPace: "usual" }) });
  const pointer = (tileX: number, tileY: number, more: Partial<PointerInput> = {}): PointerInput =>
    ({ pointerId: 1, kind: "mouse", button: 0, x: tileX * TILE_PX + 5, y: tileY * TILE_PX + 5, onMap: true, shift: false, alt: false, ...more });
  const key = (code: string, more: Partial<KeyInput> = {}): KeyInput => ({ code, repeat: false, shift: false, alt: false, ctrl: false, meta: false, focus: "none", ...more });
  const road = (x: number, y: number): number => sim.view.grid.layers.road[y * sim.view.grid.width + x] ?? 0;
  return { sim, loop, router, ui, camera, roads, pointer, key, road, tools: tools.controller, sample: (): UiSample => sample as UiSample };
}

describe("from the keyboard and the pointer to the town", () => {
  it("chooses the road by category key and card letter, drags it, and lays it", () => {
    const { router, roads, pointer, key, road, tools, sample, ui } = setup();
    expect(sample().build?.categories[roads]?.hotkey).toBe(String(roads + 1));
    expect(sample().build?.categories[roads]?.entries[0]?.hotkey).toBe("F");
    router.keyDown(key(`Digit${roads + 1}`));
    expect(ui.tray).toBe(roads);
    router.keyDown(key("KeyF"));
    expect(tools.tool).toEqual({ kind: "road", id: sample().build?.categories[roads]?.entries[0]?.choice.id });
    expect(sample().tool?.choice.kind).toBe("road");

    expect(router.pointerDown(pointer(2, 2)).capture).toBe("take");
    router.pointerMove(pointer(6, 2));
    router.pointerMove(pointer(6, 4, { alt: true }));
    expect(router.pointerUp(pointer(6, 4, { alt: true })).capture).toBe("release");
    // Alt flipped the bend: down first, then across.
    expect([road(2, 2), road(2, 3), road(2, 4), road(4, 4), road(6, 4), road(6, 2)]).toEqual([1, 1, 1, 1, 1, 0]);
    expect(tools.tool.kind).toBe("road");
    expect(sample().tool?.choice.kind).toBe("road");
  });

  it("keeps the tool after placing, cancels it with Escape, and then Escape opens the menu", () => {
    const { router, roads, pointer, key, road, tools, ui } = setup();
    router.keyDown(key(`Digit${roads + 1}`));
    router.keyDown(key("KeyF"));
    router.pointerDown(pointer(1, 1));
    router.pointerMove(pointer(3, 1));
    router.pointerUp(pointer(3, 1));
    expect(road(3, 1)).toBe(1);
    expect(tools.tool.kind).toBe("road");
    router.keyDown(key("Escape"));
    expect(tools.tool.kind).toBe("inspect");
    router.keyDown(key("Escape"));
    expect(ui.menu).toBe(1);
  });

  it("shows the core's refusal where the pointer is", () => {
    const { router, loop, roads, pointer, key, sample } = setup();
    loop.enqueue({ kind: "placeBuilding", building: "well", x: 4, y: 1 });
    router.keyDown(key(`Digit${roads + 1}`));
    router.keyDown(key("KeyF"));
    router.pointerDown(pointer(1, 1));
    router.pointerMove(pointer(6, 1));
    router.pointerUp(pointer(6, 1));
    expect(sample().refusal).toMatchObject({ reasonKey: "reject.road.occupied", x: 6 * TILE_PX + 5, y: TILE_PX + 5 });
  });

  it("moves the camera and the clock from the keyboard while no tool is in hand", () => {
    const { router, loop, key, camera, pointer, sample } = setup();
    router.keyDown(key("KeyD"));
    router.keyUp(key("KeyD"));
    router.keyDown(key("KeyE"));
    router.keyDown(key("Equal"));
    router.pointerDown(pointer(5, 5));
    router.pointerMove(pointer(7, 5));
    router.pointerUp(pointer(7, 5));
    expect(camera).toEqual(["velocity 1,0", "velocity 0,0", "rotate 1", "zoom 1", `pan ${-2 * TILE_PX},0`]);
    expect(loop.paused).toBe(true);
    // The pause is taken when the bar is let go: held, it lets the left button drag the view.
    router.keyDown(key("Space"));
    expect(loop.paused).toBe(true);
    router.keyUp(key("Space"));
    router.keyDown(key("KeyC"));
    expect(loop.paused).toBe(false);
    expect(loop.speed).toBe(4);
    expect(sample().speed).toBe(4);
    // A click on the map selects the tile.
    router.pointerDown(pointer(5, 5));
    router.pointerUp(pointer(5, 5));
    expect(sample().selection).toEqual({ kind: "tile", x: 5, y: 5 });
  });
});
