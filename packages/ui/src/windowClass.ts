// What the page says about its window. The shell measures the part of the page the browser
// really shows and, when that is lower than its bound (500 px), marks the root element with
// `data-rc-window="low"`; the style sheets hang the compact arrangement on that mark
// (theme.css). The few places where a press does something else in a low window ask here.
// The size alone decides: never the device, and never the kind of pointer.

/** True while the page's window is a low one. Read at the moment of a press, not while drawing. */
export function lowWindow(): boolean {
  return typeof document !== "undefined" && document.documentElement.getAttribute("data-rc-window") === "low";
}
