// The thin DOM side of the input router: browser events in, plain descriptions out, and
// the router's answers applied (pointer capture on the map surface, default prevention).
// No decision is taken here; `router.ts` takes them all.

import type { InputRouter, KeyInput, PointerAnswer, PointerInput, PointerKind } from "./router";

type Listener = (event: never) => void;

/** The part of an element or a window this file uses; tests pass small stand-ins. */
export interface EventSource {
  addEventListener(type: string, listener: Listener, options?: { passive?: boolean; capture?: boolean }): void;
  removeEventListener(type: string, listener: Listener, options?: { capture?: boolean }): void;
}

export interface MapSurface extends EventSource {
  setPointerCapture(pointerId: number): void;
  releasePointerCapture(pointerId: number): void;
  hasPointerCapture?(pointerId: number): boolean;
}

export interface InputBindingOptions {
  /** The map canvas: the one element whose pointer events are the map's. */
  readonly surface: MapSurface;
  /** The window: wheel and keys arrive here wherever the pointer or the focus is. */
  readonly window: EventSource;
  /** The element that has the keyboard focus, or null. */
  readonly activeElement: () => Element | null;
  /** The computed style of an element; the page's own by default. */
  readonly styleOf?: (element: Element) => { readonly overflowY: string };
  /**
   * The topmost element at a point of the window, or null outside it; the page's own by
   * default. While the map holds the pointer, every event names the map as its target: this
   * tells whether the pointer is really over it.
   */
  readonly elementAt?: (x: number, y: number) => unknown;
  /** Whether a notice stood at this point until a moment ago (`vacated.ts`): a press there was meant for it, not for the map. */
  readonly justLeft?: (x: number, y: number) => boolean;
}

/** The browser's name for the pointer; one it does not name (an empty string, an older engine) is a mouse. */
export function pointerKind(pointerType: string | undefined): PointerKind {
  return pointerType === "touch" || pointerType === "pen" ? pointerType : "mouse";
}

const TEXT_INPUT_TYPES = new Set(["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"]);

/** Where the keyboard focus is, for the router's text-field and button rules. */
export function focusKind(element: Element | null): KeyInput["focus"] {
  if (element === null) return "none";
  const tag = element.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return "text";
  if (tag === "input") {
    const type = (element.getAttribute("type") ?? "text").toLowerCase();
    // A slider that has the keyboard is moved with the arrows, Home and End: like a text
    // field it takes every key, so that none of them also turns the view.
    if (type === "range") return "text";
    return TEXT_INPUT_TYPES.has(type) ? "control" : "text";
  }
  const editable = element.getAttribute("contenteditable");
  if (editable !== null && editable !== "false") return "text";
  if (tag === "button" || tag === "a" || tag === "summary" || element.getAttribute("role") === "button") return "control";
  return "none";
}

/** Whether a wheel over `target` belongs to a panel that can scroll in the wheel's direction. */
export function scrollableUnder(target: Element | null, surface: unknown, style: (element: Element) => { readonly overflowY: string }): boolean {
  for (let element = target; element !== null && element !== surface; element = element.parentElement) {
    const overflow = style(element).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && element.scrollHeight > element.clientHeight) return true;
  }
  return false;
}

/** Connects the router to the page. Returns "disconnect". */
export function bindInput(router: InputRouter, options: InputBindingOptions): () => void {
  const { surface } = options;
  const isSurface = (target: unknown): boolean => target === surface;
  const isElement = (target: unknown): target is Element => typeof (target as { tagName?: unknown } | null)?.tagName === "string";
  const styleOf = options.styleOf ?? ((element: Element) => getComputedStyle(element));

  const elementAt = options.elementAt ?? (typeof document === "undefined" ? null : (x: number, y: number): unknown => document.elementFromPoint(x, y));
  // With pointer capture the target stays the surface over panels and outside the window
  // too: there the page is asked what really lies under the pointer.
  const overMap = (event: PointerEvent): boolean => {
    if (!isSurface(event.target)) return false;
    if (elementAt === null || surface.hasPointerCapture?.(event.pointerId) !== true) return true;
    return isSurface(elementAt(event.clientX, event.clientY));
  };
  const pointerInput = (event: PointerEvent): PointerInput => ({
    pointerId: event.pointerId, kind: pointerKind(event.pointerType), button: event.button, x: event.clientX, y: event.clientY,
    onMap: overMap(event), shift: event.shiftKey, alt: event.altKey,
  });
  const apply = (event: PointerEvent, answer: PointerAnswer): void => {
    if (answer.capture === "take") surface.setPointerCapture(event.pointerId);
    else if (answer.capture === "release" && surface.hasPointerCapture?.(event.pointerId) !== false) surface.releasePointerCapture(event.pointerId);
    if (answer.consumed && event.cancelable) event.preventDefault();
  };
  const keyInput = (event: KeyboardEvent): KeyInput => ({
    code: event.code, repeat: event.repeat, shift: event.shiftKey, alt: event.altKey, ctrl: event.ctrlKey, meta: event.metaKey,
    focus: focusKind(options.activeElement()),
  });

  const onPointerDown = (event: PointerEvent): void => {
    if (event.button === 0 && options.justLeft?.(event.clientX, event.clientY) === true) {
      if (event.cancelable) event.preventDefault();
      return;
    }
    apply(event, router.pointerDown(pointerInput(event)));
  };
  const onPointerMove = (event: PointerEvent): void => apply(event, router.pointerMove(pointerInput(event)));
  const onPointerUp = (event: PointerEvent): void => apply(event, router.pointerUp(pointerInput(event)));
  const onPointerCancel = (event: PointerEvent): void => apply(event, router.pointerCancel({ pointerId: event.pointerId }));
  const onPointerLeave = (event: PointerEvent): void => {
    // The pointer left the map with no button down: the ghost goes away.
    if (router.dragKind === null) router.pointerMove({ ...pointerInput(event), onMap: false });
  };
  // The right button cancels and pans; the browser's menu would get in the way.
  const onContextMenu = (event: Event): void => event.preventDefault();
  // The middle button drags the map: the browser's own scrolling by that button (it starts
  // at the mouse event, not at the pointer event) would move the page under it.
  const onMouseDown = (event: MouseEvent): void => {
    if (event.button === 1 && event.cancelable) event.preventDefault();
  };
  // After a finger's press on the map the browser plays the same press again as a mouse would, and that click goes to
  // whatever lies there by then: a panel this very press has opened, and its link would answer. The map lives by pointer events.
  const onTouchEnd = (event: Event): void => {
    if (event.cancelable) event.preventDefault();
  };
  const onWheel = (event: WheelEvent): void => {
    const target = isElement(event.target) ? event.target : null;
    const over = isSurface(event.target) ? "map" : scrollableUnder(target, surface, styleOf) ? "scrollable" : "panel";
    // The legacy notch count is not in every browser's event, and not in the standard's type.
    const legacy = (event as { readonly wheelDeltaY?: unknown }).wheelDeltaY;
    const used = router.wheel({
      x: event.clientX, y: event.clientY, deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode, ctrl: event.ctrlKey, over,
      notches: typeof legacy === "number" ? legacy : null,
    });
    if (used && event.cancelable) event.preventDefault();
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (router.keyDown(keyInput(event))) event.preventDefault();
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    router.keyUp(keyInput(event));
  };
  const onBlur = (): void => router.blur();

  const surfaceEvents: readonly (readonly [string, Listener])[] = [
    ["pointerdown", onPointerDown as Listener], ["pointermove", onPointerMove as Listener], ["pointerup", onPointerUp as Listener],
    ["pointercancel", onPointerCancel as Listener], ["pointerleave", onPointerLeave as Listener], ["contextmenu", onContextMenu as Listener],
    ["mousedown", onMouseDown as Listener], ["touchend", onTouchEnd as Listener],
  ];
  for (const [type, listener] of surfaceEvents) surface.addEventListener(type, listener);
  // Not passive: the router must be able to stop the page from zooming on a pinch.
  options.window.addEventListener("wheel", onWheel as Listener, { passive: false });
  options.window.addEventListener("keydown", onKeyDown as Listener);
  options.window.addEventListener("keyup", onKeyUp as Listener);
  options.window.addEventListener("blur", onBlur as Listener);

  return () => {
    for (const [type, listener] of surfaceEvents) surface.removeEventListener(type, listener);
    options.window.removeEventListener("wheel", onWheel as Listener);
    options.window.removeEventListener("keydown", onKeyDown as Listener);
    options.window.removeEventListener("keyup", onKeyUp as Listener);
    options.window.removeEventListener("blur", onBlur as Listener);
  };
}
