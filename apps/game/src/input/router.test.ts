// The input router's fixed order and what it sends to the view, the tools and the shell.
import { describe, expect, it } from "vitest";

import type { ShellAction } from "./hotkeys";
import { createInputRouter, type GestureMods, type KeyInput, type PointerInput, type ShellPort, type ToolInput, type WheelInput } from "./router";
import { INPUT_TUNABLES, type InputSettings } from "./tunables";
import type { CameraPose, Tile, ViewPort } from "./viewPort";

/** The fake view maps 10 screen pixels to one tile, so picks are easy to read. */
const TILE_PX = 10;

function setup() {
  const calls: string[] = [];
  const log = (text: string): void => {
    calls.push(text);
  };
  let now = 0;
  /** `shiftPx`: how far the view has been moved to the right under the pointer, in pixels. */
  const state = { inHand: false, modal: false, tray: false, topLayers: 0, toolCancels: true, shiftPx: 0 };
  const settings: { current: InputSettings } = { current: { scrollGesture: "zoom" } };
  const show = (tile: Tile | null): string => (tile === null ? "none" : `${tile.x},${tile.y}`);
  const flags = (mods: GestureMods): string => (mods.flipBend ? "F" : "");
  const view: ViewPort = {
    panByPixels: (dx, dy) => log(`pan ${dx},${dy}`),
    setPanVelocity: (right, up) => log(`velocity ${right},${up}`),
    zoomStep: (direction, x, y) => log(`zoom ${direction}${x === undefined ? "" : ` at ${x},${y}`}`),
    rotateStep: (direction) => log(`rotate ${direction}`),
    pickTile: (x, y) => (x < 0 || y < 0 ? null : { x: Math.floor((x + state.shiftPx) / TILE_PX), y: Math.floor(y / TILE_PX) }),
    camera: (): CameraPose => ({ centreX: 0, centreY: 0, zoomStep: 1, heading: 0 }),
    setCamera: () => undefined,
  };
  const tools: ToolInput = {
    get inHand() {
      return state.inHand;
    },
    hover: (tile, mods) => log(`hover ${show(tile)}${flags(mods)}`),
    press: (tile, mods) => log(`press ${show(tile)}${flags(mods)}`),
    drag: (tile, mods) => log(`drag ${show(tile)}${flags(mods)}`),
    release: (tile, mods) => log(`release ${show(tile)}${flags(mods)}`),
    abort: () => log("abort"),
    click: (tile) => log(`click ${show(tile)}`),
    modifiers: (mods) => log(`mods ${flags(mods)}`),
    cancel: () => {
      log("tool cancel");
      const had = state.inHand && state.toolCancels;
      state.inHand = false;
      return had;
    },
    confirm: () => log("tool confirm"),
    rotate: () => log("tool rotate"),
  };
  const shell: ShellPort = {
    modalOpen: () => state.modal,
    trayOpen: () => state.tray,
    closeTopLayer: () => {
      if (state.topLayers === 0) return false;
      state.topLayers -= 1;
      log("close layer");
      return true;
    },
    openMenu: () => log("menu"),
    run: (action: ShellAction, phase) => log(`shell ${JSON.stringify(action)} ${phase}`),
  };
  const router = createInputRouter({ view, tools, shell, now: () => now, settings: () => settings.current });
  const take = (): string[] => calls.splice(0, calls.length);
  const pointer = (x: number, y: number, more: Partial<PointerInput> = {}): PointerInput => ({ pointerId: 1, kind: "mouse", button: 0, x, y, onMap: true, shift: false, alt: false, ...more });
  const key = (code: string, more: Partial<KeyInput> = {}): KeyInput => ({ code, repeat: false, shift: false, alt: false, ctrl: false, meta: false, focus: "none", ...more });
  const wheel = (deltaY: number, more: Partial<WheelInput> = {}): WheelInput => ({ x: 400, y: 300, deltaX: 0, deltaY, deltaMode: 0, ctrl: false, over: "map", ...more });
  return {
    router, state, settings, take, pointer, key, wheel,
    advance: (ms: number): void => {
      now += ms;
    },
  };
}

describe("input router: pointer", () => {
  it("gives a left drag on the map to the tool in hand, captures the pointer, and goes on over panels (FR-UI-01)", () => {
    const { router, state, take, pointer } = setup();
    state.inHand = true;
    expect(router.pointerDown(pointer(25, 35))).toEqual({ consumed: true, capture: "take" });
    expect(router.dragKind).toBe("tool");
    router.pointerMove(pointer(65, 35, { button: -1 }));
    // The pointer is now over a panel: the drag is still the tool's, and it still ends at the last tile of the map.
    router.pointerMove(pointer(95, 85, { button: -1, onMap: false }));
    expect(router.dragKind).toBe("tool");
    router.pointerMove(pointer(75, 45, { button: -1 }));
    expect(router.pointerUp(pointer(75, 45))).toEqual({ consumed: true, capture: "release" });
    expect(take()).toEqual(["press 2,3", "drag 6,3", "drag 7,4", "release 7,4"]);
    expect(router.dragKind).toBeNull();
  });

  it("gives a drag up when it is let go over a panel or outside the window: nothing is built where nobody looks (D-8)", () => {
    const { router, state, take, pointer } = setup();
    state.inHand = true;
    router.pointerDown(pointer(25, 35));
    router.pointerMove(pointer(65, 35, { button: -1 }));
    router.pointerMove(pointer(95, 85, { button: -1, onMap: false }));
    expect(router.pointerUp(pointer(95, 85, { onMap: false }))).toEqual({ consumed: true, capture: "release" });
    expect(take()).toEqual(["press 2,3", "drag 6,3", "abort"]);
    // Outside the window, to the left of it.
    router.pointerDown(pointer(25, 35));
    router.pointerMove(pointer(-80, 35, { button: -1, onMap: false }));
    router.pointerUp(pointer(-80, 35, { onMap: false }));
    expect(take()).toEqual(["press 2,3", "abort"]);
    expect(state.inHand).toBe(true);
  });

  it("gives a tool's drag up at a right or a middle button, and builds nothing at the release (D-3)", () => {
    for (const button of [2, 1]) {
      const { router, state, take, pointer } = setup();
      state.inHand = true;
      router.pointerDown(pointer(25, 35));
      router.pointerMove(pointer(65, 35, { button: -1 }));
      // A browser reports the second button of a mouse as a move that names the button.
      expect(router.pointerMove(pointer(65, 35, { button }))).toEqual({ consumed: true, capture: "release" });
      expect(router.dragKind).toBeNull();
      // The hand moves on and lets go: the ghost follows, nothing is placed, the tool stays.
      router.pointerMove(pointer(95, 35, { button: -1 }));
      router.pointerMove(pointer(95, 35, { button }));
      expect(router.pointerUp(pointer(95, 35))).toEqual({ consumed: false, capture: null });
      expect(take()).toEqual(["press 2,3", "drag 6,3", "abort", "hover 9,3", "hover 9,3"]);
      expect(state.inHand).toBe(true);
    }
    // Where the second button arrives as a press of its own, the same holds.
    const { router, state, take, pointer } = setup();
    state.inHand = true;
    router.pointerDown(pointer(25, 35));
    expect(router.pointerDown(pointer(25, 35, { button: 2 }))).toEqual({ consumed: true, capture: "release" });
    router.pointerUp(pointer(25, 35, { button: 2 }));
    router.pointerUp(pointer(25, 35));
    expect(take()).toEqual(["press 2,3", "abort"]);
  });

  it("leaves a press on a panel to the panel", () => {
    const { router, state, take, pointer } = setup();
    state.inHand = true;
    expect(router.pointerDown(pointer(25, 35, { onMap: false }))).toEqual({ consumed: false, capture: null });
    expect(router.pointerUp(pointer(25, 35, { onMap: false }))).toEqual({ consumed: false, capture: null });
    expect(take()).toEqual([]);
  });

  it("with the inspect tool: a click selects, a drag moves the view", () => {
    const { router, take, pointer } = setup();
    router.pointerDown(pointer(100, 100));
    router.pointerMove(pointer(102, 101)); // a hand is never perfectly still
    router.pointerUp(pointer(102, 101));
    expect(take()).toEqual(["click 10,10"]);

    router.pointerDown(pointer(100, 100));
    router.pointerMove(pointer(130, 90));
    router.pointerMove(pointer(140, 90));
    expect(router.dragKind).toBe("pan");
    router.pointerUp(pointer(140, 90));
    // The ground follows the pointer, so the view moves the other way.
    expect(take()).toEqual(["pan -30,10", "pan -10,0"]);
  });

  it("right button: a drag moves the view, a click cancels the tool or closes the top panel", () => {
    const { router, state, take, pointer } = setup();
    state.inHand = true;
    router.pointerDown(pointer(100, 100, { button: 2 }));
    router.pointerMove(pointer(100, 160, { button: 2 }));
    router.pointerUp(pointer(100, 160, { button: 2 }));
    expect(take()).toEqual(["pan 0,-60"]);
    expect(state.inHand).toBe(true);

    state.topLayers = 1;
    router.pointerDown(pointer(100, 100, { button: 2 }));
    router.pointerUp(pointer(100, 100, { button: 2 }));
    expect(take()).toEqual(["close layer"]);
    router.pointerDown(pointer(100, 100, { button: 2 }));
    router.pointerUp(pointer(100, 100, { button: 2 }));
    expect(take()).toEqual(["tool cancel"]);
    expect(state.inHand).toBe(false);
  });

  it("holds the lens wheel open while the middle button is down", () => {
    const { router, take, pointer } = setup();
    router.pointerDown(pointer(50, 50, { button: 1 }));
    router.pointerUp(pointer(50, 50, { button: 1 }));
    expect(take()).toEqual(['shell {"kind":"lensHold"} down', 'shell {"kind":"lensHold"} up']);
  });

  it("lets the ghost follow the pointer, and takes it away over panels", () => {
    const { router, take, pointer } = setup();
    router.pointerMove(pointer(55, 15));
    router.pointerMove(pointer(55, 15, { onMap: false }));
    expect(take()).toEqual(["hover 5,1", "hover none"]);
    expect(router.pointer).toEqual({ x: 55, y: 15 });
  });

  it("keeps one drag at a time and ends it cleanly when the browser takes the pointer away", () => {
    const { router, state, take, pointer } = setup();
    state.inHand = true;
    router.pointerDown(pointer(10, 10));
    expect(router.pointerDown(pointer(90, 90, { pointerId: 2 }))).toEqual({ consumed: true, capture: null });
    router.pointerMove(pointer(90, 90, { pointerId: 2 }));
    expect(router.pointerUp(pointer(90, 90, { pointerId: 2 }))).toEqual({ consumed: true, capture: null });
    expect(router.pointerCancel({ pointerId: 1 })).toEqual({ consumed: true, capture: "release" });
    expect(take()).toEqual(["press 1,1", "abort"]);
  });

  it("passes the gesture modifiers: Alt flips the bend, Shift says nothing", () => {
    const { router, state, take, pointer, key } = setup();
    state.inHand = true;
    router.pointerDown(pointer(10, 10, { shift: true }));
    router.pointerMove(pointer(50, 30, { shift: true, alt: true }));
    // Alt is let go while the pointer rests: the tool hears it at once.
    expect(router.keyUp(key("AltLeft", { shift: true }))).toBe(false);
    router.pointerUp(pointer(50, 30, { shift: true }));
    expect(take()).toEqual(["press 1,1", "drag 5,3F", "mods ", "release 5,3"]);
  });

  it("gives a modal layer everything: no tool, no camera", () => {
    const { router, state, take, pointer, wheel, key } = setup();
    state.inHand = true;
    state.modal = true;
    state.topLayers = 1;
    expect(router.pointerDown(pointer(10, 10))).toEqual({ consumed: true, capture: null });
    router.pointerMove(pointer(20, 20));
    expect(router.wheel(wheel(-200))).toBe(true);
    expect(router.keyDown(key("Space"))).toBe(false);
    expect(router.keyDown(key("KeyW"))).toBe(false);
    expect(take()).toEqual([]);
    // Escape answers the dialog and nothing else.
    expect(router.keyDown(key("Escape"))).toBe(true);
    expect(take()).toEqual(["close layer"]);
  });
});

describe("input router: wheel (FR-UI-16)", () => {
  const NOTCH = INPUT_TUNABLES.zoomStepDelta * 2;

  it("zooms on the wheel with the setting 'zoom', centred on the pointer", () => {
    const { router, take, wheel } = setup();
    expect(router.wheel(wheel(-NOTCH))).toBe(true);
    expect(take()).toEqual(["zoom 1 at 400,300"]);
  });

  it("moves the view on the wheel with the setting 'move view'", () => {
    const { router, settings, take, wheel } = setup();
    settings.current = { scrollGesture: "pan" };
    router.wheel(wheel(30, { deltaX: -12 }));
    router.wheel(wheel(2, { deltaMode: 1 }));
    expect(take()).toEqual(["pan -12,30", `pan 0,${2 * INPUT_TUNABLES.wheelLinePx}`]);
  });

  it("always zooms on a pinch (a wheel event with the control flag), in both settings", () => {
    for (const scrollGesture of ["zoom", "pan"] as const) {
      const { router, settings, take, wheel, advance } = setup();
      settings.current = { scrollGesture };
      // A pinch arrives as many small deltas.
      for (let i = 0; i < 6; i++) {
        router.wheel(wheel(-4, { ctrl: true }));
        advance(16);
      }
      expect(take(), scrollGesture).toEqual(["zoom 1 at 400,300"]);
      // Also over a panel: the page itself must never zoom.
      advance(1000);
      expect(router.wheel(wheel(40, { ctrl: true, over: "scrollable" }))).toBe(true);
      expect(take(), scrollGesture).toEqual(["zoom -1 at 400,300"]);
    }
  });

  it("moves one zoom step for one flick with inertia", () => {
    const { router, take, wheel, advance } = setup();
    for (let delta = -80; Math.abs(delta) >= 1; delta *= 0.93) {
      router.wheel(wheel(delta));
      advance(16);
    }
    expect(take()).toEqual(["zoom 1 at 400,300"]);
  });

  it("leaves a scroll over a scrolling panel to the panel", () => {
    const { router, take, wheel } = setup();
    expect(router.wheel(wheel(-NOTCH, { over: "scrollable" }))).toBe(false);
    expect(take()).toEqual([]);
    // Elsewhere, also over a panel that cannot scroll, the setting decides.
    expect(router.wheel(wheel(-NOTCH, { over: "panel" }))).toBe(true);
    expect(take()).toEqual(["zoom 1 at 400,300"]);
  });
});

describe("input router: keys (FR-UI-02)", () => {
  it("is off while a text field has the focus", () => {
    const { router, take, key } = setup();
    for (const code of ["Space", "KeyW", "KeyZ", "Escape", "Digit1"]) {
      expect(router.keyDown(key(code, { focus: "text" })), code).toBe(false);
    }
    expect(take()).toEqual([]);
  });

  it("leaves Space and Enter to a focused button, and still takes the other keys", () => {
    const { router, state, take, key } = setup();
    state.inHand = true;
    expect(router.keyDown(key("Space", { focus: "control" }))).toBe(false);
    expect(router.keyDown(key("Enter", { focus: "control" }))).toBe(false);
    expect(router.keyDown(key("KeyX", { focus: "control" }))).toBe(true);
    expect(take()).toEqual(['shell {"kind":"speed","speed":2} down']);
  });

  it("pans while W A S D or the arrows are held, and stops when they are let go", () => {
    const { router, take, key } = setup();
    router.keyDown(key("KeyW"));
    router.keyDown(key("KeyW", { repeat: true }));
    router.keyDown(key("KeyD"));
    router.keyDown(key("ArrowUp"));
    router.keyUp(key("KeyW"));
    router.keyUp(key("ArrowUp"));
    router.keyUp(key("KeyD"));
    expect(take()).toEqual(["velocity 0,1", "velocity 1,1", "velocity 1,1", "velocity 1,1", "velocity 1,0", "velocity 0,0"]);
  });

  it("stops panning and ends gestures when the window loses the focus", () => {
    const { router, state, take, key, pointer } = setup();
    state.inHand = true;
    router.keyDown(key("KeyA"));
    router.keyDown(key("KeyL"));
    router.pointerDown(pointer(10, 10));
    take();
    router.blur();
    expect(take()).toEqual(["velocity 0,0", 'shell {"kind":"lensHold"} up', "abort"]);
    expect(router.dragKind).toBeNull();
  });

  it("zooms and rotates the view from the keyboard", () => {
    const { router, take, key } = setup();
    for (const code of ["Minus", "Equal", "KeyQ", "KeyE"]) router.keyDown(key(code));
    expect(take()).toEqual(["zoom -1", "zoom 1", "rotate -1", "rotate 1"]);
  });

  it("sends pause, speeds, categories, panels, undo and quick save to the shell", () => {
    const { router, take, key } = setup();
    router.keyDown(key("Space"));
    router.keyDown(key("KeyC"));
    router.keyDown(key("Digit3"));
    router.keyDown(key("KeyG"));
    router.keyDown(key("KeyZ", { meta: true }));
    router.keyDown(key("KeyS", { ctrl: true }));
    router.keyDown(key("KeyP", { shift: true }));
    expect(take()).toEqual([
      'shell {"kind":"pause"} down', 'shell {"kind":"speed","speed":4} down', 'shell {"kind":"category","index":2} down',
      'shell {"kind":"open","panel":"council"} down', 'shell {"kind":"undo"} down', 'shell {"kind":"quickSave"} down',
      'shell {"kind":"problem","direction":-1} down',
    ]);
  });

  it("sends the quick load to the shell with its modifier, and leaves the lens wheel to the plain letter", () => {
    const { router, take, key } = setup();
    router.keyDown(key("KeyL", { ctrl: true }));
    expect(take()).toEqual(['shell {"kind":"quickLoad"} down']);
    router.keyDown(key("KeyL"));
    expect(take()).toEqual(['shell {"kind":"lensHold"} down']);
  });

  it("makes the card letters live only while a tray is open, and the tool keys only with a tool in hand", () => {
    const { router, state, take, key } = setup();
    expect(router.keyDown(key("KeyF"))).toBe(false);
    expect(router.keyDown(key("KeyR"))).toBe(false);
    expect(router.keyDown(key("Enter"))).toBe(false);
    state.tray = true;
    expect(router.keyDown(key("KeyV"))).toBe(true);
    state.inHand = true;
    router.keyDown(key("KeyR"));
    router.keyDown(key("Enter"));
    expect(take()).toEqual(['shell {"kind":"card","slot":1} down', "tool rotate", "tool confirm"]);
  });

  it("Escape closes the top layer, then cancels the tool, then opens the menu", () => {
    const { router, state, take, key } = setup();
    state.topLayers = 2;
    state.inHand = true;
    for (let i = 0; i < 4; i++) router.keyDown(key("Escape"));
    expect(take()).toEqual(["close layer", "close layer", "tool cancel", "tool cancel", "menu"]);
  });

  it("gives a tool's drag up at a view turn, a pause or any other key that is not the view's or the tool's (D-3)", () => {
    for (const [code, did] of [["KeyQ", "rotate -1"], ["Space", 'shell {"kind":"pause"} down'], ["KeyG", 'shell {"kind":"open","panel":"council"} down']] as const) {
      const { router, state, take, pointer, key } = setup();
      state.inHand = true;
      router.pointerDown(pointer(25, 35));
      router.pointerMove(pointer(65, 35, { button: -1 }));
      expect(router.keyDown(key(code))).toBe(true);
      expect(router.dragKind).toBeNull();
      // The key still does its own job; the release afterwards builds nothing.
      expect(router.pointerUp(pointer(65, 35))).toEqual({ consumed: false, capture: null });
      expect(take()).toEqual(["press 2,3", "drag 6,3", "abort", did]);
    }
    // Escape gives the drag up as well, and then goes down its chain.
    const { router, state, take, pointer, key } = setup();
    state.inHand = true;
    router.pointerDown(pointer(25, 35));
    router.keyDown(key("Escape"));
    router.pointerUp(pointer(25, 35));
    expect(take()).toEqual(["press 2,3", "abort", "tool cancel"]);
  });

  it("lets a drag go on while the view is moved or zoomed and while the tool's own keys are used", () => {
    const { router, state, take, pointer, key, wheel } = setup();
    state.inHand = true;
    router.pointerDown(pointer(25, 35));
    router.keyDown(key("KeyW"));
    router.keyUp(key("KeyW"));
    router.keyDown(key("Equal"));
    router.keyDown(key("KeyR"));
    router.wheel(wheel(-100, { x: 25, y: 35 }));
    expect(router.dragKind).toBe("tool");
    router.pointerUp(pointer(25, 35));
    expect(take()).toEqual(["press 2,3", "velocity 0,1", "velocity 0,0", "zoom 1", "tool rotate", "zoom 1 at 25,35", "release 2,3"]);
  });

  it("aims the ghost and the drag again when the view has moved under a resting pointer", () => {
    const { router, state, take, pointer } = setup();
    state.inHand = true;
    router.pointerMove(pointer(25, 35, { button: -1 }));
    router.reaim();
    state.shiftPx = 30;
    router.reaim();
    router.reaim();
    expect(take()).toEqual(["hover 2,3", "hover 5,3"]);
    router.pointerDown(pointer(25, 35));
    state.shiftPx = 60;
    router.reaim();
    // What is let go is what the ghost showed.
    router.pointerUp(pointer(25, 35));
    expect(take()).toEqual(["press 5,3", "drag 8,3", "release 8,3"]);
    // Over a panel, without a tool or under a dialog nothing is aimed.
    router.pointerMove(pointer(25, 35, { button: -1, onMap: false }));
    state.shiftPx = 0;
    router.reaim();
    router.pointerMove(pointer(25, 35, { button: -1 }));
    state.inHand = false;
    state.shiftPx = 30;
    router.reaim();
    expect(take()).toEqual(["hover none", "hover 2,3"]);
  });

  it("counts a held key once and ignores keys it does not know", () => {
    const { router, take, key } = setup();
    router.keyDown(key("Space"));
    expect(router.keyDown(key("Space", { repeat: true }))).toBe(true);
    expect(router.keyDown(key("Tab"))).toBe(false);
    expect(router.keyDown(key("F5"))).toBe(false);
    expect(take()).toEqual(['shell {"kind":"pause"} down']);
  });
});

describe("shell port", () => {
  it("sends each shell hotkey to the loop, the interface or the tools, and the rest onward", async () => {
    const { createShellPort } = await import("./shellPort");
    const calls: string[] = [];
    let open: string | null = null;
    const port = createShellPort({
      ui: {
        toggleCategoryAt: (index) => void calls.push(`category ${index}`),
        chooseCardAt: (slot) => calls.push(`card ${slot}`) > 0,
        closeTopLayer: () => calls.push("close") > 0,
        openCategory: () => open,
        modalOpen: () => false,
      },
      time: { togglePause: () => void calls.push("pause"), setSpeed: (speed) => void calls.push(`speed ${speed}`) },
      undo: () => void calls.push("undo"),
      openMenu: () => void calls.push("menu"),
      other: (action, phase) => void calls.push(`other ${action.kind} ${phase}`),
    });
    expect(port.trayOpen()).toBe(false);
    open = "roads";
    expect(port.trayOpen()).toBe(true);
    port.run({ kind: "pause" }, "down");
    port.run({ kind: "speed", speed: 4 }, "down");
    port.run({ kind: "category", index: 1 }, "down");
    port.run({ kind: "card", slot: 0 }, "down");
    port.run({ kind: "undo" }, "down");
    port.run({ kind: "lensHold" }, "down");
    port.run({ kind: "lensHold" }, "up");
    port.run({ kind: "open", panel: "almanac" }, "down");
    port.openMenu();
    expect(port.closeTopLayer()).toBe(true);
    expect(calls).toEqual([
      "pause", "speed 4", "category 1", "card 0", "undo", "other lensHold down", "other lensHold up", "other open down", "menu", "close",
    ]);
  });
});
