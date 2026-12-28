// The browser side of the page's box (`viewBox.ts`): reads what the browser reports, and
// writes the answer where the style sheets find it.
//
//   on the root element   --rc-view-left, --rc-view-top, --rc-view-width, --rc-view-height
//                         the box in CSS pixels: the map canvas and `#ui-root` take it
//                         --rc-safe-top, -right, -bottom, -left
//                         how far a control keeps from each edge of the box
//                         data-rc-window="tall" | "low" | "full"
//                         the window class; the interface's compact arrangement hangs on
//                         "low", its upright one on "tall"
//                         data-rc-held="upright" | "no"
//                         a full window the shape of a tablet held upright
//
// The box is measured again whenever the window or its visible part changes (the window's
// `resize`, `load` and `pageshow`, the visual viewport's `resize` and `scroll`, a turn of the device), and whoever
// asked is told when it changed: the game resizes its view then, through the same call as
// for a resized window.
//
// With `debug=1` in the address one small line at the top edge shows the reported numbers
// (`factsLine`), for a photograph of a device: emulation cannot tell what a phone's browser
// reports.

import { WINDOW_TUNABLES, type WindowTunables } from "./tunables";
import { factsLine, fitViewBox, heldUpright, sameBox, windowClassOf, type Edges, type ViewBox, type ViewportReport, type VisualReport, type WindowClass } from "./viewBox";

type Listener = () => void;

/** The part of an event target this file uses; tests pass small stand-ins. */
export interface Listenable {
  addEventListener(type: string, listener: Listener): void;
}

export interface PageBoxPorts {
  /** The window: its `resize`, `orientationchange`, `load` and `pageshow`. */
  readonly window: Listenable;
  /** `window.visualViewport`, or null where there is none: its `resize` and `scroll`. */
  readonly visual: Listenable | null;
  /** What the browser reports now. */
  readonly read: () => ViewportReport;
  /** Sets a custom property and an attribute on the root element. */
  readonly setProperty: (name: string, value: string) => void;
  readonly setAttribute: (name: string, value: string) => void;
  /** Shows the line of reported numbers; absent when nobody asked for it. */
  readonly showFacts?: (line: string) => void;
  readonly tunables?: WindowTunables;
}

export interface PageBox {
  readonly box: ViewBox;
  readonly windowClass: WindowClass;
  /** Calls `listener` after the box has changed and the style sheets know. Returns "stop". */
  onChange(listener: Listener): () => void;
  /** Measures again now. */
  refresh(): void;
}

const px = (value: number): string => `${String(value)}px`;

export function startPageBox(ports: PageBoxPorts): PageBox {
  const tunables = ports.tunables ?? WINDOW_TUNABLES;
  const listeners = new Set<Listener>();
  let box: ViewBox | null = null;

  const apply = (next: ViewBox): void => {
    ports.setProperty("--rc-view-left", px(next.left));
    ports.setProperty("--rc-view-top", px(next.top));
    ports.setProperty("--rc-view-width", px(next.width));
    ports.setProperty("--rc-view-height", px(next.height));
    ports.setProperty("--rc-safe-top", px(next.safe.top));
    ports.setProperty("--rc-safe-right", px(next.safe.right));
    ports.setProperty("--rc-safe-bottom", px(next.safe.bottom));
    ports.setProperty("--rc-safe-left", px(next.safe.left));
    ports.setAttribute("data-rc-window", windowClassOf(next, tunables));
    ports.setAttribute("data-rc-held", heldUpright(next, tunables) ? "upright" : "no");
  };
  const measure = (): ViewBox => {
    const report = ports.read();
    const next = fitViewBox(report, box, tunables);
    const changed = !sameBox(box, next);
    box = next;
    if (changed) apply(next);
    ports.showFacts?.(factsLine(report, next, tunables));
    if (changed) for (const listener of [...listeners]) listener();
    return next;
  };

  // The box in use is `box`, set before anybody is told: a listener that asks finds the new one.
  measure();
  const refresh = (): void => void measure();
  const inUse = (): ViewBox => box ?? measure();
  // `load` and `pageshow` as well: a phone's browser may settle its bars after the first
  // measurement without a `resize` (not checked on a device; it costs four numbers read).
  for (const type of ["resize", "orientationchange", "load", "pageshow"]) ports.window.addEventListener(type, refresh);
  ports.visual?.addEventListener("resize", refresh);
  ports.visual?.addEventListener("scroll", refresh);

  return {
    get box() {
      return inUse();
    },
    get windowClass() {
      return windowClassOf(inUse(), tunables);
    },
    onChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    refresh,
  };
}

let page: PageBox | null = null;

/**
 * The box of this page; started at the first call. `facts` (from `debug=1`) is heard at that
 * first call only, which is the page's entry.
 */
export function pageBox(options: { readonly facts?: boolean } = {}): PageBox {
  if (page !== null) return page;
  const root = document.documentElement;
  const visual = window.visualViewport ?? null;
  // The safe-area insets cannot be asked for in script: an element that is padded by them
  // (`#safe-probe` in style.css) is measured instead.
  const probe = document.createElement("div");
  probe.id = "safe-probe";
  probe.setAttribute("aria-hidden", "true");
  document.body.append(probe);
  const inset = (text: string): number => {
    const value = Number.parseFloat(text);
    return Number.isFinite(value) ? value : 0;
  };
  const safe = (): Edges => {
    const style = getComputedStyle(probe);
    return { top: inset(style.paddingTop), right: inset(style.paddingRight), bottom: inset(style.paddingBottom), left: inset(style.paddingLeft) };
  };
  const seen = (): VisualReport | null =>
    visual === null ? null : { width: visual.width, height: visual.height, offsetLeft: visual.offsetLeft, offsetTop: visual.offsetTop, scale: visual.scale };
  let showFacts: ((line: string) => void) | undefined;
  if (options.facts === true) {
    const line = document.createElement("div");
    line.id = "view-facts";
    document.body.append(line);
    showFacts = (text) => {
      if (line.textContent !== text) line.textContent = text;
    };
  }
  page = startPageBox({
    window,
    visual,
    read: () => ({
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      layoutWidth: root.clientWidth,
      layoutHeight: root.clientHeight,
      visual: seen(),
      safe: safe(),
      pixelRatio: window.devicePixelRatio || 1,
      screen: typeof window.screen === "object" && window.screen !== null ? { width: window.screen.width, height: window.screen.height } : null,
    }),
    setProperty: (name, value) => root.style.setProperty(name, value),
    setAttribute: (name, value) => root.setAttribute(name, value),
    ...(showFacts === undefined ? {} : { showFacts }),
  });
  return page;
}
