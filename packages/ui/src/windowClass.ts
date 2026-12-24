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

import { signal } from "@preact/signals";

export type WindowClass = "tall" | "low" | "full";

const MARK = "data-rc-window";

function read(): WindowClass {
  const mark = typeof document === "undefined" ? null : document.documentElement.getAttribute(MARK);
  return mark === "tall" || mark === "low" ? mark : "full";
}

/** The window class as the page's mark says it; "full" without a mark. */
export const windowClass = signal<WindowClass>(read());

/** True while the page's window is a low one. Read at the moment of a press, not while drawing. */
export function lowWindow(): boolean {
  return read() === "low";
}

/** True while the page's window is a tall one. Read at the moment of a press, not while drawing. */
export function tallWindow(): boolean {
  return read() === "tall";
}

/** Keeps `windowClass` in step with the page's mark. Returns "stop". */
export function watchWindowClass(): () => void {
  windowClass.value = read();
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => undefined;
  const observer = new MutationObserver(() => {
    windowClass.value = read();
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: [MARK] });
  return () => {
    observer.disconnect();
  };
}
