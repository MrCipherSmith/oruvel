// The player's hands and eyes. Every action is a real mouse or keyboard event at a screen
// point; the debug handle is only read (where a tile is, which tick it is). No method here
// can send a command to the simulation, and none may be added.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { MouseButton, Page } from "./browser.js";
import {
  clockExpression, factsExpression, factsLine, runUntilExpression, tilePointExpression, toFacts, type Clock, type Facts, type RunGoal, type RunReport,
} from "./facts.js";
import { shotLines, stepLine, type Recorder } from "./record.js";
import { CONTROLS, MAP_SURFACE, TOOLS, cardSelector, categorySelector, testIdSelector, type ControlName, type ToolName } from "./uiContract.js";

export interface Point {
  readonly x: number;
  readonly y: number;
}
export type Tile = Point;
export type Modifier = "Shift" | "Alt" | "Control";

export interface ClickOptions {
  readonly button?: MouseButton;
  readonly hold?: readonly Modifier[];
}

/** A tile or a control that a player could not click now. The message says what to do. */
export class NotReachable extends Error {
  override readonly name = "NotReachable";
}

export const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

const at = (point: Point): string => `${String(Math.round(point.x))},${String(Math.round(point.y))}`;
const tileName = (tile: Tile): string => `(${String(tile.x)}, ${String(tile.y)})`;

/** "Ctrl+KeyZ" as Playwright wants it. Keys are physical codes: "KeyW", "Space", "Digit1", "Escape". */
export function chord(keys: string): string {
  return keys.split("+").map((key) => (key === "Ctrl" ? "Control" : key === "Cmd" ? "Meta" : key)).join("+");
}

/** Mouse positions for a drag between two points: about one per 20 pixels, at least `least`. */
export function dragSteps(from: Point, to: Point, least = 8): number {
  return Math.max(least, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 20));
}

export class Player {
  constructor(private readonly page: Page, readonly recorder: Recorder) {}

  // ------------------------------------------------------------------------- the map

  async clickTile(x: number, y: number, options: ClickOptions = {}): Promise<void> {
    const point = await this.tilePoint({ x, y }, true);
    await this.note(`clickTile (${String(x)}, ${String(y)})${describe(options)} at ${at(point)}`);
    await this.click(point, options);
  }

  async hoverTile(x: number, y: number): Promise<void> {
    const point = await this.tilePoint({ x, y }, true);
    await this.note(`hoverTile (${String(x)}, ${String(y)}) at ${at(point)}`);
    await this.page.mouse.move(point.x, point.y, { steps: 4 });
    await this.settle();
  }

  /** Presses on `from`, moves the mouse to `to` and lets go. The end may lie over a panel, as in a real drag. */
  async dragTiles(from: Tile, to: Tile, options: ClickOptions = {}): Promise<void> {
    const start = await this.tilePoint(from, true);
    const end = await this.tilePoint(to, false);
    await this.note(`dragTiles ${tileName(from)} to ${tileName(to)}${describe(options)} at ${at(start)} to ${at(end)}`);
    await this.drag(start, end, options);
  }

  /**
   * Brings a tile to the middle of the free part of the window by dragging the ground with the
   * right button, as a player does. It stops where the map ends.
   */
  async lookAt(x: number, y: number): Promise<void> {
    await this.note(`lookAt (${String(x)}, ${String(y)})`);
    const size = await this.windowSize();
    // The dock takes more room below than the top bar does above.
    const middle = { x: size.x / 2, y: size.y / 2 - 20 };
    const limit = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
    let last: Point | null = null;
    for (let i = 0; i < 20; i++) {
      const tile = await this.tileOnScreen(x, y);
      const dx = limit(middle.x - tile.x, size.x * 0.3);
      const dy = limit(middle.y - tile.y, size.y * 0.25);
      const stuck = last !== null && Math.hypot(tile.x - last.x, tile.y - last.y) < 2;
      if (Math.hypot(dx, dy) < 8 || stuck) return;
      last = tile;
      await this.drag({ x: middle.x - dx / 2, y: middle.y - dy / 2 }, { x: middle.x + dx / 2, y: middle.y + dy / 2 }, { button: "right" });
    }
  }

  /** Where the middle of a tile is in the window, once the view stands still. It may be outside or under a panel. */
  async tileOnScreen(x: number, y: number): Promise<Point> {
    await this.viewAtRest();
    const point = (await this.page.evaluate(tilePointExpression(x, y))) as Point | null;
    if (point === null) throw new Error("The debug handle gives no place for a tile: open the address with debug=1.");
    return point;
  }

  /** Turns the wheel: a positive number of notches comes nearer. Over the middle of the window unless told where. */
  async wheelZoom(notches: number, over?: Point): Promise<void> {
    const size = await this.windowSize();
    const point = over ?? { x: size.x / 2, y: size.y / 2 };
    await this.note(`wheelZoom ${String(notches)} at ${at(point)}`);
    await this.page.mouse.move(point.x, point.y);
    for (let i = 0; i < Math.abs(Math.trunc(notches)); i++) {
      await this.page.mouse.wheel(0, notches > 0 ? -100 : 100);
      // The game takes one step per gesture; a gesture is over after 180 ms of silence.
      await this.settle();
      await sleep(300);
    }
    await this.viewAtRest();
  }

  // ------------------------------------------------------------------------- the interface

  /** Takes a building, the road or "demolish" in hand by clicking the dock (and the card in its tray). */
  async chooseTool(tool: ToolName): Promise<void> {
    const category = TOOLS[tool];
    await this.note(`chooseTool ${tool}`);
    const control = category === null ? CONTROLS.demolish : cardSelector(tool);
    const held = async (): Promise<boolean> => (await this.attribute(CONTROLS.inHand, "data-id")) === tool;
    if (category !== null && !(await this.exists(control))) {
      // A tray folds when its card is taken; what is in hand then is named above the dock.
      if (await held()) return;
      await this.clickSelector(categorySelector(category));
      // A category with one thing to build has no tray: it gives that thing at once.
      await this.until(async () => (await this.exists(control)) || (await held()), `${tool} was not offered after a click on the category ${category}`);
      if (!(await this.exists(control))) return;
    }
    // A click on a tool already in hand would put it down again.
    if ((await this.attribute(control, "aria-pressed")) !== "true") await this.clickSelector(control);
  }

  /** Clicks a control by its short name in `uiContract.ts`, or by any `data-testid`. */
  async clickControl(control: ControlName | { readonly testId: string }): Promise<void> {
    await this.note(`clickControl ${typeof control === "string" ? control : control.testId}`);
    await this.clickSelector(selectorOf(control));
  }

  /** The visible text of a control or panel, or null when it is not on screen. */
  async readControl(control: ControlName | { readonly testId: string }): Promise<string | null> {
    return (await this.page.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selectorOf(control))}); return el && el.getClientRects().length > 0 ? el.innerText.trim() : null; })()`,
    )) as string | null;
  }

  /** Waits until a control or panel is on screen, and returns its text: a notice that follows a save, a list that is being read. */
  async waitForControl(control: ControlName | { readonly testId: string }, timeoutMs = 10_000): Promise<string> {
    let text: string | null = null;
    await this.until(async () => (text = await this.readControl(control)) !== null, `${typeof control === "string" ? control : control.testId} did not appear`, timeoutMs);
    return text ?? "";
  }

  /** All text on the screen, as a player could read it. */
  async screenText(): Promise<string> {
    return (await this.page.evaluate("document.body.innerText")) as string;
  }

  // ------------------------------------------------------------------------- keyboard, window

  /** One key or chord, by physical key: "Space", "KeyQ", "Digit2", "Escape", "Ctrl+KeyZ". */
  async pressKey(keys: string): Promise<void> {
    await this.note(`pressKey ${keys}`);
    await this.page.keyboard.press(chord(keys));
    await this.settle();
  }

  /** Types into the field that has the focus, for example the name of a save. */
  async typeText(text: string): Promise<void> {
    await this.note(`typeText ${text}`);
    await this.page.keyboard.type(text);
    await this.settle();
  }

  /** Holds one key for a time: moving the view with W A S D or the arrow keys. */
  async holdKey(key: string, ms: number): Promise<void> {
    await this.note(`holdKey ${key} for ${String(ms)} ms`);
    await this.page.keyboard.down(chord(key));
    try {
      await sleep(ms);
    } finally {
      await this.page.keyboard.up(chord(key));
    }
    await this.settle();
  }

  /** A click at a screen point, wherever that is. For what has no tile and no name. */
  async clickPoint(x: number, y: number, options: ClickOptions = {}): Promise<void> {
    await this.note(`clickPoint ${at({ x, y })}${describe(options)}`);
    await this.click({ x, y }, options);
  }

  /** A drag between screen points. They may lie outside the window. */
  async dragPoints(from: Point, to: Point, options: ClickOptions = {}): Promise<void> {
    await this.note(`dragPoints ${at(from)} to ${at(to)}${describe(options)}`);
    await this.drag(from, to, options);
  }

  async resizeWindow(width: number, height: number): Promise<void> {
    await this.note(`resizeWindow ${String(width)}x${String(height)}`);
    await this.page.setViewportSize({ width, height });
    await this.settle();
  }

  /** Reloads the page, as F5 does, and waits until the game answers again. */
  async reload(): Promise<void> {
    await this.note("reload");
    await this.page.reload({ waitUntil: "load", timeout: 60_000 });
    await this.waitForGame();
  }

  /**
   * Opens the same address with other parameters, for example { lang: "en" }; null takes one
   * away. This loads the page anew.
   */
  async openWith(parameters: Readonly<Record<string, string | null>>): Promise<void> {
    const url = new URL(this.page.url());
    for (const [name, value] of Object.entries(parameters)) {
      if (value === null) url.searchParams.delete(name);
      else url.searchParams.set(name, value);
    }
    await this.note(`open ${url.href}`);
    await this.page.goto(url.href, { waitUntil: "load", timeout: 60_000 });
    await this.waitForGame();
  }

  /**
   * Opens the same address with `title=1&picture=still`: the title screen, which the runner's address skips.
   * From there `clickControl("titleContinue")` or `clickControl("titleNew")`, then `waitForGame()`.
   */
  async openTitle(): Promise<void> {
    const url = new URL(this.page.url());
    url.searchParams.set("title", "1");
    // Painted once: the moving picture would slow a session without a graphics card.
    url.searchParams.set("picture", "still");
    await this.note(`open ${url.href}`);
    await this.page.goto(url.href, { waitUntil: "load", timeout: 60_000 });
    await this.until(() => this.exists(CONTROLS.title), "the title screen did not appear", 60_000);
    await this.settle();
  }

  /**
   * Puts a save written by `pnpm --filter @rc/settler scenes` or `scenes2` in place of every save
   * of this session and opens the game on it. Not something a player does: for looking at a
   * moment that takes hours to reach.
   */
  async openScene(file: string): Promise<void> {
    await this.note(`openScene ${file}`);
    const url = new URL(this.page.url());
    url.searchParams.delete("new");
    url.searchParams.delete("title");
    // A picture of the same site: no game runs there that could save over the scene.
    await this.page.goto(new URL("./icons/icon-192.png", url).href, { waitUntil: "load", timeout: 60_000 });
    await this.page.evaluate(`new Promise((done, failed) => {
      const { envelope, payload } = ${readFileSync(file, "utf8")};
      const bytes = Uint8Array.from(atob(payload), (letter) => letter.charCodeAt(0));
      const opening = indexedDB.open("rc", 1);
      opening.onerror = () => failed(opening.error);
      opening.onsuccess = () => {
        const change = opening.result.transaction(["saves", "meta"], "readwrite");
        // Without its index the game reads the store anew: else it looks for the saves that were there before.
        change.objectStore("meta").delete("slotIndex");
        change.objectStore("saves").clear();
        change.objectStore("saves").put({ ...envelope, payload: bytes.buffer }, envelope.missionId + "/auto/1");
        change.oncomplete = () => { opening.result.close(); done(true); };
        change.onabort = () => failed(change.error);
      };
    })`);
    await this.page.goto(url.href, { waitUntil: "load", timeout: 60_000 });
    await this.waitForGame();
  }

  /**
   * For a step that makes the game start its page again: a save loaded from the menu or its
   * list, the quick load, the menu's way to the title. Takes the step, waits for the new
   * page, and then for the town ("game") or for the title screen ("title").
   */
  async restartingPage(step: () => Promise<void>, then: "game" | "title" = "game"): Promise<void> {
    await this.page.evaluate("window.__playtestOldPage = true");
    // The step's own last look at the page may meet the page as it goes: that is what was asked for.
    await step().catch((error: unknown) => {
      if (!/context was destroyed|navigat/i.test(error instanceof Error ? error.message : String(error))) throw error;
    });
    await this.until(
      async () => (await this.page.evaluate("window.__playtestOldPage !== true && document.readyState === 'complete'")) === true,
      "the game did not start its page again",
      60_000,
    );
    if (then === "game") await this.waitForGame();
    else await this.until(() => this.exists(CONTROLS.title), "the title screen did not appear", 60_000);
    await this.settle();
  }

  // ------------------------------------------------------------------------- time and evidence

  /**
   * Waits until the simulation has gone `ticks` further. Fails at once when the game is paused
   * or has stopped, and when the clock stands still for 15 s for another reason.
   */
  async waitTicks(ticks: number, stallMs = 15_000): Promise<void> {
    await this.note(`waitTicks ${String(ticks)}`);
    const start = await this.tick();
    if (start === null) throw new Error("waitTicks needs the debug handle: open the address with debug=1.");
    let last = start;
    let movedAt = Date.now();
    while (last < start + ticks) {
      const clock = await this.clock();
      const now = clock?.tick ?? null;
      if (clock !== null && clock.error !== null) throw new Error(`waitTicks: the game has stopped: ${clock.error}`);
      if (now !== null && now < last) throw new Error(`waitTicks: the tick went back from ${String(last)} to ${String(now)} (a reload?).`);
      if (now !== null && now > last) {
        last = now;
        movedAt = Date.now();
      } else if (clock?.paused === true) {
        throw new Error(`waitTicks: the game is paused at tick ${String(last)}. Press Space or choose a speed first.`);
      } else if (Date.now() - movedAt > stallMs) {
        throw new Error(`waitTicks: the clock has stood at tick ${String(last)} for ${String(stallMs)} ms.`);
      }
      await sleep(100);
    }
  }

  /**
   * Lets the town run fast until something comes, and has it stand still then (address: `fast=16`).
   * "month", "payDay", "herald" (any new line), "decide" (a notice or warning, another step of the guide, a
   * letter, a question, a caravan) or "ticks". Runs `atMostTicks` at most: three months unless told.
   */
  async runUntil(goal: RunGoal, atMostTicks = 2880): Promise<RunReport> {
    await this.note(`runUntil ${goal}, ${String(atMostTicks)} ticks at most`);
    const report = (await this.page.evaluate(runUntilExpression(goal, atMostTicks))) as RunReport | null;
    if (report === null) throw new Error("runUntil needs the fast page: open the address with debug=1&fast=16.");
    await this.settle();
    await this.note(`stood still at ${String(report.tick)}: ${report.why}${report.what === null ? "" : ` (${report.what})`}, after ${String(report.realMs)} ms`);
    return report;
  }

  /**
   * Waits for the turn of the month, when the game saves the town by itself, and a moment
   * longer for the writing. The clock must run; the shortest wait is at 4x.
   */
  async waitForAutosave(): Promise<void> {
    await this.note("waitForAutosave");
    const month = async (): Promise<string> => {
      const date = (await this.facts())?.date as { year?: number; month?: number } | null | undefined;
      return `${String(date?.year)}/${String(date?.month)}`;
    };
    const start = await month();
    while ((await month()) === start) await this.waitTicks(10);
    await sleep(2000);
  }

  /** What the debug handle shows, or null when the page has none. */
  async facts(): Promise<Facts | null> {
    return toFacts(await this.page.evaluate(factsExpression()));
  }

  /** Writes the next numbered screenshot and its caption line. Returns the file's full path. */
  async shot(name: string, caption = name): Promise<string> {
    await this.settle();
    const file = this.recorder.nextFile(name, "png");
    const path = resolve(this.recorder.folder, file);
    await this.page.screenshot({ path, timeout: 60_000 });
    this.recorder.append(shotLines(await this.tick(), file, caption));
    return path;
  }

  /** Writes the tester's own words into the log: what was expected, what was seen. */
  async say(text: string): Promise<void> {
    await this.note(`NOTE ${text}`);
  }

  /** Writes the current facts into the log and returns them. */
  async noteFacts(): Promise<Facts | null> {
    const facts = await this.facts();
    await this.note(`FACTS ${factsLine(facts)}`);
    return facts;
  }

  /** Waits until the town is there and its clock may run. Fails when the page says why it is not. */
  async waitForGame(timeoutMs = 180_000): Promise<void> {
    let clock: Clock | null = null;
    await this.until(async () => {
      clock = await this.clock();
      return clock !== null && (clock.ready || clock.error !== null);
    }, "the page has no debug handle that is ready (an older build, or debug=1 is missing)", timeoutMs);
    const { error } = clock as unknown as Clock;
    if (error !== null) throw new Error(`the game did not start: ${error}`);
    await this.settle();
  }

  // ------------------------------------------------------------------------- inside

  private async note(text: string): Promise<void> {
    this.recorder.append(stepLine(await this.tick(), text));
  }

  private async clock(): Promise<Clock | null> {
    try {
      return (await this.page.evaluate(clockExpression())) as Clock | null;
    } catch {
      // Between two documents (a reload) there is nothing to ask.
      return null;
    }
  }

  private async tick(): Promise<number | null> {
    return (await this.clock())?.tick ?? null;
  }

  /**
   * Waits until the view stands still: it glides after a wheel notch, a turn or a pan, and a
   * tile's place is worth nothing until it has arrived. Goes on after some seconds, because a view
   * that follows a walker never rests.
   */
  private async viewAtRest(): Promise<void> {
    const places = async (): Promise<number[] | null> => {
      const points = [await this.page.evaluate(tilePointExpression(0, 0)), await this.page.evaluate(tilePointExpression(40, 40))] as (Point | null)[];
      return points.some((point) => point === null) ? null : points.flatMap((point) => [point?.x ?? 0, point?.y ?? 0]);
    };
    let last = await places();
    for (let i = 0; i < 60 && last !== null; i++) {
      await sleep(50);
      await this.settle();
      const now = await places();
      if (now === null || now.every((value, index) => Math.abs(value - (last?.[index] ?? 0)) < 0.2)) return;
      last = now;
    }
  }

  private async windowSize(): Promise<Point> {
    return (await this.page.evaluate("({ x: innerWidth, y: innerHeight })")) as Point;
  }

  private async tilePoint(tile: Tile, mustReachMap: boolean): Promise<Point> {
    const point = await this.tileOnScreen(tile.x, tile.y);
    const size = await this.windowSize();
    if (!(point.x >= 0 && point.y >= 0 && point.x < size.x && point.y < size.y)) {
      throw new NotReachable(`Tile ${tileName(tile)} is outside the window (${at(point)}). Move the view first, for example with lookAt.`);
    }
    if (mustReachMap) {
      const cover = await this.topmost(point, MAP_SURFACE);
      if (cover !== null) throw new NotReachable(`Tile ${tileName(tile)} at ${at(point)} is covered by ${cover}. Move the view, or close that panel.`);
    }
    return point;
  }

  /** Null when the element at the point is (in) `selector`; otherwise what is there instead. */
  private async topmost(point: Point, selector: string): Promise<string | null> {
    return (await this.page.evaluate(`(() => {
      const hit = document.elementFromPoint(${String(point.x)}, ${String(point.y)});
      if (hit && hit.closest(${JSON.stringify(selector)})) return null;
      const named = hit && hit.closest("[data-testid]");
      return named ? named.dataset.testid : hit ? hit.tagName.toLowerCase() + (hit.id ? "#" + hit.id : "") : "nothing";
    })()`)) as string | null;
  }

  private async exists(selector: string): Promise<boolean> {
    return (await this.page.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`)) === true;
  }

  private async attribute(selector: string, name: string): Promise<string | null> {
    return (await this.page.evaluate(`document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(name)}) ?? null`)) as string | null;
  }

  private async clickSelector(selector: string): Promise<void> {
    const point = (await this.page.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    })()`)) as Point | null;
    if (point === null) throw new NotReachable(`${selector} is not on the screen.`);
    const cover = await this.topmost(point, selector);
    if (cover !== null) throw new NotReachable(`${selector} at ${at(point)} is covered by ${cover}.`);
    await this.click(point, {});
  }

  private async click(point: Point, options: ClickOptions): Promise<void> {
    await this.page.mouse.move(point.x, point.y, { steps: 4 });
    await this.held(options.hold, async () => {
      await this.page.mouse.down({ button: options.button ?? "left" });
      await this.page.mouse.up({ button: options.button ?? "left" });
    });
    await this.settle();
  }

  private async drag(from: Point, to: Point, options: ClickOptions): Promise<void> {
    await this.page.mouse.move(from.x, from.y, { steps: 4 });
    await this.held(options.hold, async () => {
      await this.page.mouse.down({ button: options.button ?? "left" });
      await this.page.mouse.move(to.x, to.y, { steps: dragSteps(from, to) });
      await this.settle();
      await this.page.mouse.up({ button: options.button ?? "left" });
    });
    await this.settle();
  }

  private async held(keys: readonly Modifier[] | undefined, action: () => Promise<void>): Promise<void> {
    for (const key of keys ?? []) await this.page.keyboard.down(key);
    try {
      await action();
    } finally {
      for (const key of keys ?? []) await this.page.keyboard.up(key);
    }
  }

  /** Lets the page draw two frames, so that the next look sees the result of the last action. */
  private async settle(): Promise<void> {
    await this.page.evaluate(
      "new Promise((done) => { const end = setTimeout(done, 3000); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(end); done(); })); })",
    );
  }

  private async until(condition: () => Promise<boolean>, failure: string, timeoutMs = 10_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (!(await condition().catch(() => false))) {
      if (Date.now() > deadline) throw new Error(`${failure} (waited ${String(timeoutMs)} ms).`);
      await sleep(100);
    }
  }
}

function selectorOf(control: ControlName | { readonly testId: string }): string {
  return typeof control === "string" ? CONTROLS[control] : testIdSelector(control.testId);
}

function describe(options: ClickOptions): string {
  const parts = [...(options.hold ?? []), ...(options.button && options.button !== "left" ? [`${options.button} button`] : [])];
  return parts.length === 0 ? "" : ` with ${parts.join(" and ")}`;
}
