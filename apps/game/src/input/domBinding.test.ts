// The DOM side of the router with stand-ins for the canvas and the window: capture is
// taken and released as the router says, defaults are prevented only for used events.
import { describe, expect, it } from "vitest";

import { bindInput, focusKind, pointerKind, scrollableUnder, type EventSource, type MapSurface } from "./domBinding";
import type { InputRouter, PointerInput } from "./router";

type Handler = (event: Record<string, unknown>) => void;

function source(): EventSource & { fire(type: string, event: Record<string, unknown>): boolean; readonly types: string[] } {
  const handlers = new Map<string, Handler>();
  return {
    addEventListener: (type, listener) => void handlers.set(type, listener as unknown as Handler),
    removeEventListener: (type) => void handlers.delete(type),
    fire(type, event) {
      let prevented = false;
      handlers.get(type)?.({ cancelable: true, preventDefault: () => (prevented = true), ...event });
      return prevented;
    },
    get types() {
      return [...handlers.keys()].sort();
    },
  };
}

const element = (tag: string, attributes: Record<string, string> = {}, more: object = {}): Element =>
  ({ tagName: tag.toUpperCase(), getAttribute: (name: string) => attributes[name] ?? null, parentElement: null, ...more }) as unknown as Element;

function setup(answers: Partial<InputRouter> = {}, justLeft?: (x: number, y: number) => boolean) {
  const seen: unknown[] = [];
  const captures: string[] = [];
  const base = source();
  const surface: MapSurface & ReturnType<typeof source> = Object.assign(base, {
    setPointerCapture: (id: number) => void captures.push(`take ${id}`),
    releasePointerCapture: (id: number) => void captures.push(`release ${id}`),
  });
  const win = source();
  let focused: Element | null = null;
  const used = { consumed: true, capture: null } as const;
  const router = {
    pointerDown: (event) => (seen.push(["down", event]), { consumed: true, capture: "take" }),
    pointerMove: (event) => (seen.push(["move", event]), used),
    pointerUp: (event) => (seen.push(["up", event]), { consumed: true, capture: "release" }),
    pointerCancel: (event) => (seen.push(["cancel", event]), { consumed: true, capture: "release" }),
    wheel: (event) => (seen.push(["wheel", event]), true),
    keyDown: (event) => (seen.push(["keydown", event]), event.code === "Space"),
    keyUp: (event) => (seen.push(["keyup", event]), false),
    blur: () => void seen.push(["blur"]),
    pointer: { x: 0, y: 0 },
    dragKind: null,
    ...answers,
  } as InputRouter;
  const unbind = bindInput(router, { surface, window: win, activeElement: () => focused, ...(justLeft === undefined ? {} : { justLeft }) });
  return {
    surface, win, seen, captures, unbind,
    focus: (next: Element | null): void => {
      focused = next;
    },
  };
}

describe("input binding", () => {
  it("drops a press at a place a notice has just left: it is neither built on nor selected", () => {
    const { surface, seen, captures } = setup({}, (x) => x < 100);
    const press = { pointerId: 7, button: 0, clientY: 40, target: surface, shiftKey: false, altKey: false };
    expect(surface.fire("pointerdown", { ...press, clientX: 30 })).toBe(true);
    expect([seen, captures]).toEqual([[], []]);
    // The right button still puts a tool down there, and a press beside it is the map's.
    surface.fire("pointerdown", { ...press, clientX: 30, button: 2 });
    surface.fire("pointerdown", { ...press, clientX: 130 });
    expect(seen).toHaveLength(2);
  });

  it("describes pointer events to the router and applies capture as it answers", () => {
    const { surface, seen, captures } = setup();
    const prevented = surface.fire("pointerdown", { pointerId: 7, button: 0, clientX: 30, clientY: 40, target: surface, shiftKey: true, altKey: false });
    expect(prevented).toBe(true);
    expect(seen).toEqual([["down", { pointerId: 7, kind: "mouse", button: 0, x: 30, y: 40, onMap: true, shift: true, alt: false }]]);
    // Captured, the pointer goes on reporting to the surface while it is over a panel.
    surface.fire("pointermove", { pointerId: 7, button: -1, clientX: 900, clientY: 700, target: surface, shiftKey: false, altKey: true });
    surface.fire("pointerup", { pointerId: 7, button: 0, clientX: 900, clientY: 700, target: surface, shiftKey: false, altKey: false });
    surface.fire("pointercancel", { pointerId: 8 });
    expect(captures).toEqual(["take 7", "release 7", "release 8"]);
    expect(surface.fire("contextmenu", {})).toBe(true);
    // Otherwise the press comes again as a click, on the panel that it has just opened.
    expect(surface.fire("touchend", {})).toBe(true);
  });

  it("passes the pointer's kind on: a finger and a pen by name, anything else as a mouse", () => {
    const { surface, seen } = setup();
    const down = (pointerType: string | undefined): void => void surface.fire("pointerdown", { pointerId: 1, pointerType, button: 0, clientX: 1, clientY: 2, target: surface, shiftKey: false, altKey: false });
    down("touch");
    down("pen");
    down("mouse");
    down("");
    down(undefined);
    expect(seen.map((entry) => ((entry as [string, PointerInput])[1]).kind)).toEqual(["touch", "pen", "mouse", "mouse", "mouse"]);
    expect([pointerKind("touch"), pointerKind("pen"), pointerKind("eraser")]).toEqual(["touch", "pen", "mouse"]);
  });

  it("asks the page what lies under a captured pointer: a panel and the outside of the window are not the map", () => {
    const seen: unknown[] = [];
    const base = source();
    const held = new Set<number>();
    const surface: MapSurface & ReturnType<typeof source> = Object.assign(base, {
      setPointerCapture: (id: number) => void held.add(id),
      releasePointerCapture: (id: number) => void held.delete(id),
      hasPointerCapture: (id: number) => held.has(id),
    });
    const panel = element("div");
    const router = {
      pointerDown: () => ({ consumed: true, capture: "take" }),
      pointerMove: (event: PointerInput) => (seen.push(event.onMap), { consumed: true, capture: null }),
      pointerUp: (event: PointerInput) => (seen.push(event.onMap), { consumed: true, capture: "release" }),
      pointer: { x: 0, y: 0 },
      dragKind: null,
    } as unknown as InputRouter;
    // The dock lies below y = 700; left of x = 0 there is no page.
    bindInput(router, { surface, window: source(), activeElement: () => null, elementAt: (x, y) => (x < 0 ? null : y > 700 ? panel : surface) });
    const move = (clientX: number, clientY: number): void => void surface.fire("pointermove", { pointerId: 7, button: -1, clientX, clientY, target: surface, shiftKey: false, altKey: false });
    // Without capture the target is believed.
    move(30, 750);
    surface.fire("pointerdown", { pointerId: 7, button: 0, clientX: 30, clientY: 40, target: surface, shiftKey: false, altKey: false });
    move(300, 400);
    move(300, 750);
    move(-80, 400);
    surface.fire("pointerup", { pointerId: 7, button: 0, clientX: -80, clientY: 400, target: surface, shiftKey: false, altKey: false });
    expect(seen).toEqual([true, true, false, false, false]);
  });

  it("tells the router what a wheel is over, and prevents the default only when it was used", () => {
    const { win, surface, seen } = setup();
    expect(win.fire("wheel", { clientX: 5, clientY: 6, deltaX: 1, deltaY: -2, deltaMode: 0, ctrlKey: true, target: surface })).toBe(true);
    expect(seen).toEqual([["wheel", { x: 5, y: 6, deltaX: 1, deltaY: -2, deltaMode: 0, ctrl: true, over: "map", notches: null }]]);
    // The legacy notch count travels with the event where the browser gives it.
    win.fire("wheel", { clientX: 5, clientY: 6, deltaX: 0, deltaY: 100, deltaMode: 0, ctrlKey: false, wheelDeltaY: -120, target: surface });
    expect(seen[1]).toEqual(["wheel", { x: 5, y: 6, deltaX: 0, deltaY: 100, deltaMode: 0, ctrl: false, over: "map", notches: -120 }]);
    const refused = setup({ wheel: () => false });
    expect(refused.win.fire("wheel", { clientX: 0, clientY: 0, deltaX: 0, deltaY: 9, deltaMode: 0, ctrlKey: false, target: null })).toBe(false);
  });

  it("finds a panel that can scroll above the wheel's target", () => {
    const style = (found: Element): { overflowY: string } => ({ overflowY: (found as unknown as { overflowY?: string }).overflowY ?? "visible" });
    const body = element("div", {}, { overflowY: "auto", scrollHeight: 500, clientHeight: 200 });
    const short = element("div", {}, { overflowY: "auto", scrollHeight: 200, clientHeight: 200 });
    const line = element("p", {}, { parentElement: body });
    const other = element("p", {}, { parentElement: short });
    expect(scrollableUnder(line, null, style)).toBe(true);
    expect(scrollableUnder(other, null, style)).toBe(false);
    expect(scrollableUnder(null, null, style)).toBe(false);
  });

  it("reports where the focus is with every key, and prevents the default of used keys only", () => {
    const { win, seen, focus } = setup();
    expect(win.fire("keydown", { code: "Space", repeat: false, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false })).toBe(true);
    focus(element("input", { type: "text" }));
    expect(win.fire("keydown", { code: "KeyW", repeat: false, shiftKey: false, altKey: false, ctrlKey: false, metaKey: true })).toBe(false);
    win.fire("keyup", { code: "KeyW", repeat: false, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false });
    win.fire("blur", {});
    expect(seen.map((entry) => (entry as [string, { focus?: string }])[1]?.focus ?? (entry as [string])[0])).toEqual(["none", "text", "text", "blur"]);
  });

  it("tells text fields, buttons and everything else apart", () => {
    expect(focusKind(null)).toBe("none");
    expect(focusKind(element("input"))).toBe("text");
    expect(focusKind(element("input", { type: "search" }))).toBe("text");
    expect(focusKind(element("input", { type: "checkbox" }))).toBe("control");
    expect(focusKind(element("input", { type: "range" }))).toBe("text"); // the arrows move a slider
    expect(focusKind(element("textarea"))).toBe("text");
    expect(focusKind(element("div", { contenteditable: "true" }))).toBe("text");
    expect(focusKind(element("button"))).toBe("control");
    expect(focusKind(element("div", { role: "button" }))).toBe("control");
    expect(focusKind(element("canvas"))).toBe("none");
  });

  it("removes every listener when unbound", () => {
    const { surface, win, unbind } = setup();
    expect(surface.types).toEqual(["contextmenu", "mousedown", "pointercancel", "pointerdown", "pointerleave", "pointermove", "pointerup", "touchend"]);
    expect(win.types).toEqual(["blur", "keydown", "keyup", "wheel"]);
    unbind();
    expect(surface.types).toEqual([]);
    expect(win.types).toEqual([]);
  });
});
