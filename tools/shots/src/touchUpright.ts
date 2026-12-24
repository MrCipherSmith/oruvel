// The interface in windows the size of a phone held upright (D_touch_upright_phone), walked
// by touch, as a part of `pnpm shot --game`. A window narrower than 500 px gets the upright
// arrangement. The page is opened with a touch screen: every control is pressed by a tap of
// one finger, which the browser hands to the page as a phone's browser does (pointer events
// of the kind "touch"), and the gestures on the map are made of real touch points through the
// browser's own protocol, two at once where the gesture has two fingers.
//
// At each stop of the walk it is measured that
//
//   - every control named lies inside the window, and a press in its middle reaches it
//   - the controls that stand side by side do not overlap
//   - each control is at least as large as the arrangement states (the table SIZES below)
//   - what scrolls inside a sheet can be scrolled into the window
//   - the map canvas has the size of the window
//
// and of the fingers on the map that
//
//   - one finger drags the ground, with no tool in hand and with one, and spends nothing
//   - two fingers spreading and closing zoom in and out, about the point between them
//   - two fingers turning turn the view a quarter, the way the fingers went, and the button
//     of that way blinks; the four camera buttons do the same as the gestures
//   - a tap with no tool selects; a tap with a tool leaves a draft and builds nothing; the
//     draft's "build" builds and its "discard" does not; a draft that would be refused says
//     so and builds nothing
//
// What this cannot tell: how a phone's own browser reports its window and its fingers, how
// large the controls are under a real thumb, and how the gestures feel. The browser here is
// a desktop browser with touch switched on; only a phone shows the rest.
//
// Three windows: 402 x 874 (the smallest phone the arrangement was drawn for), 440 x 956 (the
// larger one) and 402 x 690 (what a browser's own bars leave of the first).
//
// A fourth window, 826 x 378, is the phone held sideways (the low arrangement, whose places
// touchLayout.ts measures with a mouse). It is walked by touch here for what a finger does
// there: the top bar is one line, a tray folds as soon as a card is taken and the bar above
// the dock names the tool, a refusal stands above the dock and goes at the next touch, the
// two zoom buttons and the gestures work.
//
// Pictures go to `shots-out/upright-<window>-<stop>.png` and `shots-out/sideways-<window>-<stop>.png`.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, type ProtocolSession, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";
import { LOOK, WELL, describe, overlap, within, type Found, type Point, type Strip } from "./touchLayout.js";

interface UprightWindow {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  /** Held upright (the tall arrangement) or sideways (the low one, walked by touch for what fingers changed there). */
  readonly held: "upright" | "sideways";
}

const WINDOWS: readonly UprightWindow[] = [
  { name: "upright-402x874", width: 402, height: 874, held: "upright" },
  { name: "upright-440x956", width: 440, height: 956, held: "upright" },
  { name: "upright-402x690", width: 402, height: 690, held: "upright" },
  // What a phone held sideways showed in a browser tab once the page filled it.
  { name: "sideways-826x378", width: 826, height: 378, held: "sideways" },
];

const READY_MS = 120_000;
/** The two ends of the road that is drawn by two taps: open ground beside the well's place. */
const ROAD_FROM = { x: WELL.x - 2, y: WELL.y + 2 };
const ROAD_TO = { x: WELL.x + 2, y: WELL.y + 2 };

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;
const one = (selector: string): string => `document.querySelector(${JSON.stringify(selector)})`;

/** Where each named thing is found in the page. */
const PARTS: Readonly<Record<string, string>> = {
  "status": `${one('[data-value="funds"]')}?.closest("section")`,
  "goals": one('[data-goals="plate"], [data-goals="summary"]'),
  "guide switch": one(id("guide-switch")),
  "letter chip": one(id("letter-reopen")),
  "bell": one(id("herald-bell")),
  "menu button": one(id("menu-button")),
  "pause": one('[data-time="pause"]'),
  "speed": one('[data-time="step"]'),
  "undo chip": one(id("undo-chip")),
  "camera buttons": one(id("camera-cluster")),
  "turn against the clock": one(id("view-turn-counter")),
  "turn with the clock": one(id("view-turn-clockwise")),
  "zoom out": one(id("view-zoom-out")),
  "zoom in": one(id("view-zoom-in")),
  "dock": one(id("build-dock")),
  "demolish": one(id("dock-demolish")),
  "tray": one(id("build-tray")),
  "letter": one(id("mission-letter")),
  "letter: listen": one(`${id("mission-letter")} ${id("voice-listen")}`),
  "letter: begin": one(id("letter-begin")),
  "letter: close": one(id("letter-close")),
  "guide": one(`${id("guide")} > *`),
  "guide line": one(`${id("guide")} [data-value="line"]`),
  "guide: put away": one(id("guide-dismiss")),
  "status note": one(id("status-note")),
  "voice button": one(id("voice-open")),
  "hand bar": one(id("hand-bar")),
  "in hand": one(id("hand-chip")),
  "in hand: put away": one(id("hand-put-away")),
  "refusal": one(id("refusal-message")),
  "draft bar": one(id("draft-bar")),
  "draft: discard": one(id("draft-discard")),
  "draft: build": one(id("draft-confirm")),
  "voice strip": one(id("voice-strip")),
  "voice strip: put away": one(id("voice-dismiss")),
  "herald card": one(id("herald-card")),
  "herald card: put away": one(id("herald-dismiss")),
  "herald card: fold": one(id("herald-fold")),
  "herald chips": one(id("herald-chips")),
  "herald: fold all": one(id("herald-fold-all")),
  "inspector": one(id("inspector")),
  "inspector: close": one(id("inspector-close")),
  "log": one(id("herald-log")),
  "log: close": one(id("herald-log-close")),
  "menu": one(id("game-menu")),
  "menu: voice": one(id("voice-row")),
  "menu: music": one(id("music-row")),
  "menu: music volume": one(id("music-volume")),
  "menu: music switch": one(id("music-mute")),
  "save name": one(id("save-name")),
  "save name: field": one(id("save-name-field")),
  "save name: back": one(id("save-name-cancel")),
  "save name: save": one(id("save-name-accept")),
  "save notice": one(id("save-notice")),
  "save notice: close": one(id("save-notice-close")),
  "question": one(id("confirm-dialog")),
  "question: no": one(id("confirm-decline")),
  "question: yes": one(id("confirm-accept")),
  "new-version card": "document.getElementById('update')",
  "new-version card: button": "document.querySelector('#update button')",
  "title: continue": one(id("title-continue")),
  "title: new game": one(id("title-new")),
  "title: load": one(id("title-load")),
  "saves: close": one(id("saves-close")),
  "saves: add from a file": one(id("saves-import")),
};

/**
 * The least width and height of each control, in CSS pixels, as D_touch_upright_phone states
 * them. 44 high for what spends, removes or leaves; less only where a wrong press costs
 * nothing and the next press takes it back.
 */
const SIZES: Readonly<Record<string, readonly [number, number]>> = {
  "status": [380, 40],
  "goals": [90, 36],
  "guide switch": [36, 36],
  "letter chip": [36, 36],
  "bell": [36, 36],
  "menu button": [36, 36],
  "pause": [44, 34],
  "speed": [44, 34],
  "undo chip": [44, 34],
  "turn against the clock": [36, 34],
  "turn with the clock": [36, 34],
  "zoom out": [36, 34],
  "zoom in": [36, 34],
  "dock": [380, 44],
  "demolish": [34, 34],
  "letter: listen": [44, 44],
  "letter: begin": [120, 44],
  "letter: close": [36, 36],
  "guide: put away": [36, 36],
  "in hand: put away": [36, 36],
  "draft: discard": [88, 44],
  "draft: build": [110, 44],
  "voice strip: put away": [36, 36],
  "herald card: put away": [36, 36],
  "inspector: close": [36, 36],
  "log: close": [36, 36],
  "menu: voice": [300, 46],
  "menu: music": [300, 46],
  "menu: music volume": [88, 44],
  "menu: music switch": [88, 44],
  "save name: back": [88, 44],
  "save name: save": [88, 44],
  "save notice: close": [36, 36],
  "question: no": [88, 44],
  "question: yes": [88, 44],
  "new-version card: button": [44, 36],
  "title: continue": [200, 44],
  "title: new game": [200, 44],
  "title: load": [200, 44],
  "saves: close": [36, 36],
};

/** The members of the two rows at the top and of the two at the bottom, as they stand in the town. */
const TOP = ["status", "goals", "guide switch", "letter chip", "bell", "menu button"] as const;
const BOTTOM = ["pause", "speed", "turn against the clock", "turn with the clock", "zoom out", "zoom in", "dock"] as const;

export async function runUprightShots(args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  // `--upright 402x874` walks that window alone.
  const only = args.get("upright");
  for (const window of WINDOWS) {
    if (only === undefined || window.name.endsWith(only)) problems.push(...(await walk(window, args)));
  }
  return problems;
}

async function walk(window: UprightWindow, args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  const texts = JSON.parse(readFileSync(resolve(REPO_ROOT, "packages/content/text/ru.json"), "utf8")) as Record<string, string>;
  const session = await openPage(
    {
      url: null, rebuild: false, width: window.width, height: window.height, query: "debug=1&new=1&sw=0&dpr=1", touch: true,
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: READY_MS,
    },
    "__game",
    "The game",
  );
  const { page } = session;
  let stop = "start";
  const fail = (problem: string): void => void problems.push(`${window.name}, ${stop}: ${problem}`);
  const say = (line: string): void => console.log(`  ${window.name}, ${stop}: ${line}`);
  const strip: Strip = { left: 0, top: 0, width: window.width, height: window.height };

  const call = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
  const look = (names: readonly string[]): Promise<Record<string, Found | null>> =>
    call(`(() => { const look = ${LOOK}; return { ${names.map((name) => `${JSON.stringify(name)}: look(${PARTS[name] ?? "null"})`).join(", ")} }; })()`);
  const reach = (selector: string): Promise<{ name: string; box: Found | null }[]> =>
    call(`(() => { const look = ${LOOK}; return [...document.querySelectorAll(${JSON.stringify(selector)})].map((el) => {
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      return { name: el.dataset.testid ?? el.textContent.trim().slice(0, 24), box: look(el) };
    }); })()`);
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const until = async (what: string, done: () => Promise<boolean>, longest: number): Promise<boolean> => {
    const end = Date.now() + longest;
    for (;;) {
      if (await done()) return true;
      if (Date.now() > end) {
        fail(`waited ${String(longest)} ms for ${what}`);
        return false;
      }
      await sleep(100);
    }
  };
  const shoot = async (): Promise<void> => {
    const file = resolve(SHOTS_OUT_DIR, `${window.name}-${stop}.png`);
    writeFileSync(file, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
    console.log(file);
    // A text that is not in the catalogue shows as its key in square brackets.
    const missing = await call<string>("(document.getElementById('ui-root')?.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')");
    if (missing !== "") fail(`the picture shows text keys: ${missing}`);
  };

  // ---- Fingers. ----
  /** One finger down and up on a control: the tap waits until the control can be pressed and nothing covers it. */
  const tap = async (selector: string): Promise<void> => {
    await page.locator(selector).tap({ timeout: 15_000 });
    await sleep(350);
  };
  /** One finger down and up at a point of the window. */
  const tapAt = async (point: Point): Promise<void> => {
    await page.touchscreen.tap(point.x, point.y);
    await sleep(350);
  };
  let protocol: ProtocolSession | null = null;
  /** The fingers that are on the glass now, by their numbers. */
  const touches = async (type: "touchStart" | "touchMove" | "touchEnd", points: readonly (Point & { readonly finger: number })[]): Promise<void> => {
    protocol ??= await session.protocol();
    await protocol.send("Input.dispatchTouchEvent", {
      type, touchPoints: points.map((point) => ({ x: Math.round(point.x), y: Math.round(point.y), id: point.finger, radiusX: 4, radiusY: 4, force: 1 })),
    });
  };
  const between = (from: Point, to: Point, share: number): Point => ({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });
  /** One finger goes down, moves and lifts. */
  const drag = async (from: Point, to: Point): Promise<void> => {
    await touches("touchStart", [{ ...from, finger: 0 }]);
    for (let step = 1; step <= 8; step++) {
      await touches("touchMove", [{ ...between(from, to, step / 8), finger: 0 }]);
      await sleep(25);
    }
    await touches("touchEnd", []);
    await sleep(350);
  };
  /** Two fingers go down one after the other, move together, and lift one after the other. */
  const pair = async (first: readonly [Point, Point], second: readonly [Point, Point], path: (share: number) => readonly [Point, Point] = (share) => [between(first[0], first[1], share), between(second[0], second[1], share)]): Promise<void> => {
    await touches("touchStart", [{ ...first[0], finger: 0 }]);
    await touches("touchStart", [{ ...first[0], finger: 0 }, { ...second[0], finger: 1 }]);
    let last = path(0);
    for (let step = 1; step <= 12; step++) {
      last = path(step / 12);
      await touches("touchMove", [{ ...last[0], finger: 0 }, { ...last[1], finger: 1 }]);
      await sleep(25);
    }
    await touches("touchEnd", [{ ...last[0], finger: 0 }]);
    await touches("touchEnd", []);
    await sleep(900);
  };
  /** Two fingers on a circle about a point, turned by so many degrees (clockwise on the screen when positive). */
  const twist = (about: Point, radius: number, degrees: number): Promise<void> => {
    const on = (angle: number): Point => ({ x: about.x + radius * Math.cos((angle * Math.PI) / 180), y: about.y + radius * Math.sin((angle * Math.PI) / 180) });
    return pair([on(180), on(180 + degrees)], [on(0), on(degrees)], (share) => [on(180 + degrees * share), on(degrees * share)]);
  };

  // ---- Measures. ----
  /** These are on the page, inside the window, pressed in their middle, and at least as large as stated. */
  const reachable = async (names: readonly string[], pressed = true): Promise<Record<string, Found | null>> => {
    const found = await look(names);
    for (const name of names) {
      const box = found[name] ?? null;
      const least = SIZES[name];
      if (box === null) fail(`no ${name} on the page`);
      else if (!within(box, strip)) fail(`the ${name} leaves the window (${describe(box)} in ${describe(strip)})`);
      else if (pressed && !box.hit) fail(`something lies over the ${name} (${describe(box)})`);
      // The widths of the status and the dock are the upright arrangement's; held sideways they have their own (touchLayout.ts).
      else if (least !== undefined && !(window.held === "sideways" && (name === "status" || name === "dock")) && (box.w < least[0] - 0.5 || box.h < least[1] - 0.5)) fail(`the ${name} is ${describe(box)}, smaller than ${String(least[0])}x${String(least[1])}`);
    }
    return found;
  };
  const apart = async (names: readonly string[]): Promise<void> => {
    const found = await look(names);
    const there = names.filter((name) => found[name] != null);
    for (let i = 0; i < there.length; i++) {
      for (let j = i + 1; j < there.length; j++) {
        const [a, b] = [found[there[i] as string] as Found, found[there[j] as string] as Found];
        if (overlap(a, b)) fail(`the ${there[i] as string} (${describe(a)}) and the ${there[j] as string} (${describe(b)}) overlap`);
      }
    }
  };
  /** Each of these can be brought into the window and pressed, and is at least so high. */
  const reachableInside = async (what: string, selector: string, atLeast: number, least: readonly [number, number]): Promise<void> => {
    const found = await reach(selector);
    if (found.length < atLeast) fail(`${what}: ${String(found.length)} found, at least ${String(atLeast)} expected`);
    for (const { name, box } of found) {
      if (box === null) fail(`${what}: "${name}" has no size`);
      else if (!within(box, strip)) fail(`${what}: "${name}" cannot be brought into the window (${describe(box)})`);
      else if (!box.hit) fail(`${what}: something lies over "${name}"`);
      else if (box.w < least[0] - 0.5 || box.h < least[1] - 0.5) fail(`${what}: "${name}" is ${describe(box)}, smaller than ${String(least[0])}x${String(least[1])}`);
    }
  };
  const sizes = async (names: readonly string[]): Promise<void> => {
    const found = await look(names);
    say(names.map((name) => `${name} ${found[name] == null ? "none" : describe(found[name] as Found)}`).join("; "));
  };
  const pageBox = async (map = true): Promise<void> => {
    const facts = await call<{ cls: string | null; box: number[]; canvas: number[]; drawn: number[]; line: string }>(`(() => {
      const style = getComputedStyle(document.documentElement);
      const px = (name) => Number.parseFloat(style.getPropertyValue(name));
      const canvas = document.getElementById("view");
      const r = canvas.getBoundingClientRect();
      return {
        cls: document.documentElement.getAttribute("data-rc-window"),
        box: [px("--rc-view-left"), px("--rc-view-top"), px("--rc-view-width"), px("--rc-view-height")],
        canvas: [r.left, r.top, r.width, r.height], drawn: [canvas.width, canvas.height],
        line: document.getElementById("view-facts")?.textContent ?? "",
      };
    })()`);
    const wanted = [strip.left, strip.top, strip.width, strip.height];
    const wantedClass = window.held === "upright" ? "tall" : "low";
    if (facts.cls !== wantedClass) fail(`the window class is "${String(facts.cls)}", not "${wantedClass}"`);
    if (facts.box.join() !== wanted.join()) fail(`the page's box is ${facts.box.join(" ")}, the window is ${wanted.join(" ")}`);
    if (facts.canvas.join() !== wanted.join()) fail(`the map canvas lies at ${facts.canvas.join(" ")}, not in the window ${wanted.join(" ")}`);
    if (map && (facts.drawn[0] !== strip.width || facts.drawn[1] !== strip.height)) fail(`the map canvas draws ${facts.drawn.join("x")} pixels into ${String(strip.width)}x${String(strip.height)}`);
    say(facts.line);
  };

  // ---- The town and the view. ----
  interface Facts { readonly funds: number; readonly tool: string; readonly draft: { readonly stretches: boolean; readonly points: number } | null; readonly fingers: number; readonly heading: number; readonly zoomStep: number; readonly x: number; readonly y: number; readonly wells: number; readonly refusal: string | null }
  const facts = (): Promise<Facts> =>
    call<Facts>(`(() => { const g = window.__game; return { funds: g.funds, tool: g.tool, draft: g.draft, fingers: g.fingers, heading: g.pose.heading, zoomStep: g.pose.zoomStep, x: g.pose.centreX, y: g.pose.centreY, wells: g.buildingsByKind.well ?? 0, refusal: g.lastRefusal }; })()`);
  const at = (tile: Point): Promise<Point> => call<Point>(`JSON.parse(JSON.stringify(window.__game.tileToClient(${String(tile.x)}, ${String(tile.y)})))`);
  /** On the screen: from the well's place to the tile four to its east. Its length is the zoom, its direction the heading. */
  const arrow = async (): Promise<Point> => {
    const [from, to] = [await at(WELL), await at({ x: WELL.x + 4, y: WELL.y })];
    return { x: to.x - from.x, y: to.y - from.y };
  };
  const long = (vector: Point): number => Math.hypot(vector.x, vector.y);
  /** Positive when `after` is `before` turned clockwise on the screen (whose y grows downwards). */
  const turnedClockwise = (before: Point, after: Point): number => before.x * after.y - before.y * after.x;
  /** The middle of the map's free band: under the two rows at the top, above the two at the bottom. */
  const band = async (): Promise<{ top: number; bottom: number }> => {
    // Held sideways the time control is in the top bar and the dock's row is the lowest.
    const below = window.held === "upright" ? ["pause", "draft bar", "hand bar", "tray"] : ["dock", "draft bar", "hand bar", "tray"];
    const found = await look(["goals", "menu button", ...below]);
    const top = Math.max(...["goals", "menu button"].map((name) => (found[name] == null ? 0 : (found[name] as Found).y + (found[name] as Found).h)));
    const bottom = Math.min(...below.map((name) => (found[name] == null ? strip.height : (found[name] as Found).y)));
    return { top, bottom };
  };
  const free = async (): Promise<Point> => {
    const { top, bottom } = await band();
    return { x: Math.round(strip.width / 2), y: Math.round((top + bottom) / 2) };
  };
  /** Brings a tile to the middle of the free band by dragging the ground with one finger. */
  const bringToFree = async (tile: Point): Promise<void> => {
    for (let i = 0; i < 16; i++) {
      const [now, middle] = [await at(tile), await free()];
      const limit = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
      const dx = limit(middle.x - now.x, 240);
      const dy = limit(middle.y - now.y, window.held === "upright" ? 240 : 70);
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      // Past the tap's slop, or the finger would tap instead of dragging.
      const [mx, my] = [Math.abs(dx) < 14 && Math.abs(dy) < 14 ? 14 : 0, 0];
      await drag({ x: middle.x - dx / 2 - mx, y: middle.y - dy / 2 - my }, { x: middle.x + dx / 2, y: middle.y + dy / 2 });
    }
    fail(`the tile ${String(tile.x)},${String(tile.y)} could not be brought to the middle of the map by dragging`);
  };
  const paused = (): Promise<boolean> => call<boolean>("window.__game.paused === true");

  /** A mouse's click at a point: for what only a mouse does, and to stage a refusal beside a pointer. */
  const mouseClick = async (point: Point): Promise<void> => {
    await page.mouse.move(point.x, point.y, { steps: 2 });
    await page.mouse.down();
    await page.mouse.up();
    await sleep(350);
  };
  /**
   * A refusal, staged with a mouse's click of the well's tool on the well that stands there:
   * it stands above the dock, inside the window, over no control, and goes at the next touch.
   */
  const refusalAboveDock = async (controls: readonly string[]): Promise<void> => {
    await mouseClick(await at(WELL));
    if (!(await until("the refusal", async () => (await count(id("refusal-message"))) > 0, 3000))) return;
    await reachable(["refusal"], false);
    await apart(["hand bar", ...controls]);
    const note = (await look(["refusal", "dock"]));
    if (note["refusal"] != null && note["dock"] != null && note["refusal"].y + note["refusal"].h > note["dock"].y) fail(`the refusal (${describe(note["refusal"])}) does not stand above the dock (${describe(note["dock"])})`);
    await shoot();
    // The next touch, wherever it lands: the pause button, twice, so that the clock is as it was.
    await tap('[data-time="pause"]');
    if ((await count(id("refusal-message"))) !== 0) fail("the refusal stayed after the next touch");
    await tap('[data-time="pause"]');
  };

  /** The phone held sideways: what a finger does in the low arrangement. */
  const sideways = async (): Promise<void> => {
    const bar = ["status", "goals", "pause", "speed", "bell", "letter chip", "menu button"] as const;
    const row = ["dock", "zoom out", "zoom in", "voice button"] as const;
    stop = "letter";
    await pageBox();
    await tap(id("letter-begin"));
    stop = "town";
    await tap('[data-time="pause"]');
    if (!(await paused())) fail("a tap on the pause button did not pause the town");
    const top = await reachable([...bar, ...row]);
    await apart([...bar, ...row]);
    const boxes = bar.map((name) => top[name]).filter((box): box is Found => box != null);
    const first = boxes[0];
    if (first !== undefined && !boxes.every((box) => box.y < first.y + first.h && first.y < box.y + box.h)) fail(`the top bar is not one line: ${bar.map((name) => `${name} ${top[name] == null ? "none" : describe(top[name] as Found)}`).join("; ")}`);
    await sizes([...bar, ...row]);
    await shoot();
    // Room to spare: a browser that keeps the page's panels out of a cut-out of 62 px at one
    // edge leaves 764 px of the 826. The bar is one line in a window that wide too. (At 702 px,
    // 62 at both edges, it is one line with some fonts and wraps by a few px with others: the
    // bar needs about 700 px, so that width is not promised.)
    stop = "town, 62 px narrower";
    await page.setViewportSize({ width: strip.width - 62, height: strip.height });
    await sleep(800);
    const narrow = await look(bar);
    const narrowBoxes = bar.map((name) => narrow[name]).filter((box): box is Found => box != null);
    const lead = narrowBoxes[0];
    if (narrowBoxes.length !== bar.length || lead === undefined || !narrowBoxes.every((box) => box.y < lead.y + lead.h && lead.y < box.y + box.h)) {
      fail(`the top bar is not one line at ${String(strip.width - 62)} px: ${bar.map((name) => `${name} ${narrow[name] == null ? "none" : describe(narrow[name] as Found)}`).join("; ")}`);
    }
    await shoot();
    await page.setViewportSize({ width: strip.width, height: strip.height });
    await sleep(800);
    stop = "town";

    stop = "gestures";
    const start = await facts();
    await bringToFree(WELL);
    const middle = await free();
    const far = await arrow();
    await pair([{ x: middle.x - 40, y: middle.y }, { x: middle.x - 90, y: middle.y }], [{ x: middle.x + 40, y: middle.y }, { x: middle.x + 90, y: middle.y }]);
    if (!(long(await arrow()) > long(far) * 1.4)) fail("spreading two fingers did not bring the map nearer");
    await tap(id("view-zoom-out"));
    await sleep(700);
    await tap(id("view-zoom-out"));
    await sleep(700);
    if (Math.abs(long(await arrow()) - long(far)) > 1) fail("two taps on \"zoom out\" did not take back what the pinch zoomed");
    const heading = (await facts()).heading;
    await twist(middle, 60, 40);
    if ((await facts()).heading === heading) fail("turning two fingers did not turn the view");
    await twist(middle, 60, -40);
    if ((await facts()).heading !== heading) fail("turning two fingers back did not turn the view back");

    // ---- A card is taken: the tray folds at once, and the bar above the dock names the tool. ----
    stop = "tray";
    await tap(id("dock-category-water_food"));
    await reachable(["tray", ...row]);
    await shoot();
    stop = "in hand";
    await tap(id("build-card-well"));
    if ((await count(id("build-tray"))) !== 0) fail("the tray stayed open after a card was taken by touch");
    if ((await facts()).tool === "inspect") fail("the well's card was tapped and no tool is in hand");
    await reachable(["hand bar", "in hand", "in hand: put away", ...bar, ...row]);
    await apart(["hand bar", ...bar, ...row]);
    if ((await call<string>(`${one(id("dock-category-water_food"))}?.getAttribute("data-selected") ?? ""`)) !== "yes") fail("the category of the tool in hand is not lit in the dock");
    await shoot();
    // One finger still moves the map.
    await bringToFree(WELL);
    if ((await facts()).funds !== start.funds || (await facts()).draft !== null) fail("with the well in hand a finger's drag spent rings or left a draft");

    stop = "draft";
    await tapAt(await at(WELL));
    await reachable(["draft bar", "draft: discard", "draft: build", ...bar, ...row]);
    await apart(["draft bar", ...bar, ...row]);
    if ((await facts()).wells !== 0) fail("a tap with the well in hand dug the well");
    await shoot();
    await tap(id("draft-confirm"));
    if ((await facts()).wells !== 1) fail(`"build" did not dig the well (${String((await facts()).refusal)})`);

    stop = "refusal";
    await refusalAboveDock([...bar, ...row]);

    // ---- A press on the lit category puts the tool away and opens nothing. ----
    stop = "put away";
    await tap(id("dock-category-water_food"));
    if ((await facts()).tool !== "inspect") fail(`a tap on the lit category did not put the tool away ("${(await facts()).tool}")`);
    if ((await count(id("build-tray"))) !== 0) fail("a tap on the lit category opened the tray");
    if ((await count(id("hand-bar"))) !== 0) fail("the bar above the dock stayed after the tool was put away");
    // With a mouse the tray folds as well (D_hands_free_and_folding_notices), and the bar names the tool in its
    // compact form: the name and the price in one line, without the words on tapping.
    await page.mouse.move(middle.x, middle.y);
    await page.locator(id("dock-category-water_food")).click({ timeout: 15_000 });
    await page.locator(id("build-card-well")).click({ timeout: 15_000 });
    await sleep(300);
    if ((await count(id("build-tray"))) !== 0) fail("the tray stayed open after a card was taken with the mouse");
    if ((await call<string>(`${one(id("hand-chip"))}?.getAttribute("data-form") ?? ""`)) !== "compact") fail("a mouse player is not shown the compact \"in hand\" bar");
    // One Escape puts the tool away; nothing else was open.
    await page.keyboard.press("Escape");
    if ((await facts()).tool !== "inspect" || (await count(id("hand-bar"))) !== 0) fail("Escape did not put the mouse's tool away");
    await page.keyboard.press("Escape");

    const error = await call<string | null>("window.__game.error");
    if (typeof error === "string") fail(`page error: ${error}`);
    if (session.consoleErrors.length > 0) fail(`console errors: ${session.consoleErrors.join(" | ")}`);
  };

  try {
    await sleep(1500);
    if (window.held === "sideways") {
      await sideways();
      return problems;
    }

    // ---- The Council's letter: a sheet from under the status to the lower edge. ----
    stop = "letter";
    await pageBox();
    await reachable(["status", "letter", "letter: listen", "letter: begin", "letter: close"]);
    await apart(["letter", "status"]);
    await apart(["letter: listen", "letter: begin"]);
    await sizes(["letter", "letter: listen", "letter: begin", "letter: close"]);
    await shoot();
    await tap(id("letter-begin"));
    if ((await count(id("mission-letter"))) !== 0) fail("the letter did not close at its button");

    // ---- The town: reading at the top, the thumb's controls at the bottom, the map between. ----
    stop = "town";
    await tap('[data-time="pause"]');
    if (!(await paused())) fail("a tap on the pause button did not pause the town");
    await reachable([...TOP, ...BOTTOM, "camera buttons", "demolish"]);
    await apart([...TOP, ...BOTTOM]);
    await reachableInside("the dock's buttons", `${id("build-dock")} button`, 10, [34, 34]);
    if ((await count(`${id("guide")} [data-value="line"]`)) !== 0) fail("the guide's line is on screen before it was called");
    if ((await count(id("voice-open"))) !== 0) fail("the voice setting stands on the screen; in this arrangement it is a row of the menu");
    await sizes([...TOP, ...BOTTOM, "camera buttons", "demolish"]);
    const open = await band();
    say(`the map between the rows: ${String(Math.round(open.bottom - open.top))} of ${String(strip.height)} px (${String(Math.round(((open.bottom - open.top) * 100) / strip.height))}%)`);
    if ((open.bottom - open.top) / strip.height < 0.6) fail(`the map has ${String(Math.round(open.bottom - open.top))} px between the rows, less than three fifths of the window`);
    await shoot();
    // The row above the dock alone, for a look at its glyphs.
    writeFileSync(resolve(SHOTS_OUT_DIR, `${window.name}-controls.png`), await page.locator(`div:has(> ${id("camera-cluster")})`).screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));

    // ---- One speed button: it steps 1, 2, 4 and round again, and leaves the pause as it is. ----
    stop = "speed";
    const speeds: number[] = [];
    for (let i = 0; i < 3; i++) {
      await tap('[data-time="step"]');
      speeds.push(await call<number>("window.__game.speed"));
    }
    if (speeds.join() !== "2,4,1") fail(`three taps on the speed button gave ${speeds.join(", ")}, not 2, 4, 1`);
    if (!(await paused())) fail("the speed button ended the pause");

    // ---- The new-version card of the shell, staged with its real words as gameLayout.ts does. ----
    stop = "new version";
    await page.evaluate(`(() => {
      const card = document.getElementById("update");
      const text = document.createElement("span");
      text.textContent = ${JSON.stringify(texts["ui.update.ready"] ?? "")};
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = ${JSON.stringify(texts["ui.update.apply"] ?? "")};
      card.replaceChildren(text, button);
      card.hidden = false;
    })()`);
    await sleep(300);
    await reachable(["new-version card", "new-version card: button", ...BOTTOM]);
    await apart(["new-version card", ...TOP, ...BOTTOM]);
    await shoot();
    await page.evaluate("document.getElementById('update').hidden = true");

    // ---- The guide's line, called and put away; a note of the status strip. ----
    stop = "guide";
    await tap(id("guide-switch"));
    await reachable(["guide line", "guide: put away", "guide switch"]);
    await apart(["guide", ...TOP, ...BOTTOM]);
    await shoot();
    await tap(id("guide-switch"));
    if ((await count(`${id("guide")} [data-value="line"]`)) !== 0) fail("the guide's switch did not put the line away");
    stop = "status note";
    await tap('[data-value="funds"]');
    await reachable(["status note"]);
    await apart(["status note", "status", ...BOTTOM]);
    await shoot();
    await tap('[data-value="funds"]');
    if ((await count(id("status-note"))) !== 0) fail("the note did not close at a second tap");

    // ---- One finger on the map: the ground goes with it, and nothing is selected or spent. ----
    stop = "one finger";
    const start = await facts();
    await bringToFree(WELL);
    const moved = await facts();
    if (moved.x === start.x && moved.y === start.y) fail("dragging the map with one finger did not move the view");
    if (moved.funds !== start.funds) fail("dragging the map with one finger changed the purse");
    if ((await count(id("inspector"))) !== 0) fail("dragging the map with one finger selected something");
    const middle = await free();
    const wellAt = await at(WELL);
    if (long({ x: wellAt.x - middle.x, y: wellAt.y - middle.y }) > 9) fail(`the ground did not follow the finger: the tile is ${String(Math.round(long({ x: wellAt.x - middle.x, y: wellAt.y - middle.y })))} px from where it was dragged to`);

    // ---- Two fingers: spreading and closing zoom about the point between them. ----
    stop = "pinch";
    const far = await arrow();
    await pair([{ x: middle.x - 50, y: middle.y }, { x: middle.x - 110, y: middle.y }], [{ x: middle.x + 50, y: middle.y }, { x: middle.x + 110, y: middle.y }]);
    const near = await arrow();
    const nearFacts = await facts();
    say(`fingers from 100 to 220 px apart: a tile from ${(long(far) / 4).toFixed(1)} to ${(long(near) / 4).toFixed(1)} px, zoom step ${String(moved.zoomStep)} to ${String(nearFacts.zoomStep)}`);
    if (!(long(near) > long(far) * 1.4)) fail(`spreading two fingers did not bring the map nearer (a tile was ${(long(far) / 4).toFixed(1)} px, is ${(long(near) / 4).toFixed(1)})`);
    if (nearFacts.heading !== moved.heading) fail("spreading two fingers turned the view");
    const held = await at(WELL);
    if (long({ x: held.x - middle.x, y: held.y - middle.y }) > 14) fail(`the zoom is not about the point between the fingers: the tile there moved ${String(Math.round(long({ x: held.x - middle.x, y: held.y - middle.y })))} px`);
    if ((await count(id("inspector"))) !== 0 || nearFacts.fingers !== 0) fail("two fingers lifted one after the other left a tap or a finger behind");
    await shoot();
    await pair([{ x: middle.x - 110, y: middle.y }, { x: middle.x - 50, y: middle.y }], [{ x: middle.x + 110, y: middle.y }, { x: middle.x + 50, y: middle.y }]);
    const back = await arrow();
    if (Math.abs(long(back) - long(far)) > 1) fail(`closing two fingers as far as they were spread did not bring the zoom back (a tile was ${(long(far) / 4).toFixed(1)} px, is ${(long(back) / 4).toFixed(1)})`);

    // ---- Two fingers turning: a quarter turn the way they went, and the button of that way blinks. ----
    stop = "twist";
    const before = await arrow();
    const headingBefore = (await facts()).heading;
    await twist(middle, 80, 40);
    const turned = await arrow();
    const headingTurned = (await facts()).heading;
    if (headingTurned === headingBefore) fail("turning two fingers by 40 degrees did not turn the view");
    else if (!(turnedClockwise(before, turned) > 0)) fail("turning two fingers with the clock turned the ground against it");
    if (Math.abs(long(turned) - long(before)) > long(before) * 0.5) fail("turning two fingers zoomed as well");
    if ((await count(`${id("view-turn-clockwise")} [data-twist]`)) !== 1) fail("the button of the turn gave no sign of it");
    await shoot();
    await twist(middle, 80, -40);
    if ((await facts()).heading !== headingBefore) fail("turning two fingers back did not turn the view back");
    if ((await count(`${id("view-turn-counter")} [data-twist]`)) !== 1) fail("the button of the turn back gave no sign of it");
    // A pinch whose line swings a little, as a hand's does, turns nothing.
    await pair([{ x: middle.x - 50, y: middle.y }, { x: middle.x - 108, y: middle.y - 22 }], [{ x: middle.x + 50, y: middle.y }, { x: middle.x + 108, y: middle.y + 22 }]);
    if ((await facts()).heading !== headingBefore) fail("a pinch whose line swung by 12 degrees turned the view");
    await pair([{ x: middle.x - 108, y: middle.y - 22 }, { x: middle.x - 50, y: middle.y }], [{ x: middle.x + 108, y: middle.y + 22 }, { x: middle.x + 50, y: middle.y }]);

    // ---- The four camera buttons do what the gestures do. ----
    stop = "camera buttons";
    await tap(id("view-turn-clockwise"));
    await sleep(900);
    if ((await facts()).heading !== headingTurned) fail("the button \"turn with the clock\" does not turn the way two fingers turning with the clock do");
    if (!(turnedClockwise(before, await arrow()) > 0)) fail("the button \"turn with the clock\" turned the ground against it");
    await tap(id("view-turn-counter"));
    await sleep(900);
    if ((await facts()).heading !== headingBefore) fail("the button \"turn against the clock\" did not turn the view back");
    const level = await arrow();
    await tap(id("view-zoom-in"));
    await sleep(700);
    if (!(long(await arrow()) > long(level) * 1.2)) fail("the button \"zoom in\" did not bring the map nearer");
    await tap(id("view-zoom-out"));
    await sleep(700);
    if (Math.abs(long(await arrow()) - long(level)) > 1) fail("the button \"zoom out\" did not take the map back");
    if ((await facts()).funds !== start.funds) fail("the gestures and the camera buttons changed the purse");

    // ---- A tray of the dock: over the dock, the row of controls over it. ----
    stop = "tray";
    await tap(id("dock-category-roads"));
    await reachable(["tray", ...BOTTOM]);
    await apart(["tray", ...TOP, ...BOTTOM]);
    await reachableInside("the tray's cards", `${id("build-tray")} button`, 1, [150, 52]);
    await shoot();

    // ---- A tool in hand: a finger still moves the map, and builds nothing. ----
    stop = "tool in hand";
    await tap(id("build-card-road_dirt"));
    if ((await facts()).tool !== "road") fail(`the road's card was tapped and the tool in hand is "${(await facts()).tool}"`);
    // The tray folds as soon as the card is taken; the bar above the row of controls names the tool.
    if ((await count(id("build-tray"))) !== 0) fail("the tray stayed open after a card was taken by touch");
    await reachable(["hand bar", "in hand", "in hand: put away", ...BOTTOM]);
    await apart(["hand bar", ...TOP, ...BOTTOM]);
    await sizes(["hand bar", "in hand: put away"]);
    if ((await call<string>(`${one(id("dock-category-roads"))}?.getAttribute("data-selected") ?? ""`)) !== "yes") fail("the category of the tool in hand is not lit in the dock");
    await shoot();
    const aim = await free();
    const held0 = await facts();
    await drag({ x: aim.x - 60, y: aim.y - 40 }, { x: aim.x + 60, y: aim.y + 40 });
    const held1 = await facts();
    if (held1.x === held0.x && held1.y === held0.y) fail("with the road in hand a finger's drag did not move the view");
    if (held1.funds !== start.funds) fail(`with the road in hand a finger's drag spent ${String(start.funds - held1.funds)} rings`);
    if (held1.draft !== null) fail("with the road in hand a finger's drag left a draft");
    await pair([{ x: aim.x - 50, y: aim.y }, { x: aim.x - 100, y: aim.y }], [{ x: aim.x + 50, y: aim.y }, { x: aim.x + 100, y: aim.y }]);
    await pair([{ x: aim.x - 100, y: aim.y }, { x: aim.x - 50, y: aim.y }], [{ x: aim.x + 100, y: aim.y }, { x: aim.x + 50, y: aim.y }]);
    const held2 = await facts();
    if (held2.funds !== start.funds || held2.draft !== null) fail("with the road in hand two fingers spent rings or left a draft");

    // ---- A draft: two taps set the ends of a road; nothing is paid until "build" is pressed. ----
    stop = "draft";
    await bringToFree({ x: WELL.x, y: WELL.y + 2 });
    await tapAt(await at(ROAD_FROM));
    const oneEnd = await facts();
    if (oneEnd.draft === null || oneEnd.draft.points !== 1 || !oneEnd.draft.stretches) fail(`a tap with the road in hand left the draft ${JSON.stringify(oneEnd.draft)}`);
    if (oneEnd.funds !== start.funds) fail("a tap with the road in hand spent rings");
    await reachable(["draft bar", "draft: discard", "draft: build", ...BOTTOM]);
    await apart(["draft bar", ...TOP, ...BOTTOM]);
    await apart(["draft: discard", "draft: build"]);
    await tapAt(await at(ROAD_TO));
    const twoEnds = await facts();
    if (twoEnds.draft?.points !== 2) fail(`the second tap left the draft ${JSON.stringify(twoEnds.draft)}`);
    if (twoEnds.funds !== start.funds) fail("the second tap spent rings");
    if ((await call<string>(`${one(id("draft-bar"))}?.getAttribute("data-verdict") ?? ""`)) !== "allowed") fail(`the road's draft is not allowed (${String(await call<string>(`${one(id("draft-bar"))}?.innerText ?? ""`))})`);
    await reachable(["draft bar", "draft: discard", "draft: build"]);
    await sizes(["draft bar", "draft: discard", "draft: build"]);
    const answers = await look(["draft: discard", "draft: build"]);
    if (answers["draft: discard"] != null && answers["draft: build"] != null) {
      const gap = (answers["draft: build"] as Found).x - ((answers["draft: discard"] as Found).x + (answers["draft: discard"] as Found).w);
      if (gap < 8) fail(`"discard" and "build" stand ${String(Math.round(gap))} px apart, less than 8`);
    }
    await shoot();
    // The map is moved under the draft, and the draft stands.
    const spot = await free();
    await drag({ x: spot.x - 50, y: spot.y - 90 }, { x: spot.x + 30, y: spot.y - 60 });
    const stood = await facts();
    if (stood.draft?.points !== 2 || stood.funds !== start.funds) fail("moving the map with a draft standing changed the draft or the purse");
    await tap(id("draft-discard"));
    const thrown = await facts();
    if (thrown.draft !== null || thrown.funds !== start.funds || thrown.tool !== "road") fail(`"discard" left ${JSON.stringify({ draft: thrown.draft, funds: thrown.funds, tool: thrown.tool })}`);
    if ((await count(id("draft-bar"))) !== 0) fail("the draft's bar stayed after the draft was discarded");
    // Drawn again and built.
    stop = "built";
    await tapAt(await at(ROAD_FROM));
    await tapAt(await at(ROAD_TO));
    await tap(id("draft-confirm"));
    const built = await facts();
    if (!(built.funds < start.funds)) fail(`"build" did not build the road (${String(built.refusal)})`);
    if (built.draft !== null || built.tool !== "road") fail(`after "build" the draft is ${JSON.stringify(built.draft)} and the tool "${built.tool}"`);
    say(`the road of two taps cost ${String(start.funds - built.funds)} rings`);
    await reachable(["undo chip", ...BOTTOM]);
    await apart(["undo chip", ...BOTTOM]);
    await sizes(["undo chip"]);
    await shoot();

    // ---- A well: one tap, "build". Then a draft that would be refused: it says so and builds nothing. ----
    stop = "well";
    await tap(id("dock-category-water_food"));
    await tap(id("build-card-well"));
    await bringToFree(WELL);
    await tapAt(await at(WELL));
    const wellDraft = await facts();
    if (wellDraft.draft === null || wellDraft.draft.stretches || wellDraft.draft.points !== 1) fail(`a tap with the well in hand left the draft ${JSON.stringify(wellDraft.draft)}`);
    if (wellDraft.wells !== 0) fail("a tap with the well in hand dug the well");
    await tap(id("draft-confirm"));
    const dug = await facts();
    if (dug.wells !== 1) fail(`"build" did not dig the well (${String(dug.refusal)})`);
    // ---- The herald's words about the well, on the strip. ----
    // The voice's time is the player's, not the town's. Where the recording plays, the words come as
    // soon as the well is dug, the town standing, and stand for the recording and a moment more: by
    // the time this walk lets the clock go they have just ended, or not, by a few tenths of a second
    // either way. Where nothing is heard they wait for the next press and stand for about a second.
    // So the strip is measured at whichever of the two moments it is first seen.
    let stripMeasured = false;
    const measureStrip = async (): Promise<void> => {
      const before = stop;
      stop = "strip";
      stripMeasured = true;
      // Measured at once: where nothing is heard the words stand for about a second, and a press
      // with its wait would outlast them.
      // The strip's words let a press through to the map; its button takes it.
      await reachable(["voice strip"], false);
      await reachable(["voice strip: put away", ...BOTTOM]);
      await apart(["voice strip", ...TOP, ...BOTTOM]);
      await shoot();
      // The strip leaves by itself when the words end: only a strip that is still there is put away.
      if ((await count(id("voice-dismiss"))) > 0) {
        await page.locator(id("voice-dismiss")).tap({ timeout: 3000 }).catch(() => undefined);
        await sleep(200);
      }
      if ((await count(id("voice-strip"))) !== 0) fail("the strip stayed after it was put away");
      stop = before;
    };
    for (let i = 0; i < 10 && (await count(id("voice-strip"))) === 0; i++) await sleep(100);
    if ((await count(id("voice-strip"))) > 0) await measureStrip();
    stop = "refused";
    await tapAt(await at(WELL));
    await sleep(300);
    const verdict = await call<string>(`${one(id("draft-bar"))}?.getAttribute("data-verdict") ?? "no bar"`);
    if (verdict !== "refused") fail(`a well's draft on the well that stands there is "${verdict}", not refused`);
    await reachable(["draft bar", "draft: discard", "draft: build"]);
    await shoot();
    await tap(id("draft-confirm"));
    const refused = await facts();
    if (refused.wells !== 1 || refused.funds !== dug.funds) fail("\"build\" on a refused draft built something");
    if (refused.draft === null) fail("a refused draft went away at \"build\"; it should stand and say why");
    await tap(id("draft-discard"));
    // A refusal with no draft standing (staged with a mouse's click) stands above the dock too.
    stop = "refusal";
    await refusalAboveDock([...TOP, ...BOTTOM]);
    // The tool is put away at its lit category in the dock, which opens nothing; and at the bar's own button.
    stop = "put away";
    await tap(id("dock-category-water_food"));
    if ((await facts()).tool !== "inspect") fail(`a tap on the lit category did not put the tool away ("${(await facts()).tool}")`);
    if ((await count(id("build-tray"))) !== 0) fail("a tap on the lit category opened the tray");
    await tap(id("dock-category-water_food"));
    await tap(id("build-card-well"));
    await tap(id("hand-put-away"));
    if ((await facts()).tool !== "inspect" || (await count(id("hand-bar"))) !== 0) fail("the bar's button did not put the tool away");

    // ---- The clock goes on; the herald's words come now where they waited for a press. ----
    await tap('[data-time="pause"]');
    if (!stripMeasured) {
      const spoke = await until("the herald's words about the well", async () => (await count(id("voice-strip"))) > 0, 15_000);
      if (spoke) await measureStrip();
      else {
        // What the screen shows when the words did not come, and what the voice did with its lines.
        await shoot();
        say(`the voice: ${await call<string>("JSON.stringify(window.__game.voice)")}; paused: ${String(await paused())}`);
      }
    }
    await tap('[data-time="pause"]');
    if ((await count(id("herald-card"))) > 0) {
      stop = "herald card";
      await reachable(["herald card", "herald card: fold", "herald card: put away"]);
      await apart(["herald card", "herald chips", ...TOP, ...BOTTOM]);
      await sizes(["herald card: fold", "herald card: put away", "herald: fold all"]);
      await shoot();
      // The card's own button folds it into a chip in the line under it; a tap on the chip opens it again.
      await tap(id("herald-fold"));
      if ((await count(id("herald-card"))) !== 0 || (await count(id("herald-chip"))) < 1) fail("the card's button did not fold it into a chip");
      stop = "herald chips";
      // The strip itself lets a press between its chips through to the map; its buttons take theirs.
      await reachable(["herald chips"], false);
      await reachable(["herald: fold all"]);
      await apart(["herald chips", ...TOP, ...BOTTOM]);
      await shoot();
      await tap(id("herald-chip"));
      if ((await count(id("herald-card"))) !== 1) fail("a tap on a chip did not open its card again");
    }

    // ---- A tap with no tool in hand selects: the well's panel is a sheet from the lower edge. ----
    stop = "inspector";
    await tapAt(await at(WELL));
    await sleep(300);
    const sheet = (await reachable(["inspector", "inspector: close"]))["inspector"];
    if (sheet != null) {
      if (Math.abs(sheet.w - strip.width) > 1 || Math.abs(sheet.y + sheet.h - strip.height) > 1) fail(`the inspector is not a sheet from the lower edge (${describe(sheet)})`);
      if (sheet.h > strip.height * 0.4 + 1) fail(`the inspector is ${String(Math.round(sheet.h))} px high, more than two fifths of the window`);
    }
    await apart(["inspector", ...TOP]);
    await reachableInside("the inspector's actions", `${id("inspector")} [data-testid^="inspector-action-"]`, 1, [88, 44]);
    await sizes(["inspector", "inspector: close"]);
    await shoot();

    // ---- The Herald's log: a sheet over the inspector; closed, the inspector is there again. ----
    stop = "log";
    await tap(id("herald-bell"));
    const log = (await reachable(["log", "log: close"]))["log"];
    if (log != null && (Math.abs(log.w - strip.width) > 1 || Math.abs(log.y + log.h - strip.height) > 1)) fail(`the log is not a sheet from the lower edge (${describe(log)})`);
    await apart(["log", ...TOP]);
    await shoot();
    await tap(id("herald-log-close"));
    if ((await count(id("herald-log"))) !== 0) fail("the log did not close at its button");
    await tap(id("inspector-close"));
    if ((await count(id("inspector"))) !== 0) fail("the inspector did not close at its button");

    // ---- The menu: a sheet of rows, the voice setting one of them. ----
    stop = "menu";
    await tap(id("menu-button"));
    const menu = (await reachable(["menu", "menu: voice", "menu: music", "menu: music volume", "menu: music switch"]))["menu"];
    if (menu != null && (Math.abs(menu.w - strip.width) > 1 || Math.abs(menu.y + menu.h - strip.height) > 1)) fail(`the menu is not a sheet from the lower edge (${describe(menu)})`);
    await shoot();
    // The switch of the music shares its row with the slider; its own size is checked above.
    await reachableInside("the menu's entries", `${id("game-menu")} button:not([disabled]):not(${id("music-mute")})`, 6, [300, 46]);
    const muted = (): Promise<string> => call<string>(`${one(id("voice-row"))}?.getAttribute("data-muted") ?? ""`);
    const voiceBefore = await muted();
    await tap(id("voice-row"));
    if ((await muted()) === voiceBefore) fail("a tap on the voice row did not switch the voice");
    await tap(id("voice-row"));
    if ((await muted()) !== voiceBefore) fail("a second tap on the voice row did not switch the voice back");
    stop = "save name";
    await tap(id("menu-save-as"));
    await reachable(["save name", "save name: field", "save name: back", "save name: save"]);
    await apart(["save name: back", "save name: save"]);
    await shoot();
    await tap(id("save-name-accept"));
    stop = "save notice";
    if (await until("the notice of the save", async () => (await count(id("save-notice"))) > 0, 10_000)) {
      await reachable(["save notice", "save notice: close", ...BOTTOM]);
      await apart(["save notice", ...TOP, ...BOTTOM]);
      await shoot();
      await tap(id("save-notice-close"));
    }
    stop = "menu closes";
    await tap(id("menu-button"));
    await tap(id("menu-resume"));
    if ((await count(id("game-menu"))) !== 0) fail("the menu did not close at \"back to the town\"");

    // ---- Clearing: the two ends by two taps, and nothing goes until "demolish" is pressed. ----
    stop = "clearing";
    await tap(id("dock-demolish"));
    if ((await facts()).tool !== "demolish") fail(`the demolish button was tapped and the tool in hand is "${(await facts()).tool}"`);
    await bringToFree({ x: WELL.x, y: WELL.y + 2 });
    await tapAt(await at(ROAD_FROM));
    await tapAt(await at(ROAD_TO));
    const marked = await facts();
    if (marked.draft?.points !== 2) fail(`two taps with the demolish tool left the draft ${JSON.stringify(marked.draft)}`);
    if (marked.funds !== dug.funds) fail("two taps with the demolish tool changed the purse");
    await reachable(["draft bar", "draft: discard", "draft: build"]);
    await shoot();
    await tap(id("draft-confirm"));
    if ((await count(id("confirm-dialog"))) > 0) {
      stop = "question";
      await reachable(["question", "question: no", "question: yes"]);
      await apart(["question: no", "question: yes"]);
      await shoot();
      await tap(id("confirm-accept"));
    }
    const cleared = await facts();
    if (cleared.draft !== null) fail("the draft stayed after \"demolish\"");
    await tap(id("dock-demolish"));
    if ((await facts()).tool !== "inspect") fail("a second tap on the demolish button did not put the tool down");

    const error = await call<string | null>("window.__game.error");
    if (typeof error === "string") fail(`page error: ${error}`);

    // ---- The title screen and the saves screen. ----
    stop = "title";
    const next = new URL(await call<string>("window.location.href"));
    next.search = "?title=1&picture=still&sw=0&debug=1";
    await page.goto(next.href, { waitUntil: "load", timeout: 60_000 });
    await page.waitForFunction(`document.querySelector('${id("title-screen")}') !== null`, undefined, { timeout: READY_MS });
    await sleep(1200);
    await pageBox(false);
    await reachable(["title: continue", "title: new game", "title: load"]);
    await apart(["title: continue", "title: new game", "title: load"]);
    await sizes(["title: continue", "title: new game", "title: load"]);
    await shoot();
    stop = "saves";
    await tap(id("title-load"));
    await sleep(800);
    await reachable(["saves: close", "saves: add from a file"]);
    await shoot();
    await reachableInside("the saves screen's buttons", `${id("saves-screen")} button`, 4, [36, 36]);
    await tap(id("saves-close"));
    if ((await count(id("saves-screen"))) !== 0) fail("the saves screen did not close at its button");

    if (session.consoleErrors.length > 0) fail(`console errors: ${session.consoleErrors.join(" | ")}`);
  } catch (error) {
    fail(`the walk stopped: ${String(error instanceof Error ? error.message : error).slice(0, 400)}`);
  } finally {
    await session.close();
    console.log(`  ${window.name}: ${problems.length === 0 ? "every stop holds" : `${String(problems.length)} problems`}`);
  }
  return problems;
}
