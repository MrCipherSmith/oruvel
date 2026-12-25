// The input router (FR-UI-01, UI-M2): the one place that decides who gets each pointer,
// wheel and key event. The order is fixed:
//
//   1. a modal dialog      takes everything while it is open;
//   2. a text field        switches the game's hotkeys off while it has the focus;
//   3. an active drag      keeps its pointer until release, also over panels;
//                          a tool's drag is given up, with nothing placed or cleared, by
//                          another mouse button, by a key that does anything but move the
//                          view or serve the tool, and by a release that is not over the map;
//   4. the tool in hand    gets left-button gestures on the map and its own keys;
//   5. the camera          gets what is left: pan, zoom, rotate.
//
// The map can always be moved, whatever is in hand and whatever is open
// (D_hands_free_and_folding_notices). None of these ways puts a tool away, folds a tray or
// closes a panel:
//
//   - the pan keys and the zoom keys;
//   - a scroll over the map: a wheel's notch zooms, two fingers on a surface move the view
//     (`wheelKind.ts` tells them apart; the scroll setting can fix either), a pinch zooms;
//   - the right button dragged, and the middle button dragged;
//   - a mouse pointer that rests at the edge of the window (`edgeScroll.ts`; the player's
//     setting), also while a tool draws: never over a panel or outside the window, and never
//     for a finger. The pan keys are faster while Shift is held;
//   - the space bar held and the left button dragged, also with a tool in hand. The bar
//     alone is the pause, so the pause is taken when the bar is RELEASED, and only if no
//     drag went with it.
//
// Stepping back is one level at a time. A right click that did not move, and Escape, undo
// the nearest thing only: a tool's drag under way, else a standing draft, else the top layer
// of the interface (which puts a tool in hand away before it closes a tray or a panel).
//
// A finger (a pointer of the kind "touch") has rules of its own (D_touch_upright_phone, the
// touch plan MT-02 and MT-04); a mouse and a pen keep the order above unchanged:
//
//   - fingers on the map are the camera's, with or without a tool in hand: one moves the
//     view, two zoom and turn it (`touchGestures.ts`). A finger never starts a tool's drag.
//   - a tap with no tool in hand selects, as a click does; the shell may take it first
//     (`onTap`: a sign over a building says what it means).
//   - a tap with a tool in hand points: it makes a draft that stays on the map after the
//     finger has lifted. One tap is the place of a building, or the first end of a road, a
//     block of lots, a plot or a clearing; for those a second tap sets the other end, and a
//     later one moves it. Nothing is sent to the town until `confirmDraft` (the "build"
//     button of the draft's bar, or Enter); `discardDraft` (its "discard", Escape, the right
//     button) throws it away. While a draft stands no ghost follows a mouse, and a click of
//     the mouse on the map points as a tap does.
//
// This file is pure logic: it takes plain descriptions of events and talks to three ports
// (the view, the tools, the shell). `domBinding.ts` turns browser events into these
// descriptions and applies what the router answers (pointer capture, default prevention).

import { createEdgeScroll, type EdgeBox } from "./edgeScroll";
import { findHotkey, liveContexts, type HotkeyAction, type ShellAction } from "./hotkeys";
import { createTouchGestures, type TouchOutput } from "./touchGestures";
import { createWheelReader } from "./wheelKind";
import { INPUT_TUNABLES, type InputSettings, type InputTunables } from "./tunables";
import type { Tile, ViewPort } from "./viewPort";
import { createZoomAccumulator } from "./zoom";

/** Gesture modifiers as the tools see them (see `GESTURE_MODIFIERS`). */
export interface GestureMods {
  /** Alt: flip the bend of a road drag. */
  readonly flipBend: boolean;
}

/** The tool side of the router: implemented by the tool controller (`tools/toolMachine.ts`). */
export interface ToolInput {
  /** True while a tool other than inspect is in hand: left-button gestures on the map are its. */
  readonly inHand: boolean;
  /** True while the tool in hand is drawn from one tile to another (a road, lots, a plot, clearing): a draft of it has two ends. */
  readonly stretches: boolean;
  /** True while what is shown now would be sent to the town if the gesture ended here: nothing refuses it yet. */
  readonly wouldSend: boolean;
  /** The pointer moves over the map with no button down; null when it left the map. */
  hover(tile: Tile | null, mods: GestureMods): void;
  press(tile: Tile | null, mods: GestureMods): void;
  drag(tile: Tile | null, mods: GestureMods): void;
  release(tile: Tile | null, mods: GestureMods): void;
  /** The drag was taken away (pointer cancel, window blur): nothing is placed. */
  abort(): void;
  /** The player let the drag go over a panel or outside the window: nothing is placed, and that is said. Without it the drag is aborted. */
  letGoOffMap?(): void;
  /** A click on the map with the inspect tool: select what is there, or clear the selection. */
  click(tile: Tile | null): void;
  /** A modifier changed while nothing else moved. */
  modifiers(mods: GestureMods): void;
  /** Cancels the tool in hand. False when there was none. */
  cancel(): boolean;
  /** Enter: confirms a waiting placement. */
  confirm(): void;
  /** R: turns the ghost. */
  rotate(): void;
}

/** The shell side: the interface layers and every hotkey that is neither camera nor tool. */
export interface ShellPort {
  /** A confirmation or another modal layer is open. */
  modalOpen(): boolean;
  /** A dock tray is open: the card letters are live. */
  trayOpen(): boolean;
  /** Closes the topmost layer of the interface. False when none was open. */
  closeTopLayer(): boolean;
  openMenu(): void;
  run(action: ShellAction): void;
}

/** What holds the pointer: a mouse (and anything unnamed), a finger or a pen. */
export type PointerKind = "mouse" | "touch" | "pen";

export interface PointerInput {
  readonly pointerId: number;
  /** The pointer's kind, as the browser names it. A "touch" follows the rules for a finger (the header); a mouse and a pen follow the fixed order. */
  readonly kind: PointerKind;
  /** The button that went down or up: 0 left, 1 middle, 2 right; -1 for a move with no change of buttons. */
  readonly button: number;
  readonly x: number;
  readonly y: number;
  /** The pointer is over the map surface: not over a panel and not outside the window. */
  readonly onMap: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
}

export interface WheelInput {
  readonly x: number;
  readonly y: number;
  readonly deltaX: number;
  readonly deltaY: number;
  /** 0 pixels, 1 lines, 2 pages, as `WheelEvent.deltaMode`. */
  readonly deltaMode: number;
  /** The control flag: on the web route a pinch arrives with it set (FR-UI-16). */
  readonly ctrl: boolean;
  /** `WheelEvent.wheelDeltaY` where the browser gives it: it helps to tell a wheel from a surface (`wheelKind.ts`). */
  readonly notches?: number | null;
  /** What lies under the pointer: the map, a panel that can scroll, or another panel. */
  readonly over: "map" | "scrollable" | "panel";
}

export interface KeyInput {
  readonly code: string;
  readonly repeat: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
  readonly ctrl: boolean;
  readonly meta: boolean;
  /** Where the keyboard focus is: nowhere special, on a button or link, or in a text field. */
  readonly focus: "none" | "control" | "text";
}

export interface PointerAnswer {
  /** The router used the event; the binding prevents the default. */
  readonly consumed: boolean;
  /** The binding must take or release pointer capture on the map surface. */
  readonly capture: "take" | "release" | null;
}

export interface RouterDeps {
  readonly view: ViewPort;
  readonly tools: ToolInput;
  readonly shell: ShellPort;
  /** Real time in milliseconds; only the zoom settle uses it. */
  readonly now: () => number;
  readonly settings: () => InputSettings;
  readonly tunables?: Partial<InputTunables>;
  /** The edges of the window's map in CSS pixels, asked once a frame while the edge may move the view; without it the edge does nothing. */
  readonly bounds?: () => EdgeBox;
  /** Told whenever a draft appears, changes or goes: the interface shows its bar while one stands. */
  readonly onDraft?: (draft: DraftState | null) => void;
  /** Told of a tap of a finger with no tool in hand, before it selects. True when the tap was for something else (a sign over a building). */
  readonly onTap?: (x: number, y: number) => boolean;
  /** Told when a twist of two fingers turned the view by a quarter: the interface gives a small sign of it. */
  readonly onTwist?: (direction: 1 | -1) => void;
}

/** A draft that stands on the map: what a tap with a tool in hand left there. */
export interface DraftState {
  /** The tool is drawn from one tile to another, and a second tap sets the other end. */
  readonly stretches: boolean;
  /** How many of its ends are set: 1 or 2. A tool that does not stretch has one. */
  readonly points: 1 | 2;
}

export interface InputRouter {
  pointerDown(event: PointerInput): PointerAnswer;
  pointerMove(event: PointerInput): PointerAnswer;
  pointerUp(event: PointerInput): PointerAnswer;
  pointerCancel(event: Pick<PointerInput, "pointerId">): PointerAnswer;
  /** True when the router used the event (the binding prevents the default). */
  wheel(event: WheelInput): boolean;
  keyDown(event: KeyInput): boolean;
  keyUp(event: KeyInput): boolean;
  /** The window lost the focus: held keys and gestures end. */
  blur(): void;
  /**
   * Once a frame: the edge of the window starts, turns or stops moving the view, and an open
   * window (the menu, the Almanac) stops every move that is going on.
   */
  frame(): void;
  /**
   * The view may have moved under a resting pointer (a zoom, held pan keys): the tool's ghost
   * or drag is aimed again at the tile that is under the pointer now. Call it once a frame.
   */
  reaim(): void;
  /** Sends the standing draft to the town, when nothing refuses it; a refused draft says why and stays. */
  confirmDraft(): void;
  /** Throws the standing draft away. False when there was none. */
  discardDraft(): boolean;
  /** Another tool was taken in hand, or none: a draft of the tool before it is gone. */
  toolChanged(): void;
  /** The draft that stands now, or null. */
  readonly draft: DraftState | null;
  /** Fingers on the map now. */
  readonly fingers: number;
  /** Where the pointer was last seen, in CSS pixels: the place for a refusal message. */
  readonly pointer: { readonly x: number; readonly y: number };
  /** Who holds the pointer now. */
  readonly dragKind: "tool" | "pan" | "press" | null;
  /**
   * Whether the pointer would take hold of the ground: "ready" while the space bar is held
   * and no button is down, "dragging" while the view is being dragged. For the pointer's look.
   */
  readonly grab: "none" | "ready" | "dragging";
  /** Which way the edge of the window moves the view now; both 0 when it does not. */
  readonly edge: { readonly right: number; readonly up: number };
}

type DragKind =
  /** The tool in hand draws. */
  | "tool"
  /** Left button with the inspect tool: a click until it moves, then a pan. */
  | "press"
  /** Right button: "cancel" until it moves, then a pan. */
  | "cancelOrPan"
  /** The view is being dragged: the right button after it moved, the middle button, or the left one with the space bar held. */
  | "pan";

interface Drag {
  readonly pointerId: number;
  kind: DragKind;
  readonly startX: number;
  readonly startY: number;
  lastX: number;
  lastY: number;
}

const IGNORED: PointerAnswer = { consumed: false, capture: null };
const USED: PointerAnswer = { consumed: true, capture: null };
const ACTIVATION_KEYS = new Set(["Space", "Enter"]);
const ALT_KEYS = new Set(["AltLeft", "AltRight"]);
/** Keys that go on beside a tool's drag: they move the view or are the tool's own, or change only what the map shows. Any other hotkey gives the drag up first. */
const KEEPS_TOOL_DRAG = new Set<HotkeyAction["kind"]>(["pan", "zoom", "toolRotate", "toolConfirm", "layerNext", "layerAt", "overview"]);
const SHIFT_KEYS = new Set(["ShiftLeft", "ShiftRight"]);
const COMMAND_KEYS = new Set(["MetaLeft", "MetaRight"]);
const NO_EDGE = { right: 0, up: 0 } as const;

export function createInputRouter(deps: RouterDeps): InputRouter {
  const { view, tools, shell } = deps;
  const tunables: InputTunables = { ...INPUT_TUNABLES, ...deps.tunables };
  const zoom = createZoomAccumulator(tunables);

  const touch = createTouchGestures(tunables);
  const wheelKind = createWheelReader(tunables);
  const edgeScroll = createEdgeScroll(tunables);

  let drag: Drag | null = null;
  /** The ends of the standing draft, in tiles: it belongs to the map, not to a pointer. */
  let draft: { readonly start: Tile; readonly end: Tile | null } | null = null;
  /** The last pointer on the map was a finger: nothing follows a finger that is not there. */
  let fingerLast = false;
  let mods: GestureMods = { flipBend: false };
  const pointer = { x: 0, y: 0 };
  /** Whether the pointer was last seen over the map, and the tile last given to the tool. */
  let pointerOnMap = false;
  let aimed: Tile | null = null;
  /** Held pan keys by code, with their direction. */
  const panKeys = new Map<string, { readonly right: number; readonly up: number }>();
  /** Shift is held: the pan keys move the view faster. */
  let fast = false;
  /** Which way the edge of the window moves the view. */
  let edge: { readonly right: number; readonly up: number } = NO_EDGE;
  /**
   * The pause key (the space bar) while it is held: its code, and whether a drag of the view
   * went with it. The pause is taken at its release, unless one did.
   */
  let pauseHeld: { readonly code: string; dragged: boolean } | null = null;

  const see = (event: { readonly x: number; readonly y: number; readonly onMap?: boolean }): void => {
    pointer.x = event.x;
    pointer.y = event.y;
    if (event.onMap !== undefined) pointerOnMap = event.onMap;
  };
  /** The tile under a point, remembered as the one the tool was told of. */
  const aim = (x: number, y: number): Tile | null => {
    aimed = view.pickTile(x, y);
    return aimed;
  };
  const aimAtNothing = (): null => {
    aimed = null;
    return null;
  };
  const setMods = (next: GestureMods, tell: boolean): void => {
    if (next.flipBend === mods.flipBend) return;
    mods = next;
    if (tell) tools.modifiers(mods);
  };
  const modsOf = (event: { readonly alt: boolean }): GestureMods => {
    setMods({ flipBend: event.alt }, false);
    return mods;
  };

  const applyPan = (): void => {
    let right = edge.right;
    let up = edge.up;
    for (const direction of panKeys.values()) {
      right += direction.right;
      up += direction.up;
    }
    const pace = tunables.panPace[deps.settings().panPace];
    view.setPanVelocity(Math.sign(right), Math.sign(up), panKeys.size > 0 && fast ? pace * tunables.fastPanFactor : pace);
  };
  const setFast = (held: boolean): void => {
    if (held === fast) return;
    fast = held;
    if (panKeys.size > 0) applyPan();
  };
  const dropPanKeys = (): void => {
    if (panKeys.size === 0) return;
    panKeys.clear();
    applyPan();
  };

  const draftState = (): DraftState | null =>
    draft === null ? null : { stretches: tools.stretches, points: draft.end === null ? 1 : 2 };
  const tellDraft = (): void => deps.onDraft?.(draftState());

  /** A tap, or a click while a draft stands, with a tool in hand: the draft's first end, its other end, or its new place. */
  const point = (tile: Tile): void => {
    aimed = tile;
    if (draft === null || !tools.stretches) {
      draft = { start: tile, end: null };
      tools.hover(tile, mods);
    } else if (draft.end === null) {
      draft = { start: draft.start, end: tile };
      tools.press(draft.start, mods);
      tools.drag(tile, mods);
    } else {
      draft = { start: draft.start, end: tile };
      tools.drag(tile, mods);
    }
    tellDraft();
  };

  const confirmDraft = (): void => {
    if (draft === null) return;
    const { start, end } = draft;
    const sends = tools.wouldSend;
    // The tools place it as they place the end of a mouse's gesture, or say why they do not.
    if (end === null) tools.confirm();
    else tools.release(end, mods);
    if (sends) {
      draft = null;
      aimed = null;
      tools.hover(null, mods);
      tellDraft();
    } else if (end !== null) {
      // Refused, and the reason was said: the draft stands as it stood, to be moved or thrown away.
      tools.press(start, mods);
      tools.drag(end, mods);
    }
  };

  const discardDraft = (): boolean => {
    if (draft === null) return false;
    if (draft.end !== null) tools.abort();
    draft = null;
    aimed = null;
    tools.hover(null, mods);
    tellDraft();
    return true;
  };

  /** What the fingers did (`touchGestures.ts`), applied to the view. A tap is the caller's. */
  const applyTouch = (outputs: readonly TouchOutput[]): void => {
    for (const output of outputs) {
      if (output.kind === "pan") {
        // The ground follows the fingers: the view moves the other way.
        view.panByPixels(-output.dx, -output.dy);
      } else if (output.kind === "zoom") {
        view.zoomStep(output.direction, output.x, output.y);
      } else if (output.kind === "turn") {
        view.rotateStep(output.direction === 1 ? tunables.twistTurn : (-tunables.twistTurn as 1 | -1));
        deps.onTwist?.(output.direction);
      }
    }
  };

  const touchDown = (event: PointerInput): PointerAnswer => {
    if (shell.modalOpen()) return event.onMap ? USED : IGNORED;
    // A mouse's gesture is under way: the finger waits until its button is released.
    if (drag !== null) return USED;
    if (!event.onMap) return IGNORED;
    // A third finger is not followed.
    if (!touch.down(event.pointerId, event.x, event.y)) return USED;
    fingerLast = true;
    return { consumed: true, capture: "take" };
  };

  const touchUp = (event: PointerInput): PointerAnswer => {
    if (!touch.has(event.pointerId)) return IGNORED;
    const outputs = touch.up(event.pointerId, event.x, event.y);
    // A finger that lifts over a panel, or while a dialog has opened, taps nothing.
    if (outputs.some((output) => output.kind === "tap") && event.onMap && !shell.modalOpen()) {
      see(event);
      if (!tools.inHand && deps.onTap?.(event.x, event.y) === true) return { consumed: true, capture: "release" };
      const tile = view.pickTile(event.x, event.y);
      if (!tools.inHand) tools.click(tile);
      else if (tile !== null) point(tile);
    }
    return { consumed: true, capture: "release" };
  };

  /** Escape, rule 5 of the architecture: the top layer, then the tool, then the menu. A standing draft goes before the tool does. */
  const escape = (): void => {
    if (!shell.modalOpen() && discardDraft()) return;
    if (shell.closeTopLayer()) return;
    if (tools.cancel()) return;
    shell.openMenu();
  };

  const run = (action: HotkeyAction, code: string): void => {
    switch (action.kind) {
      case "pan":
        panKeys.set(code, action);
        applyPan();
        return;
      case "zoom":
        view.zoomStep(action.direction);
        return;
      case "rotate":
        view.rotateStep(action.direction);
        return;
      case "toolRotate":
        tools.rotate();
        return;
      case "toolConfirm":
        if (draft === null) tools.confirm();
        else confirmDraft();
        return;
      case "escape":
        escape();
        return;
      case "pause":
        // Taken when the key is released: held, it lets the left button drag the view.
        pauseHeld = { code, dragged: false };
        return;
      default:
        shell.run(action);
    }
  };

  const endDrag = (): PointerAnswer => {
    drag = null;
    return { consumed: true, capture: "release" };
  };

  /** Gives a tool's drag up: nothing is placed or cleared, and the tool stays in hand. */
  const giveUpToolDrag = (): PointerAnswer => {
    const answer = endDrag();
    tools.abort();
    return answer;
  };

  const toPixels = (delta: number, mode: number): number =>
    mode === 1 ? delta * tunables.wheelLinePx : mode === 2 ? delta * tunables.wheelPagePx : delta;

  return {
    pointer,
    get dragKind() {
      if (drag === null) return null;
      return drag.kind === "cancelOrPan" ? "press" : drag.kind;
    },
    get grab() {
      if (drag?.kind === "pan") return "dragging";
      return pauseHeld !== null && drag === null ? "ready" : "none";
    },

    get edge() {
      return edge;
    },

    confirmDraft,
    discardDraft,
    toolChanged() {
      if (draft === null) return;
      draft = null;
      tellDraft();
    },
    get draft() {
      return draftState();
    },
    get fingers() {
      return touch.count;
    },

    pointerDown(event) {
      if (event.kind === "touch") return touchDown(event);
      see(event);
      fingerLast = false;
      // 1. A modal layer takes everything; its own controls work through the DOM.
      if (shell.modalOpen()) return event.onMap ? USED : IGNORED;
      // Fingers are on the map: one gesture at a time, the mouse waits until they have lifted.
      if (touch.count > 0) return USED;
      // 3. One drag at a time. Another button of the same pointer gives a tool's drag up; a
      // second pointer changes nothing.
      if (drag !== null) return drag.kind === "tool" && event.pointerId === drag.pointerId && event.button !== 0 ? giveUpToolDrag() : USED;
      // A press on a panel is the panel's.
      if (!event.onMap) return IGNORED;
      const start = { pointerId: event.pointerId, startX: event.x, startY: event.y, lastX: event.x, lastY: event.y };
      if (event.button === 0 && pauseHeld !== null) {
        // The space bar is held: the left button takes hold of the ground, whatever is in hand.
        drag = { ...start, kind: "pan" };
      } else if (event.button === 0) {
        if (tools.inHand && draft !== null) {
          // A draft stands: the click points, as a tap would, and builds nothing.
          const tile = aim(event.x, event.y);
          if (tile !== null) point(tile);
          return USED;
        }
        if (tools.inHand) {
          // 4. The tool in hand.
          drag = { ...start, kind: "tool" };
          tools.press(aim(event.x, event.y), modsOf(event));
        } else {
          // 5. The camera, unless it turns out to be a click.
          drag = { ...start, kind: "press" };
        }
      } else if (event.button === 2) {
        drag = { ...start, kind: "cancelOrPan" };
      } else if (event.button === 1) {
        // The middle button has no click of its own: it holds the ground from the first pixel.
        drag = { ...start, kind: "pan" };
      } else {
        return IGNORED;
      }
      return { consumed: true, capture: "take" };
    },

    pointerMove(event) {
      if (event.kind === "touch") {
        if (!touch.has(event.pointerId)) return IGNORED;
        applyTouch(touch.move(event.pointerId, event.x, event.y));
        return USED;
      }
      see(event);
      fingerLast = false;
      if (drag === null) {
        if (shell.modalOpen()) return IGNORED;
        // A draft stands where it was put: no second ghost follows the mouse.
        if (draft !== null) return IGNORED;
        // No button down: the ghost of the tool in hand follows the pointer over the map.
        tools.hover(event.onMap ? aim(event.x, event.y) : aimAtNothing(), modsOf(event));
        return IGNORED;
      }
      if (event.pointerId !== drag.pointerId) return USED;
      if (drag.kind === "tool") {
        // A browser reports a second mouse button as a move that names it: the right or the
        // middle button, pressed in mid-drag, gives the drag up.
        if (event.button > 0) return giveUpToolDrag();
        // A drag that began on the map goes on over panels and outside the window, but it
        // ends where the map was last under the pointer: nothing is aimed at a hidden tile.
        if (event.onMap) tools.drag(aim(event.x, event.y), modsOf(event));
        return USED;
      }
      if (drag.kind === "press" || drag.kind === "cancelOrPan") {
        if (Math.hypot(event.x - drag.startX, event.y - drag.startY) <= tunables.clickSlopPx) return USED;
        drag.kind = "pan";
      }
      if (drag.kind === "pan") {
        // The ground follows the pointer: the view moves the other way.
        view.panByPixels(drag.lastX - event.x, drag.lastY - event.y);
        drag.lastX = event.x;
        drag.lastY = event.y;
        // A drag went with the held space bar: its release is no pause.
        if (pauseHeld !== null && Math.hypot(event.x - drag.startX, event.y - drag.startY) > tunables.spaceDragSlopPx) pauseHeld.dragged = true;
      }
      return USED;
    },

    pointerUp(event) {
      if (event.kind === "touch") return touchUp(event);
      see(event);
      if (drag === null || event.pointerId !== drag.pointerId) return drag === null ? IGNORED : USED;
      const kind = drag.kind;
      const answer = endDrag();
      if (kind === "tool") {
        // Let go over a panel or outside the window: the drag is given up.
        if (event.onMap) tools.release(aim(event.x, event.y), modsOf(event));
        else if (tools.letGoOffMap === undefined) tools.abort();
        else tools.letGoOffMap();
      } else if (kind === "press") {
        tools.click(view.pickTile(event.x, event.y));
      } else if (kind === "cancelOrPan") {
        // A right click without a drag steps back one level: a standing draft, else the top layer (the tool before a tray or a panel), else the tool.
        if (!discardDraft() && !shell.closeTopLayer()) tools.cancel();
      }
      return answer;
    },

    pointerCancel(event) {
      if (touch.has(event.pointerId)) {
        touch.cancel(event.pointerId);
        return { consumed: true, capture: "release" };
      }
      if (drag === null || event.pointerId !== drag.pointerId) return IGNORED;
      const kind = drag.kind;
      const answer = endDrag();
      if (kind === "tool") tools.abort();
      return answer;
    },

    wheel(event) {
      see(event);
      // Under an open window the map stands still. What the window itself can scroll, it scrolls.
      if (shell.modalOpen()) return event.ctrl || event.over !== "scrollable";
      const now = deps.now();
      if (event.ctrl) {
        // A pinch always zooms, whatever the setting and whatever lies under it.
        const step = zoom.feed(toPixels(event.deltaY, event.deltaMode) * tunables.pinchGain, now);
        if (step !== 0) view.zoomStep(step, event.x, event.y);
        return true;
      }
      // A scroll over a panel that can scroll scrolls the panel.
      if (event.over === "scrollable") return false;
      const setting = deps.settings().scrollGesture;
      // "auto": two fingers on a surface push the ground, a wheel's notch zooms.
      const moves = setting === "pan" || (setting === "auto" && wheelKind.read({ deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode, notches: event.notches ?? null }, now) === "surface");
      if (moves) {
        view.panByPixels(toPixels(event.deltaX, event.deltaMode), toPixels(event.deltaY, event.deltaMode));
        return true;
      }
      const step = zoom.feed(toPixels(event.deltaY, event.deltaMode), now);
      if (step !== 0) view.zoomStep(step, event.x, event.y);
      return true;
    },

    keyDown(event) {
      // 2. In a text field every key is text; the quick save's chord writes nothing there and saves.
      if (event.focus === "text" && findHotkey(["map"], { code: event.code, shift: event.shift, mod: event.ctrl || event.meta })?.action.kind !== "quickSave") return false;
      if (ALT_KEYS.has(event.code)) {
        setMods({ flipBend: event.alt }, true);
        return false;
      }
      // Space and Enter on a focused button press that button, not the game's hotkey.
      if (event.focus === "control" && ACTIVATION_KEYS.has(event.code)) return false;
      if (SHIFT_KEYS.has(event.code)) {
        setFast(true);
        return false;
      }
      // While the command key of a Mac is down the system tells of no other key's release: a
      // pan key held now would move the view for ever.
      if (COMMAND_KEYS.has(event.code)) {
        dropPanKeys();
        return false;
      }
      const live = liveContexts({ modal: shell.modalOpen(), toolInHand: tools.inHand, trayOpen: shell.trayOpen() });
      const mod = event.ctrl || event.meta;
      let hotkey = findHotkey(live, { code: event.code, shift: event.shift, mod });
      if (hotkey === undefined && event.shift) {
        // Shift beside a pan key is a faster pace, not another key.
        const plain = findHotkey(live, { code: event.code, shift: false, mod });
        if (plain?.action.kind === "pan") hotkey = plain;
      }
      setFast(event.shift);
      if (hotkey === undefined) return false;
      // A key that is held down repeats; only the first press counts.
      if (event.repeat) return true;
      // A tool's drag does not go on under a turned view, a pause or another tool.
      if (drag?.kind === "tool" && !KEEPS_TOOL_DRAG.has(hotkey.action.kind)) {
        drag = null;
        tools.abort();
        // Escape steps back one level, and the drag was that level: the tool stays in hand.
        if (hotkey.action.kind === "escape") return true;
      }
      run(hotkey.action, event.code);
      return true;
    },

    keyUp(event) {
      if (SHIFT_KEYS.has(event.code)) {
        setFast(event.shift);
        return false;
      }
      if (ALT_KEYS.has(event.code)) {
        setMods({ flipBend: event.alt }, true);
        return false;
      }
      if (panKeys.delete(event.code)) {
        applyPan();
        return true;
      }
      if (pauseHeld?.code === event.code) {
        const dragged = pauseHeld.dragged;
        pauseHeld = null;
        // The bar was pressed and let go with no drag between: the pause. Under a dialog that opened meanwhile it is nothing.
        if (!dragged && !shell.modalOpen()) shell.run({ kind: "pause" });
        return true;
      }
      return false;
    },

    blur() {
      fast = false;
      edgeScroll.reset();
      if (panKeys.size > 0 || edge !== NO_EDGE) {
        panKeys.clear();
        edge = NO_EDGE;
        applyPan();
      }
      // The pointer is wherever the other window has it.
      pointerOnMap = false;
      setMods({ flipBend: false }, true);
      // A space bar whose release the window did not see pauses nothing.
      pauseHeld = null;
      zoom.reset();
      wheelKind.reset();
      // Fingers are forgotten; a draft stays, it belongs to the map.
      touch.reset();
      if (drag !== null) {
        const kind = drag.kind;
        drag = null;
        if (kind === "tool") tools.abort();
      }
    },

    frame() {
      const modal = shell.modalOpen();
      if (modal) dropPanKeys();
      // Only a mouse that rests over the map, with no button down or with a tool drawing.
      const may = !modal && deps.bounds !== undefined && deps.settings().edgeScroll && pointerOnMap && !fingerLast && touch.count === 0 && (drag === null || drag.kind === "tool");
      const next = edgeScroll.read(may && deps.bounds !== undefined ? deps.bounds() : null, pointer.x, pointer.y, deps.now());
      if (next.right === edge.right && next.up === edge.up) return;
      edge = next.right === 0 && next.up === 0 ? NO_EDGE : next;
      applyPan();
    },

    reaim() {
      // A draft keeps its tiles while the view moves under it, and nothing is aimed at where a finger was.
      if (draft !== null || fingerLast) return;
      if (!pointerOnMap || !tools.inHand || shell.modalOpen() || (drag !== null && drag.kind !== "tool")) return;
      const tile = view.pickTile(pointer.x, pointer.y);
      if (tile === aimed || (tile !== null && aimed !== null && tile.x === aimed.x && tile.y === aimed.y)) return;
      aimed = tile;
      if (drag === null) tools.hover(tile, mods);
      else tools.drag(tile, mods);
    },
  };
}
