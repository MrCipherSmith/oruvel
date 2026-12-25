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
  const state = { inHand: false, modal: false, tray: false, topLayers: 0, toolCancels: true, shiftPx: 0, stretches: false, wouldSend: true, signAt: null as { x: number; y: number } | null };
  const settings: { current: InputSettings } = { current: { scrollGesture: "zoom", edgeScroll: true, panPace: "usual" } };
  const usual = INPUT_TUNABLES.panPace.usual;
  const show = (tile: Tile | null): string => (tile === null ? "none" : `${tile.x},${tile.y}`);
  const flags = (mods: GestureMods): string => (mods.flipBend ? "F" : "");
  const view: ViewPort = {
    panByPixels: (dx, dy) => log(`pan ${dx},${dy}`),
    setPanVelocity: (right, up, pace = 1) => log(`velocity ${right},${up}${pace === usual ? "" : ` x${Math.round(pace * 100) / 100}`}`),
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
    get stretches() {
      return state.stretches;
    },
    get wouldSend() {
      return state.wouldSend;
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
    run: (action: ShellAction) => log(`shell ${JSON.stringify(action)}`),
  };
  const router = createInputRouter({
    view, tools, shell, now: () => now, settings: () => settings.current, bounds: () => ({ left: 0, top: 0, right: 800, bottom: 600 }),
    onDraft: (draft) => log(draft === null ? "draft none" : `draft ${draft.points}${draft.stretches ? " stretch" : ""}`),
    onTwist: (direction) => log(`twist ${direction}`),
    onTap: (x, y) => {
      if (state.signAt?.x !== x || state.signAt.y !== y) return false;
      log("sign");
      return true;
    },
  });
  const take = (): string[] => calls.splice(0, calls.length);
  const pointer = (x: number, y: number, more: Partial<PointerInput> = {}): PointerInput => ({ pointerId: 1, kind: "mouse", button: 0, x, y, onMap: true, shift: false, alt: false, ...more });
  const key = (code: string, more: Partial<KeyInput> = {}): KeyInput => ({ code, repeat: false, shift: false, alt: false, ctrl: false, meta: false, focus: "none", ...more });
  const wheel = (deltaY: number, more: Partial<WheelInput> = {}): WheelInput => ({ x: 400, y: 300, deltaX: 0, deltaY, deltaMode: 0, ctrl: false, over: "map", ...more });
  const finger = (pointerId: number, x: number, y: number, more: Partial<PointerInput> = {}): PointerInput => pointer(x, y, { pointerId, kind: "touch", ...more });
  return {
    tools, log,
    router, state, settings, take, pointer, finger, key, wheel,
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
    const { router, state, take, pointer, tools, log } = setup();
    state.inHand = true;
    router.pointerDown(pointer(25, 35));
    router.pointerMove(pointer(65, 35, { button: -1 }));
    router.pointerMove(pointer(95, 85, { button: -1, onMap: false }));
    expect(router.pointerUp(pointer(95, 85, { onMap: false }))).toEqual({ consumed: true, capture: "release" });
    expect(take()).toEqual(["press 2,3", "drag 6,3", "abort"]);
    // Tools that have a word for it are told so (evening builder D-7).
    tools.letGoOffMap = () => log("let go off the map");
    router.pointerDown(pointer(25, 35));
    router.pointerUp(pointer(95, 85, { onMap: false }));
    expect(take()).toEqual(["press 2,3", "let go off the map"]);
    delete tools.letGoOffMap;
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

  it("middle button: a drag moves the view from the first pixel and keeps the tool; a click does nothing", () => {
    const { router, state, take, pointer } = setup();
    state.inHand = true;
    state.topLayers = 1;
    expect(router.pointerDown(pointer(50, 50, { button: 1 }))).toEqual({ consumed: true, capture: "take" });
    expect(router.grab).toBe("dragging");
    router.pointerMove(pointer(52, 50, { button: 1 }));
    router.pointerMove(pointer(80, 40, { button: 1 }));
    router.pointerUp(pointer(80, 40, { button: 1 }));
    expect(take()).toEqual(["pan -2,0", "pan -28,10"]);
    router.pointerDown(pointer(50, 50, { button: 1 }));
    router.pointerUp(pointer(50, 50, { button: 1 }));
    // Nothing was closed and nothing was put away.
    expect(take()).toEqual([]);
    expect(state.inHand).toBe(true);
    expect(state.topLayers).toBe(1);
    expect(router.grab).toBe("none");
  });

  it("space bar held: the left button drags the view with a tool in hand, and the bar's release is then no pause", () => {
    const { router, state, take, pointer, key } = setup();
    state.inHand = true;
    expect(router.keyDown(key("Space"))).toBe(true);
    expect(router.grab).toBe("ready");
    expect(router.pointerDown(pointer(100, 100))).toEqual({ consumed: true, capture: "take" });
    expect(router.dragKind).toBe("pan");
    router.pointerMove(pointer(140, 90));
    router.pointerUp(pointer(140, 90));
    router.keyUp(key("Space"));
    // The tool was not pressed, nothing was built, and the town was not paused.
    expect(take()).toEqual(["pan -40,10"]);
    expect(state.inHand).toBe(true);
    expect(router.grab).toBe("none");
    // The bar let go first: the drag goes on until the button is released.
    router.keyDown(key("Space"));
    router.pointerDown(pointer(100, 100));
    router.pointerMove(pointer(120, 100));
    router.keyUp(key("Space"));
    router.pointerMove(pointer(130, 100));
    router.pointerUp(pointer(130, 100));
    expect(take()).toEqual(["pan -20,0", "pan -10,0"]);
  });

  it("space bar alone: the pause is taken at its release; a press that did not move does not spoil it", () => {
    const { router, state, take, pointer, key } = setup();
    router.keyDown(key("Space"));
    expect(take()).toEqual([]);
    expect(router.keyUp(key("Space"))).toBe(true);
    expect(take()).toEqual(['shell {"kind":"pause"}']);
    // A hand that rests on the mouse: a press within the slop is no drag, and it clicks nothing.
    state.inHand = true;
    router.keyDown(key("Space"));
    router.pointerDown(pointer(100, 100));
    router.pointerMove(pointer(102, 101));
    router.pointerUp(pointer(102, 101));
    router.keyUp(key("Space"));
    expect(take()).toEqual(["pan -2,-1", 'shell {"kind":"pause"}']);
    // A window that lost the focus with the bar down pauses nothing afterwards.
    router.keyDown(key("Space"));
    router.blur();
    router.keyUp(key("Space"));
    // A dialog that opened while the bar was down keeps the release.
    router.keyDown(key("Space"));
    state.modal = true;
    router.keyUp(key("Space"));
    expect(take()).toEqual([]);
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
    settings.current = { ...settings.current, scrollGesture: "pan" };
    router.wheel(wheel(30, { deltaX: -12 }));
    router.wheel(wheel(2, { deltaMode: 1 }));
    expect(take()).toEqual(["pan -12,30", `pan 0,${2 * INPUT_TUNABLES.wheelLinePx}`]);
  });

  it("with the setting 'auto': a wheel's notch zooms and two fingers on a surface move the view, a tool staying in hand", () => {
    const { router, state, settings, take, wheel, advance } = setup();
    settings.current = { ...settings.current, scrollGesture: "auto" };
    state.inHand = true;
    state.tray = true;
    state.topLayers = 2;
    // A wheel: one notch, with the legacy count of one notch.
    router.wheel(wheel(100, { notches: -120 }));
    expect(take()).toEqual(["zoom -1 at 400,300"]);
    advance(400);
    // Two fingers: a stream of small steps with a sideways part, then some that go straight down.
    router.wheel(wheel(4, { deltaX: 1, notches: -12 }));
    advance(16);
    router.wheel(wheel(9, { deltaX: -2, notches: -27 }));
    advance(16);
    router.wheel(wheel(40, { notches: -120 })); // 40 pixels count as one notch: read as what came before
    advance(16);
    router.wheel(wheel(6, { notches: -18 }));
    expect(take()).toEqual(["pan 1,4", "pan -2,9", "pan 0,40", "pan 0,6"]);
    // Nothing was put away, folded or closed by any of it.
    expect(state).toMatchObject({ inHand: true, tray: true, topLayers: 2 });
    // The same hand pinches: a zoom, as in every setting.
    advance(400);
    for (let i = 0; i < 3; i++) {
      router.wheel(wheel(-4, { ctrl: true, notches: 120 }));
      advance(16);
    }
    expect(take()).toEqual(["zoom 1 at 400,300"]);
    // A wheel that reports lines is a wheel whatever else it says.
    advance(400);
    router.wheel(wheel(3, { deltaMode: 1 }));
    expect(take()).toEqual(["zoom -1 at 400,300"]);
  });

  it("the player's own setting wins over the reading: 'zoom' zooms on a surface, 'move view' moves on a wheel", () => {
    const { router, settings, take, wheel, advance } = setup();
    settings.current = { ...settings.current, scrollGesture: "zoom" };
    for (let i = 0; i < 8; i++) {
      router.wheel(wheel(8, { deltaX: 2, notches: -24 }));
      advance(16);
    }
    expect(take()).toEqual(["zoom -1 at 400,300"]);
    advance(400);
    settings.current = { ...settings.current, scrollGesture: "pan" };
    router.wheel(wheel(100, { notches: -120 }));
    expect(take()).toEqual(["pan 0,100"]);
  });

  it("always zooms on a pinch (a wheel event with the control flag), in every setting", () => {
    for (const scrollGesture of ["auto", "zoom", "pan"] as const) {
      const { router, settings, take, wheel, advance } = setup();
      settings.current = { ...settings.current, scrollGesture };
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

  it("lets an open window scroll its own page, and keeps the map and the page zoom still under it", () => {
    const { state, router, take, wheel } = setup();
    state.modal = true;
    expect(router.wheel(wheel(-NOTCH, { over: "scrollable" }))).toBe(false);
    expect(router.wheel(wheel(-NOTCH, { over: "panel" }))).toBe(true);
    expect(router.wheel(wheel(-NOTCH, { over: "map" }))).toBe(true);
    expect(router.wheel(wheel(40, { ctrl: true, over: "scrollable" }))).toBe(true);
    expect(take()).toEqual([]);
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

  it("saves from a text field with the quick save's chord, and leaves the field every other one", () => {
    const { router, take, key } = setup();
    expect(router.keyDown(key("KeyZ", { focus: "text", ctrl: true }))).toBe(false);
    expect(router.keyDown(key("KeyS", { focus: "text" }))).toBe(false);
    expect(router.keyDown(key("KeyS", { focus: "text", ctrl: true }))).toBe(true);
    expect(take()).toEqual(['shell {"kind":"quickSave"}']);
  });

  it("leaves Space and Enter to a focused button, and still takes the other keys", () => {
    const { router, state, take, key } = setup();
    state.inHand = true;
    expect(router.keyDown(key("Space", { focus: "control" }))).toBe(false);
    expect(router.keyDown(key("Enter", { focus: "control" }))).toBe(false);
    expect(router.keyDown(key("KeyX", { focus: "control" }))).toBe(true);
    expect(take()).toEqual(['shell {"kind":"speed","speed":2}']);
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
    expect(take()).toEqual(["velocity 0,0", "abort"]);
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
    router.keyUp(key("Space"));
    router.keyDown(key("KeyC"));
    router.keyDown(key("Digit3"));
    router.keyDown(key("KeyG"));
    router.keyDown(key("KeyZ", { meta: true }));
    router.keyDown(key("KeyS", { ctrl: true }));
    router.keyDown(key("KeyP", { shift: true }));
    expect(take()).toEqual([
      'shell {"kind":"pause"}', 'shell {"kind":"speed","speed":4}', 'shell {"kind":"category","index":2}',
      'shell {"kind":"open","panel":"council"}', 'shell {"kind":"undo"}', 'shell {"kind":"quickSave"}',
      'shell {"kind":"problem","direction":-1}',
    ]);
  });

  it("sends the quick load to the shell with its modifier, and leaves the next layer to the plain letter", () => {
    const { router, take, key } = setup();
    router.keyDown(key("KeyL", { ctrl: true }));
    expect(take()).toEqual(['shell {"kind":"quickLoad"}']);
    router.keyDown(key("KeyL"));
    expect(take()).toEqual(['shell {"kind":"layerNext"}']);
  });

  it("makes the card letters live only while a tray is open, and the tool keys only with a tool in hand", () => {
    const { router, state, take, key } = setup();
    expect(router.keyDown(key("KeyF"))).toBe(false);
    expect(router.keyDown(key("Enter"))).toBe(false);
    // R with nothing in hand takes the last building again; with one in hand it turns it.
    expect(router.keyDown(key("KeyR"))).toBe(true);
    expect(take()).toEqual(['shell {"kind":"takeLast"}']);
    state.tray = true;
    expect(router.keyDown(key("KeyV"))).toBe(true);
    state.inHand = true;
    router.keyDown(key("KeyR"));
    router.keyDown(key("Enter"));
    expect(take()).toEqual(['shell {"kind":"card","slot":1}', "tool rotate", "tool confirm"]);
  });

  it("Escape closes the top layer, then cancels the tool, then opens the menu", () => {
    const { router, state, take, key } = setup();
    state.topLayers = 2;
    state.inHand = true;
    for (let i = 0; i < 4; i++) router.keyDown(key("Escape"));
    expect(take()).toEqual(["close layer", "close layer", "tool cancel", "tool cancel", "menu"]);
  });

  it("gives a tool's drag up at a view turn, a pause or any other key that is not the view's or the tool's (D-3)", () => {
    for (const [code, did] of [["KeyQ", "rotate -1"], ["Space", 'shell {"kind":"pause"}'], ["KeyG", 'shell {"kind":"open","panel":"council"}']] as const) {
      const { router, state, take, pointer, key } = setup();
      state.inHand = true;
      router.pointerDown(pointer(25, 35));
      router.pointerMove(pointer(65, 35, { button: -1 }));
      expect(router.keyDown(key(code))).toBe(true);
      expect(router.dragKind).toBeNull();
      // The key still does its own job (the pause at its release); the release of the button afterwards builds nothing.
      expect(router.pointerUp(pointer(65, 35))).toEqual({ consumed: false, capture: null });
      router.keyUp(key(code));
      expect(take()).toEqual(["press 2,3", "drag 6,3", "abort", did]);
    }
    // Escape steps back one level: the drag is given up and the tool stays; pressed again, it goes down its chain.
    const { router, state, take, pointer, key } = setup();
    state.inHand = true;
    router.pointerDown(pointer(25, 35));
    router.keyDown(key("Escape"));
    router.pointerUp(pointer(25, 35));
    expect(take()).toEqual(["press 2,3", "abort"]);
    expect(state.inHand).toBe(true);
    router.keyDown(key("Escape"));
    expect(take()).toEqual(["tool cancel"]);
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
    router.keyUp(key("Space"));
    expect(take()).toEqual(['shell {"kind":"pause"}']);
  });
});

describe("fingers on the map", () => {
  it("one finger moves the view, with no tool in hand and with one, and never reaches the tool", () => {
    for (const inHand of [false, true]) {
      const { router, state, take, finger } = setup();
      state.inHand = inHand;
      expect(router.pointerDown(finger(1, 100, 100))).toEqual({ consumed: true, capture: "take" });
      router.pointerMove(finger(1, 130, 100));
      router.pointerMove(finger(1, 130, 140));
      expect(router.pointerUp(finger(1, 130, 140))).toEqual({ consumed: true, capture: "release" });
      // The ground follows the finger: the view moves the other way. No press, no drag, no release.
      expect(take()).toEqual(["pan -30,0", "pan 0,-40"]);
      expect(router.fingers).toBe(0);
    }
  });

  it("a tap with no tool in hand selects, as a click does", () => {
    const { router, take, finger } = setup();
    router.pointerDown(finger(1, 45, 25));
    router.pointerUp(finger(1, 47, 27));
    expect(take()).toEqual(["click 4,2"]);
    expect(router.pointer).toEqual({ x: 47, y: 27 });
  });

  it("a tap the shell takes for a sign over a building selects nothing; with a tool in hand it is the tool's", () => {
    const { router, take, finger, state } = setup();
    state.signAt = { x: 47, y: 27 };
    router.pointerDown(finger(1, 45, 25));
    router.pointerUp(finger(1, 47, 27));
    expect(take()).toEqual(["sign"]);
    state.inHand = true;
    router.pointerDown(finger(1, 45, 25));
    router.pointerUp(finger(1, 47, 27));
    expect(take()).not.toContain("sign");
  });

  it("two fingers zoom about the point between them and turn the view, and are no tap", () => {
    const { router, take, finger } = setup();
    router.pointerDown(finger(1, 100, 300));
    expect(router.pointerDown(finger(2, 300, 300))).toEqual({ consumed: true, capture: "take" });
    expect(router.fingers).toBe(2);
    router.pointerMove(finger(2, 380, 300));
    expect(take()).toEqual(["pan -40,0", "zoom 1 at 240,300"]);
    router.pointerUp(finger(2, 380, 300));
    router.pointerUp(finger(1, 100, 300));
    expect(take()).toEqual([]);

    // A twist clockwise: the view's own turn that carries the ground with the fingers, and a sign of it.
    router.pointerDown(finger(1, 100, 300));
    router.pointerDown(finger(2, 300, 300));
    router.pointerMove(finger(1, 110, 245));
    router.pointerMove(finger(2, 290, 355));
    expect(take().filter((line) => !line.startsWith("pan"))).toEqual([`rotate ${INPUT_TUNABLES.twistTurn}`, "twist 1"]);
  });

  it("a third finger changes nothing, and a finger on a panel is the panel's", () => {
    const { router, take, finger } = setup();
    expect(router.pointerDown(finger(1, 100, 300, { onMap: false }))).toEqual({ consumed: false, capture: null });
    router.pointerDown(finger(1, 100, 300));
    router.pointerDown(finger(2, 300, 300));
    expect(router.pointerDown(finger(3, 200, 400))).toEqual({ consumed: true, capture: null });
    expect(router.pointerMove(finger(3, 250, 400))).toEqual({ consumed: false, capture: null });
    expect(router.pointerUp(finger(3, 250, 400))).toEqual({ consumed: false, capture: null });
    expect(take()).toEqual([]);
    expect(router.fingers).toBe(2);
  });

  it("a cancelled finger taps nothing, and a lost focus forgets the fingers", () => {
    const { router, take, finger } = setup();
    router.pointerDown(finger(1, 100, 100));
    expect(router.pointerCancel({ pointerId: 1 })).toEqual({ consumed: true, capture: "release" });
    expect(router.pointerUp(finger(1, 100, 100))).toEqual({ consumed: false, capture: null });
    router.pointerDown(finger(2, 100, 100));
    router.blur();
    expect(router.fingers).toBe(0);
    router.pointerUp(finger(2, 100, 100));
    expect(take().filter((line) => line.startsWith("click"))).toEqual([]);
  });

  it("under a dialog a finger does nothing, and a tap that ends over a panel is no tap", () => {
    const { router, state, take, finger } = setup();
    state.modal = true;
    expect(router.pointerDown(finger(1, 100, 100))).toEqual({ consumed: true, capture: null });
    expect(router.fingers).toBe(0);
    state.modal = false;
    router.pointerDown(finger(1, 100, 100));
    router.pointerUp(finger(1, 100, 100, { onMap: false }));
    expect(take()).toEqual([]);
  });

  it("one gesture at a time: a finger waits for a mouse's drag, and a mouse waits for the fingers", () => {
    const { router, state, take, pointer, finger } = setup();
    state.inHand = true;
    router.pointerDown(pointer(15, 15));
    expect(router.pointerDown(finger(7, 100, 100))).toEqual({ consumed: true, capture: null });
    expect(router.fingers).toBe(0);
    router.pointerUp(pointer(15, 15));
    expect(take()).toEqual(["press 1,1", "release 1,1"]);

    router.pointerDown(finger(7, 100, 100));
    expect(router.pointerDown(pointer(15, 15))).toEqual({ consumed: true, capture: null });
    expect(router.dragKind).toBeNull();
    expect(take()).toEqual([]);
  });

  it("no ghost follows a finger that is not there: nothing is aimed after a finger was last on the map", () => {
    const { router, state, take, pointer, finger } = setup();
    state.inHand = true;
    router.pointerMove(pointer(25, 35, { button: -1 }));
    expect(take()).toEqual(["hover 2,3"]);
    router.pointerDown(finger(1, 105, 35));
    router.pointerMove(finger(1, 160, 35));
    router.pointerUp(finger(1, 160, 35));
    take();
    state.shiftPx = 30;
    router.reaim();
    expect(take()).toEqual([]);
    // The mouse comes back: the ghost follows it again.
    router.pointerMove(pointer(25, 35, { button: -1 }));
    expect(take()).toEqual(["hover 5,3"]);
  });
});

describe("a draft", () => {
  it("a tap with a building in hand leaves a draft and builds nothing; the next tap moves it", () => {
    const { router, state, take, finger } = setup();
    state.inHand = true;
    router.pointerDown(finger(1, 45, 25));
    router.pointerUp(finger(1, 45, 25));
    expect(take()).toEqual(["hover 4,2", "draft 1"]);
    expect(router.draft).toEqual({ stretches: false, points: 1 });
    router.pointerDown(finger(1, 75, 25));
    router.pointerUp(finger(1, 75, 25));
    expect(take()).toEqual(["hover 7,2", "draft 1"]);
  });

  it("is built by its confirmation alone, and the tool stays in hand", () => {
    const { router, state, take, finger } = setup();
    state.inHand = true;
    router.pointerDown(finger(1, 45, 25));
    router.pointerUp(finger(1, 45, 25));
    take();
    router.confirmDraft();
    expect(take()).toEqual(["tool confirm", "hover none", "draft none"]);
    expect(router.draft).toBeNull();
    expect(state.inHand).toBe(true);
    // Nothing stands: a second confirmation does nothing.
    router.confirmDraft();
    expect(take()).toEqual([]);
  });

  it("of a road has two ends: the second tap sets the other end, a third moves it, and the confirmation releases there", () => {
    const { router, state, take, finger } = setup();
    state.inHand = true;
    state.stretches = true;
    const tap = (x: number, y: number): void => {
      router.pointerDown(finger(1, x, y));
      router.pointerUp(finger(1, x, y));
    };
    tap(15, 15);
    expect(take()).toEqual(["hover 1,1", "draft 1 stretch"]);
    tap(65, 15);
    expect(take()).toEqual(["press 1,1", "drag 6,1", "draft 2 stretch"]);
    // The view may be moved between the taps: the draft is of tiles, not of the screen.
    router.pointerDown(finger(1, 200, 200));
    router.pointerMove(finger(1, 240, 200));
    router.pointerUp(finger(1, 240, 200));
    expect(take()).toEqual(["pan -40,0"]);
    tap(95, 45);
    expect(take()).toEqual(["drag 9,4", "draft 2 stretch"]);
    router.confirmDraft();
    expect(take()).toEqual(["release 9,4", "hover none", "draft none"]);
  });

  it("with one end only is built as a click would build it", () => {
    const { router, state, take, finger } = setup();
    state.inHand = true;
    state.stretches = true;
    router.pointerDown(finger(1, 15, 15));
    router.pointerUp(finger(1, 15, 15));
    take();
    router.confirmDraft();
    expect(take()).toEqual(["tool confirm", "hover none", "draft none"]);
  });

  it("that would be refused says why and stands as it stood", () => {
    const { router, state, take, finger } = setup();
    state.inHand = true;
    state.stretches = true;
    state.wouldSend = false;
    const tap = (x: number, y: number): void => {
      router.pointerDown(finger(1, x, y));
      router.pointerUp(finger(1, x, y));
    };
    tap(15, 15);
    take();
    // One end: the tools say the reason, and the ghost at that tile stays.
    router.confirmDraft();
    expect(take()).toEqual(["tool confirm"]);
    expect(router.draft).toEqual({ stretches: true, points: 1 });
    tap(65, 15);
    take();
    // Two ends: the release says the reason and ends the tools' gesture; it is set up again.
    router.confirmDraft();
    expect(take()).toEqual(["release 6,1", "press 1,1", "drag 6,1"]);
    expect(router.draft).toEqual({ stretches: true, points: 2 });
  });

  it("is thrown away by discard, by Escape and by the right button, before anything else they do", () => {
    const { router, state, take, pointer, finger, key } = setup();
    state.inHand = true;
    state.stretches = true;
    const draw = (): void => {
      router.pointerDown(finger(1, 15, 15));
      router.pointerUp(finger(1, 15, 15));
      router.pointerDown(finger(1, 65, 15));
      router.pointerUp(finger(1, 65, 15));
      take();
    };
    draw();
    expect(router.discardDraft()).toBe(true);
    expect(take()).toEqual(["abort", "hover none", "draft none"]);
    expect(router.discardDraft()).toBe(false);

    draw();
    state.topLayers = 1;
    router.keyDown(key("Escape"));
    expect(take()).toEqual(["abort", "hover none", "draft none"]);
    // The tool is still in hand, and the layer still open: the next Escape closes that.
    expect(state.inHand).toBe(true);
    router.keyDown(key("Escape"));
    expect(take()).toEqual(["close layer"]);

    draw();
    router.pointerDown(pointer(200, 200, { button: 2 }));
    router.pointerUp(pointer(200, 200, { button: 2 }));
    expect(take()).toEqual(["abort", "hover none", "draft none"]);
    expect(state.inHand).toBe(true);
  });

  it("is confirmed by Enter", () => {
    const { router, state, take, finger, key } = setup();
    state.inHand = true;
    router.pointerDown(finger(1, 45, 25));
    router.pointerUp(finger(1, 45, 25));
    take();
    router.keyDown(key("Enter"));
    expect(take()).toEqual(["tool confirm", "hover none", "draft none"]);
  });

  it("stays while a mouse moves over the map, and a click of the mouse points as a tap does", () => {
    const { router, state, take, pointer, finger } = setup();
    state.inHand = true;
    state.stretches = true;
    router.pointerDown(finger(1, 15, 15));
    router.pointerUp(finger(1, 15, 15));
    take();
    // No second ghost follows the mouse, and the view moving under it aims at nothing.
    router.pointerMove(pointer(85, 85, { button: -1 }));
    state.shiftPx = 30;
    router.reaim();
    state.shiftPx = 0;
    expect(take()).toEqual([]);
    // The click sets the other end and starts no drag of the tool.
    expect(router.pointerDown(pointer(65, 15))).toEqual({ consumed: true, capture: null });
    expect(router.dragKind).toBeNull();
    router.pointerMove(pointer(95, 15));
    router.pointerUp(pointer(95, 15));
    expect(take()).toEqual(["press 1,1", "drag 6,1", "draft 2 stretch"]);
    // Once the draft is gone the mouse builds by click and drag again.
    router.confirmDraft();
    take();
    router.pointerDown(pointer(15, 15));
    router.pointerUp(pointer(45, 15));
    expect(take()).toEqual(["press 1,1", "release 4,1"]);
  });

  it("goes with its tool, and survives a lost focus", () => {
    const { router, state, take, finger } = setup();
    state.inHand = true;
    router.pointerDown(finger(1, 45, 25));
    router.pointerUp(finger(1, 45, 25));
    take();
    router.blur();
    expect(router.draft).not.toBeNull();
    router.toolChanged();
    expect(take()).toEqual(["draft none"]);
    expect(router.draft).toBeNull();
    router.toolChanged();
    expect(take()).toEqual([]);
  });

  it("is not made by a tap off the map's tiles", () => {
    const { router, state, take, finger } = setup();
    state.inHand = true;
    // The fake view has no tile at negative coordinates.
    router.pointerDown(finger(1, -5, -5));
    router.pointerUp(finger(1, -5, -5));
    expect(take()).toEqual([]);
    expect(router.draft).toBeNull();
  });
});

describe("input router: the edge of the window and the pace of the map (D_desktop_controls)", () => {
  const { edgeDwellMs, panPace, fastPanFactor } = INPUT_TUNABLES;
  /** A mouse that came to a place and rested there. */
  const rest = (game: ReturnType<typeof setup>, x: number, y: number, more: Partial<PointerInput> = {}): void => {
    game.router.pointerMove(game.pointer(x, y, { button: -1, ...more }));
    game.router.frame();
    game.advance(edgeDwellMs);
    game.router.frame();
  };
  const moves = (game: ReturnType<typeof setup>): string[] => game.take().filter((call) => call.startsWith("velocity"));

  it("moves the map after a short rest at the edge, along the edge without another rest, and stops inside", () => {
    const game = setup();
    game.router.pointerMove(game.pointer(799, 300, { button: -1 }));
    game.router.frame();
    game.advance(edgeDwellMs - 1);
    game.router.frame();
    expect(moves(game)).toEqual([]);
    game.advance(1);
    game.router.frame();
    game.router.frame();
    expect(moves(game)).toEqual(["velocity 1,0"]);
    expect(game.router.edge).toEqual({ right: 1, up: 0 });
    game.router.pointerMove(game.pointer(799, 2, { button: -1 }));
    game.router.frame();
    game.router.pointerMove(game.pointer(400, 300, { button: -1 }));
    game.router.frame();
    expect(moves(game)).toEqual(["velocity 1,1", "velocity 0,0"]);
  });

  it("does nothing over a panel, outside the window, under an open window, for a finger, while the view is dragged and with the setting off", () => {
    const panel = setup();
    rest(panel, 799, 300, { onMap: false });
    const outside = setup();
    rest(outside, 805, 300);
    const modal = setup();
    modal.state.modal = true;
    rest(modal, 799, 300);
    const touch = setup();
    touch.router.pointerDown(touch.finger(1, 799, 300));
    rest(touch, 799, 300, { kind: "touch" });
    touch.router.pointerUp(touch.finger(1, 799, 300));
    touch.router.frame();
    touch.advance(edgeDwellMs);
    touch.router.frame();
    const dragging = setup();
    dragging.router.pointerDown(dragging.pointer(700, 300, { button: 1 }));
    rest(dragging, 799, 300);
    const off = setup();
    off.settings.current = { ...off.settings.current, edgeScroll: false };
    rest(off, 799, 300);
    for (const game of [panel, outside, modal, touch, dragging, off]) expect(moves(game)).toEqual([]);
  });

  it("stops at once when the pointer goes over a panel, a window opens or the page loses the focus", () => {
    for (const stop of [
      (game: ReturnType<typeof setup>): void => void game.router.pointerMove(game.pointer(799, 300, { button: -1, onMap: false })),
      (game: ReturnType<typeof setup>): void => void (game.state.modal = true),
      (game: ReturnType<typeof setup>): void => game.router.blur(),
    ]) {
      const game = setup();
      rest(game, 799, 300);
      expect(moves(game)).toEqual(["velocity 1,0"]);
      stop(game);
      game.router.frame();
      expect(moves(game)).toEqual(["velocity 0,0"]);
      game.advance(edgeDwellMs);
      game.router.frame();
      expect(game.router.edge).toEqual({ right: 0, up: 0 });
    }
  });

  it("goes on while a tool draws, so that a road can be longer than the window", () => {
    const game = setup();
    game.state.inHand = true;
    game.router.pointerDown(game.pointer(700, 300));
    rest(game, 799, 300);
    expect(moves(game)).toEqual(["velocity 1,0"]);
    expect(game.router.dragKind).toBe("tool");
  });

  it("an open window stops the held pan keys too", () => {
    const game = setup();
    game.router.keyDown(game.key("KeyD"));
    game.state.modal = true;
    game.router.frame();
    game.router.frame();
    expect(moves(game)).toEqual(["velocity 1,0", "velocity 0,0"]);
  });

  it("takes the player's pace, and Shift beside a pan key makes it faster, before it or after it", () => {
    const game = setup();
    game.settings.current = { ...game.settings.current, panPace: "calm" };
    game.router.keyDown(game.key("KeyD"));
    game.router.keyDown(game.key("ShiftLeft", { shift: true }));
    game.router.keyUp(game.key("ShiftLeft"));
    game.router.keyUp(game.key("KeyD"));
    const quick = Math.round(panPace.calm * fastPanFactor * 100) / 100;
    expect(moves(game)).toEqual([`velocity 1,0 x${panPace.calm}`, `velocity 1,0 x${quick}`, `velocity 1,0 x${panPace.calm}`, `velocity 0,0 x${panPace.calm}`]);
    game.router.keyDown(game.key("ShiftLeft", { shift: true }));
    expect(game.router.keyDown(game.key("ArrowUp", { shift: true }))).toBe(true);
    expect(moves(game)).toEqual([`velocity 0,1 x${quick}`]);
  });

  it("lets the pan keys go when the command key goes down: their release would not be told", () => {
    const game = setup();
    game.router.keyDown(game.key("KeyS"));
    game.router.keyDown(game.key("MetaLeft", { meta: true }));
    expect(moves(game)).toEqual(["velocity 0,-1", "velocity 0,0"]);
  });

  it("changes a layer or folds the overview without giving a tool's drag up", () => {
    const game = setup();
    game.state.inHand = true;
    game.router.pointerDown(game.pointer(25, 35));
    game.take();
    game.router.keyDown(game.key("KeyL"));
    game.router.keyDown(game.key("Digit2", { shift: true }));
    game.router.keyDown(game.key("KeyM", { shift: true }));
    expect(game.take()).toEqual(['shell {"kind":"layerNext"}', 'shell {"kind":"layerAt","slot":1}', 'shell {"kind":"overview"}']);
    expect(game.router.dragKind).toBe("tool");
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
      takeLast: () => void calls.push("last"),
      overview: { toggle: () => void calls.push("overview"), nextLayer: () => void calls.push("next layer"), layerAt: (slot) => void calls.push(`layer ${slot}`) },
      other: (action) => void calls.push(`other ${action.kind}`),
    });
    expect(port.trayOpen()).toBe(false);
    open = "roads";
    expect(port.trayOpen()).toBe(true);
    port.run({ kind: "pause" });
    port.run({ kind: "speed", speed: 4 });
    port.run({ kind: "category", index: 1 });
    port.run({ kind: "card", slot: 0 });
    port.run({ kind: "undo" });
    port.run({ kind: "takeLast" });
    port.run({ kind: "overview" });
    port.run({ kind: "layerNext" });
    port.run({ kind: "layerAt", slot: 3 });
    port.run({ kind: "open", panel: "almanac" });
    port.openMenu();
    expect(port.closeTopLayer()).toBe(true);
    expect(calls).toEqual([
      "pause", "speed 4", "category 1", "card 0", "undo", "last", "overview", "next layer", "layer 3", "other open", "menu", "close",
    ]);
  });
});
