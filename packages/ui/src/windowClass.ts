// What the page says about its window. The shell measures the part of the page the browser
// really shows and marks the root element with `data-rc-window`: "tall" when it is narrower
// than 500 px (a phone held upright), "low" when it is not narrow and lower than 500 px (a
// phone held sideways), "full" otherwise. The style sheets hang the compact and the upright
// arrangement on that mark (theme.css). The size alone decides: never the device, and never
// the kind of pointer.
//
// Two ways to ask. `lowWindow()` reads the mark at the moment of a press. `windowClass` is a
// signal for what is drawn differently, kept in step with the mark by `watchWindowClass`
// while an interface is mounted: the upright arrangement puts panels in other places, which
// a style sheet alone cannot do.

import { batch, signal } from "@preact/signals";

export type WindowClass = "tall" | "low" | "full";

const MARK = "data-rc-window";
const HELD = "data-rc-held";

function read(): WindowClass {
  const mark = typeof document === "undefined" ? null : document.documentElement.getAttribute(MARK);
  return mark === "tall" || mark === "low" ? mark : "full";
}

/** The window class as the page's mark says it; "full" without a mark. */
export const windowClass = signal<WindowClass>(read());

const readHeld = (): boolean => typeof document !== "undefined" && read() === "full" && document.documentElement.getAttribute(HELD) === "upright";

/** A full window higher than it is wide, no wider than a tablet: time then stands at the thumb. */
export const heldUpright = signal<boolean>(readHeld());

/** True while the page's window is a low one. Read at the moment of a press, not while drawing. */
export function lowWindow(): boolean {
  return read() === "low";
}

/** True while the page's window is a tall one. Read at the moment of a press, not while drawing. */
export function tallWindow(): boolean {
  return read() === "tall";
}

/** Keeps `windowClass` and `heldUpright` in step with the page's marks. Returns "stop". */
export function watchWindowClass(): () => void {
  const follow = (): void => {
    batch(() => {
      windowClass.value = read();
      heldUpright.value = readHeld();
    });
  };
  follow();
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => undefined;
  const observer = new MutationObserver(follow);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: [MARK, HELD] });
  return () => {
    observer.disconnect();
  };
}
