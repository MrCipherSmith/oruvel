// The Almanac in the browser (D_reference_book), as a part of `pnpm shot --game` and alone
// as `pnpm shot --book`. Opens the game itself (a new city, the debug handle, no service
// worker) in a full window, in a low one and in a tall one held as a phone, and checks what
// only a browser can tell:
//
//   - the "?" button is on the page, inside the window, as large as the arrangement asks,
//     takes a press, and lies on none of its neighbours
//   - the book opens from the menu, from the "?" button, by its key, and from the "how it
//     works" link of a building's panel, at that building's entry; the clock stands while it
//     is open and goes on when it closes
//   - every section opens, has entries, shows no text key and no unfilled parameter, and
//     every picture of the kit came; the sheet lies inside the window
//   - the watch post's panel says how its watchman's round goes, why nobody leaves when the
//     post has no hands, and washes the ground the round can look after
//   - the treasury's note says that the Council's rings are a stock and when more come
//
// Pictures for whoever looks: `book-*.png` and `watch-post-panel-*.png` in `shots-out/`.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";
import { LOOK, describe, overlap, type Found, type Point } from "./touchLayout.js";
import { takeTool } from "./takeTool.js";

interface BookWindow { readonly name: string; readonly width: number; readonly height: number; readonly kind: "full" | "low" | "tall"; readonly touch: boolean }

const WINDOWS: readonly BookWindow[] = [
  { name: "1280x800", width: 1280, height: 800, kind: "full", touch: false },
  { name: "1024x640", width: 1024, height: 640, kind: "full", touch: false },
  { name: "826x378", width: 826, height: 378, kind: "low", touch: true },
  { name: "402x874", width: 402, height: 874, kind: "tall", touch: true },
];
/** The sections every book of mission 1 has, in their order. */
const SECTIONS = ["start", "buildings", "people", "houses", "river", "food", "fire", "treasury", "goals"] as const;
/** The least size of the "?" button: a round button of the bar, as the menu button beside it (D_touch_upright_phone). */
const BUTTON_LEAST = { full: 28, low: 36, tall: 36 } as const;
/**
 * Where a finger presses: the least height of a row of the contents (in the tall window the
 * rows are the page; in the low one they stand beside it), of a link, and of the close button.
 * A page turned by mistake costs nothing and the next press takes it back, so these may be
 * lower than 44 (D_touch_upright_phone).
 */
const ROW_LEAST = { low: 36, tall: 44 } as const;
const LINK_LEAST = 34;
const CLOSE_LEAST = 36;
/** The town of the first-player walk: the road's row and end, lots south of it, and a place for a post by the road. */
const ROAD_ROW = 8;
const ROAD_END = { x: 45, y: ROAD_ROW };
const LOTS = { from: { x: 52, y: 9 }, to: { x: 57, y: 10 } };
const POST = { x: 50, y: ROAD_ROW + 1 };

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;

export async function runBookShots(args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  // `--book 402x874` walks that window alone.
  const only = args.get("book");
  for (const window of WINDOWS) {
    if (only === undefined || only === "true" || window.name === only) problems.push(...(await walk(window, args)));
  }
  return problems;
}

async function walk(window: BookWindow, args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  const texts = JSON.parse(readFileSync(resolve(REPO_ROOT, "packages/content/text/ru.json"), "utf8")) as Record<string, string>;
  const session = await openPage(
    {
      url: args.get("url") ?? null, rebuild: false, width: window.width, height: window.height, query: "debug=1&new=1&sw=0&dpr=1", touch: window.touch,
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000,
    },
    "__game",
    "The game",
  );
  const { page } = session;
  let stop = "start";
  const fail = (problem: string): void => void problems.push(`book ${window.name}, ${stop}: ${problem}`);
  const say = (line: string): void => console.log(`  book ${window.name}, ${stop}: ${line}`);
  const call = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const look = (selector: string): Promise<Found | null> => call(`(() => { const look = ${LOOK}; return look(document.querySelector(${JSON.stringify(selector)})); })()`);
  const data = (selector: string, name: string): Promise<string | null> => call(`document.querySelector(${JSON.stringify(selector)})?.dataset[${JSON.stringify(name)}] ?? null`);
  const textOf = (selector: string): Promise<string> => call(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ""`);
  const paused = (): Promise<boolean> => call("window.__game.paused === true");
  const press = async (selector: string): Promise<void> => {
    if (window.touch) await page.locator(selector).tap({ timeout: 15_000 });
    else await page.locator(selector).click({ timeout: 15_000 });
    await sleep(350);
  };
  const until = async (what: string, done: () => Promise<boolean>, longest = 10_000): Promise<boolean> => {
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
  const shoot = async (name: string): Promise<void> => {
    const file = resolve(SHOTS_OUT_DIR, `${name}-${window.name}.png`);
    writeFileSync(file, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
    console.log(file);
  };
  const inside = (box: Found): boolean => box.x >= -0.5 && box.y >= -0.5 && box.x + box.w <= window.width + 0.5 && box.y + box.h <= window.height + 0.5;
  /** What is wrong with the words and pictures of the open book: text keys, unfilled parameters, pictures that did not come. */
  const pageFaults = (): Promise<{ keys: string; holes: string; pictures: number; broken: number; entries: number; figures: number }> => call(`(() => {
    const book = document.querySelector('[data-testid="ref-book"]');
    const words = book?.innerText ?? "";
    const pictures = [...(book?.querySelectorAll("img") ?? [])];
    return {
      keys: (words.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(" "),
      holes: (words.match(/\\{[A-Za-z0-9]+\\}/g) ?? []).join(" "),
      pictures: pictures.length,
      broken: pictures.filter((picture) => !picture.complete || picture.naturalWidth === 0).length,
      entries: book?.querySelectorAll('[data-testid="book-entry"]').length ?? 0,
      figures: book?.querySelectorAll('[data-testid="book-figure"]').length ?? 0,
    };
  })()`);
  const bookOpen = async (): Promise<boolean> => (await count(id("ref-book"))) === 1;
  const closeBook = async (): Promise<void> => {
    await press(id("book-close"));
    await until("the book to close", async () => !(await bookOpen()));
  };

  try {
    // ---- The letter is read; the town runs. ----
    if ((await count(id("mission-letter"))) === 1) await press(id("letter-begin"));
    await until("the clock to run after the letter", async () => !(await paused()), 15_000);

    // ---- The "?" button among its neighbours. ----
    stop = "button";
    const button = await look(id("book-button"));
    const least = BUTTON_LEAST[window.kind];
    if (button === null) {
      fail('no "?" button on the page');
    } else {
      if (!inside(button)) fail(`the "?" button leaves the window (${describe(button)})`);
      if (!button.hit) fail(`the "?" button is covered (${describe(button)})`);
      if (button.w < least - 0.5 || button.h < least - 0.5) fail(`the "?" button is ${describe(button)}, smaller than ${String(least)}x${String(least)}`);
      for (const [name, selector] of [["menu button", id("menu-button")], ["bell", id("herald-bell")], ["status", '[data-value="funds"]'], ["pause", '[data-time="pause"]'], ["dock", id("build-dock")], ["guide", `${id("guide")} > *`]] as const) {
        const other = await look(selector);
        if (other !== null && overlap(button, other)) fail(`the "?" button (${describe(button)}) lies on the ${name} (${describe(other)})`);
      }
      say(`the "?" button is ${describe(button)}; its words: "${(await call<string>(`document.querySelector('${id("book-button")}')?.getAttribute("aria-label") ?? ""`))}"`);
    }

    // ---- From the menu: the clock stands while the book is open and goes on after it. ----
    stop = "from the menu";
    await press(id("menu-button"));
    if ((await count(id("menu-book"))) !== 1) {
      fail("the menu has no entry for the book");
    } else {
      const entry = await look(id("menu-book"));
      // The entry is a row of the menu like the others: no lower than the first of them.
      const first = await look(id("menu-resume"));
      if (entry !== null && first !== null && entry.h < first.h - 0.5) fail(`the menu's entry for the book is ${describe(entry)}, lower than the menu's first row (${describe(first)})`);
      await press(id("menu-book"));
      if (!(await bookOpen())) fail("the menu's entry did not open the book");
      if ((await count(id("game-menu"))) !== 0) fail("the menu stayed open behind the book");
      if (!(await paused())) fail("the clock runs behind the open book");
      const tick = await call<number>("window.__game.tick");
      await sleep(1200);
      if ((await call<number>("window.__game.tick")) !== tick) fail("the town went on while the book was open");
      const sheet = await look(id("ref-book"));
      if (sheet === null || !inside(sheet)) fail(`the book's sheet leaves the window (${sheet === null ? "not found" : describe(sheet)})`);
      else say(`the sheet is ${describe(sheet)}; the page reads "${String(await data(id("ref-book"), "page"))}"`);
      if ((await data(id("ref-book"), "page")) !== "contents") fail(`from the menu the book opened at "${String(await data(id("ref-book"), "section"))}", not at its contents`);
      const rows = await call<string[]>(`[...document.querySelectorAll('${id("book-section")}')].map((row) => row.dataset.section ?? "")`);
      if (rows.join(" ") !== SECTIONS.join(" ")) fail(`the contents list "${rows.join(" ")}", not "${SECTIONS.join(" ")}"`);
      const close = await look(id("book-close"));
      if (close === null || !close.hit) fail("the close button of the book is not there or is covered");
      else if (window.touch && (close.w < CLOSE_LEAST - 0.5 || close.h < CLOSE_LEAST - 0.5)) fail(`the close button of the book is ${describe(close)}`);
      if (window.kind !== "full") {
        const least = ROW_LEAST[window.kind];
        const small = await call<string[]>(`[...document.querySelectorAll('${id("book-section")}')].filter((row) => row.getBoundingClientRect().height < ${String(least - 0.5)}).map((row) => row.dataset.section + " " + Math.round(row.getBoundingClientRect().height))`);
        if (small.length > 0) fail(`rows of the contents lower than ${String(least)}: ${small.join(", ")}`);
        const links = await call<string[]>(`[...document.querySelectorAll('${id("book-contents-entry")}, ${id("book-see")}')].filter((link) => link.getBoundingClientRect().height < ${String(LINK_LEAST - 0.5)}).map((link) => link.dataset.entry + " " + Math.round(link.getBoundingClientRect().height))`);
        if (links.length > 0) fail(`links of the book lower than ${String(LINK_LEAST)}: ${links.slice(0, 6).join(", ")}`);
      }
      await shoot("book-contents");

      // ---- Every section. ----
      let slowestWheel = 0;
      for (const section of SECTIONS) {
        stop = `section ${section}`;
        if (window.kind === "tall" && (await data(id("ref-book"), "page")) === "leaf") await press(id("book-back"));
        await call(`document.querySelector('${id("book-section")}[data-section="${section}"]')?.scrollIntoView({ block: "nearest" })`);
        await press(`${id("book-section")}[data-section="${section}"]`);
        if ((await data(id("book-page"), "section")) !== section) {
          fail(`the page shows "${String(await data(id("book-page"), "section"))}"`);
          continue;
        }
        // Pictures are asked for as they come into view: bring each one in, then let them load.
        await call(`(async () => { for (const picture of document.querySelectorAll('${id("ref-book")} img')) { picture.loading = "eager"; } })()`);
        await until("the pictures of the section", async () => (await pageFaults()).broken === 0, 8000);
        const faults = await pageFaults();
        if (faults.entries === 0) fail("the section has no entries");
        if (faults.keys !== "") fail(`text keys on the page: ${faults.keys}`);
        if (faults.holes !== "") fail(`unfilled parameters on the page: ${faults.holes}`);
        if (faults.broken > 0) fail(`${String(faults.broken)} of ${String(faults.pictures)} pictures did not come`);
        const sheetNow = await look(id("ref-book"));
        if (sheetNow === null || !inside(sheetNow)) fail("the sheet leaves the window");
        // A wheel over the page scrolls it, although the map under the open book takes no wheel.
        if (!window.touch) {
          const place = await call<{ x: number; y: number; more: number; top: number } | null>(`(() => { const p = document.querySelector('${id("book-page")}'); if (p === null) return null; p.scrollTop = 0; const b = p.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, more: p.scrollHeight - p.clientHeight, top: p.scrollTop }; })()`);
          if (place !== null && place.more > 40) {
            await page.mouse.move(place.x, place.y);
            await page.mouse.wheel(0, 100);
            // The page follows the wheel with its next pictures; a slow machine draws them late.
            const wheeled = Date.now();
            let moved = 0;
            while (moved < 20 && Date.now() - wheeled < 3000) {
              await sleep(50);
              moved = await call<number>(`document.querySelector('${id("book-page")}')?.scrollTop ?? 0`);
            }
            slowestWheel = Math.max(slowestWheel, Date.now() - wheeled);
            await call(`(() => { const p = document.querySelector('${id("book-page")}'); if (p) p.scrollTop = 0; })()`);
            if (moved < 20) fail(`the section "${section}" does not scroll under the wheel: ${String(moved)} px of ${String(place.more)}`);
          }
        }
        // The page scrolls inside the sheet and never sideways.
        const wide = await call<number>(`(() => { const p = document.querySelector('${id("book-page")}'); return p ? p.scrollWidth - p.clientWidth : 0; })()`);
        if (wide > 1) fail(`the page is ${String(wide)} px wider than its sheet`);
        if (window.kind !== "full") {
          const links = await call<string[]>(`[...document.querySelectorAll('${id("book-see")}')].filter((link) => link.getBoundingClientRect().height < ${String(LINK_LEAST - 0.5)}).map((link) => link.dataset.entry + " " + Math.round(link.getBoundingClientRect().height))`);
          if (links.length > 0) fail(`"see also" links lower than ${String(LINK_LEAST)}: ${links.slice(0, 6).join(", ")}`);
        }
        say(`${String(faults.entries)} entries, ${String(faults.figures)} figures, ${String(faults.pictures)} pictures of the kit`);
        if (section === "people") await shoot("book-people");
        if (section === "treasury") await shoot("book-treasury");
      }

      if (!window.touch) say(`the slowest section followed the wheel after ${String(slowestWheel)} ms`);

      // ---- The search. ----
      stop = "search";
      if (window.kind === "tall" && (await data(id("ref-book"), "page")) === "leaf") await press(id("book-back"));
      await page.locator(id("book-filter")).focus({ timeout: 10_000 });
      await page.keyboard.type(texts["walker.warden.name"] ?? "");
      await sleep(400);
      const found = Number(await data(id("book-page"), "found"));
      if (!(found >= 3)) fail(`a search for "${texts["walker.warden.name"] ?? ""}" found ${String(found)} entries`);
      else say(`"${texts["walker.warden.name"] ?? ""}" is found in ${String(found)} entries`);
      // Escape in the field is the book's: it empties the field, and then closes the book.
      await page.keyboard.press("Escape");
      await sleep(300);
      if (!(await bookOpen()) || (await data(id("book-page"), "section")) === "found") fail("Escape in the search field did not empty it and keep the book open");
      await page.keyboard.press("Escape");
      await until("the book to close at the second Escape in the search field", async () => !(await bookOpen()));
      await until("the clock to go on after the book", async () => !(await paused()), 10_000);
    }

    // ---- The key (a keyboard only) and Escape. ----
    if (!window.touch) {
      stop = "key";
      // A key is answered on the game's next frame, and a frame of the hosted runner's software
      // renderer can take longer than any fixed pause: each press is waited for, not slept on.
      await page.keyboard.press("KeyH");
      await until("H to open the book", () => bookOpen(), 5_000);
      await page.keyboard.press("KeyH");
      await until("H to close the book", async () => !(await bookOpen()), 5_000);
      await page.keyboard.press("KeyH");
      await until("H to open the book again", () => bookOpen(), 5_000);
      await page.keyboard.press("Escape");
      await until("Escape to close the book", async () => !(await bookOpen()), 5_000);
      await sleep(350);
      if (await paused()) fail("the town stayed paused after the book was closed by Escape");

      // A slow frame can hold two presses: the second one comes before the page is drawn again.
      // Both are sent within one task here, so that it happens on every machine.
      stop = "key, two presses in one frame";
      const pair = (first: string, second: string): Promise<void> => call(`(() => {
        for (const code of ${JSON.stringify([first, second])}) {
          document.body.dispatchEvent(new KeyboardEvent("keydown", { code, key: code === "KeyH" ? "h" : code, bubbles: true, cancelable: true }));
          document.body.dispatchEvent(new KeyboardEvent("keyup", { code, key: code === "KeyH" ? "h" : code, bubbles: true, cancelable: true }));
        }
      })()`);
      await pair("KeyH", "KeyH");
      await sleep(500);
      if (await bookOpen()) fail("H twice in one frame left the book open");
      await page.keyboard.press("KeyH");
      await until("H to open the book after the pair", () => bookOpen(), 5_000);
      await sleep(500);
      await pair("Escape", "KeyH");
      await sleep(500);
      if (!(await bookOpen())) fail("H in the same frame as the Escape that closed the book was lost");
      else await page.keyboard.press("Escape");
      await until("Escape to close the book after the pair", async () => !(await bookOpen()), 5_000);
      await until("the clock to go on after the pair", async () => !(await paused()), 10_000);
    }

    // ---- The "?" button, and in a tall window the one page at a time. ----
    stop = "from the button";
    await press(id("book-button"));
    if (!(await bookOpen())) fail('the "?" button did not open the book');
    if (window.kind === "tall") {
      if ((await count(id("book-page"))) !== 0) fail("the tall window shows a page beside the contents");
      await press(`${id("book-section")}[data-section="fire"]`);
      if ((await count(id("book-contents"))) !== 0) fail("the tall window shows the contents beside a page");
      const back = await look(id("book-back"));
      if (back === null || back.h < CLOSE_LEAST - 0.5) fail(`the way back to the contents is ${back === null ? "not there" : describe(back)}`);
      await call(`document.querySelector('${id("book-entry")}[data-entry="fire.watch"]')?.scrollIntoView({ block: "start" })`);
      await sleep(600);
      await shoot("book-watch");
      await press(id("book-back"));
      if ((await data(id("ref-book"), "page")) !== "contents") fail("the way back did not lead to the contents");
    }
    await closeBook();

    // ---- A town with a watch post: its panel, the wash of its round, and the link to its entry. ----
    if (window.kind === "full" && window.width === 1280) {
      stop = "watch post";
      const at = (tile: Point): Promise<Point> => call<Point>(`JSON.parse(JSON.stringify(window.__game.tileToClient(${String(tile.x)}, ${String(tile.y)})))`);
      const settle = async (): Promise<void> => {
        let last = await at({ x: 40, y: 40 });
        for (let i = 0; i < 100; i++) {
          await sleep(200);
          const now = await at({ x: 40, y: 40 });
          if (Math.abs(now.x - last.x) + Math.abs(now.y - last.y) < 0.05) return;
          last = now;
        }
        fail("the camera did not come to rest");
      };
      /** The part of the window that no panel covers; the panel of a selected building takes the right of it. */
      const free = { x0: 60, y0: 130, x1: window.width - 60, y1: window.height - 150 };
      const bringIntoView = async (...tiles: readonly Point[]): Promise<void> => {
        for (let i = 0; i < 12; i++) {
          const points = await Promise.all(tiles.map(at));
          const middle = { x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length };
          const limit = (value: number, most: number): number => Math.max(-most, Math.min(most, value));
          const dx = limit((free.x0 + free.x1) / 2 - middle.x, 400);
          const dy = limit((free.y0 + free.y1) / 2 - middle.y, 200);
          if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
          const from = { x: window.width / 2 - dx / 2, y: (free.y0 + free.y1) / 2 - dy / 2 };
          await page.mouse.move(from.x, from.y);
          await page.mouse.down({ button: "right" });
          await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
          await page.mouse.up({ button: "right" });
          await settle();
        }
      };
      const drag = async (from: Point, to: Point): Promise<void> => {
        const [a, b] = [await at(from), await at(to)];
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(b.x, b.y, { steps: 10 });
        await page.mouse.up();
        await sleep(500);
      };
      const click = async (tile: Point): Promise<void> => {
        const p = await at(tile);
        await page.mouse.move(p.x, p.y, { steps: 2 });
        await page.mouse.down();
        await page.mouse.up();
        await sleep(400);
      };
      const choose = async (category: string, card: string): Promise<void> => {
        await takeTool({ count, press: (selector) => page.locator(selector).click({ timeout: 30_000 }) }, category, card);
      };
      const putDown = async (): Promise<void> => {
        for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
        await sleep(200);
      };
      const kinds = (kind: string): Promise<number> => call<number>(`window.__game.buildingsByKind[${JSON.stringify(kind)}] ?? 0`);
      if (!(await paused())) await page.keyboard.press("Space");
      const entry = (await call<Point | null>("JSON.parse(JSON.stringify(window.__game.entry))")) ?? { x: 72, y: 0 };
      const corner = { x: entry.x, y: ROAD_ROW };
      await page.mouse.move(window.width / 2, window.height / 2);
      await page.mouse.wheel(0, 120);
      await settle();
      await bringIntoView(entry, corner, ROAD_END);
      await choose("roads", "road_dirt");
      await drag(entry, corner);
      await drag(corner, ROAD_END);
      await putDown();
      await page.mouse.move(window.width / 2, window.height / 2);
      await page.mouse.wheel(0, -120);
      await settle();
      await bringIntoView({ x: 44, y: 5 }, { x: 59, y: 12 });
      await choose("homes", "house_lot");
      await drag(LOTS.from, LOTS.to);
      await putDown();
      await choose("care", "watch_post");
      await click(POST);
      await putDown();
      if ((await kinds("watch_post")) !== 1 || (await kinds("house_lot")) < 1) {
        fail(`the town was not built: ${String(await kinds("house_lot"))} lots, ${String(await kinds("watch_post"))} posts (refusal: ${String(await call<string | null>("window.__game.lastRefusal"))})`);
      } else {
        await click(POST);
        await until("the post's panel", async () => (await count(id("inspector"))) === 1);
        const notes = await call<{ note: string; words: string }[]>(`[...document.querySelectorAll('${id("inspector-note")}')].map((note) => ({ note: note.dataset.note ?? "", words: note.innerText.trim() }))`);
        for (const note of notes) say(`the post's panel: "${note.words}"`);
        const names = notes.map((note) => note.note);
        if (!names.includes("ui.inspector.round.watch")) fail(`the post's panel does not say how its watchman's round goes (${names.join(", ")})`);
        // A town without people has no hands for the post: the panel says that this is why nobody leaves.
        if (!names.includes("ui.inspector.round.blocked.hands") && (await count('[data-testid="inspector-reason"] [data-value="sign-help"]')) === 0) fail(`the post's panel does not say that it has no hands (${names.join(", ")})`);
        if (!names.some((name) => name.startsWith("ui.inspector.round.reach"))) fail(`the post's panel does not say what its round reaches (${names.join(", ")})`);
        const panel = await textOf(id("inspector"));
        if (/\[[a-z][A-Za-z0-9_.]+\]|\{[A-Za-z0-9]+\}/.test(panel)) fail(`the post's panel shows a key or an unfilled parameter: ${panel.replace(/\s+/g, " ")}`);
        const washed = await call<number>("window.__game.reachShown");
        if (!(washed > 0)) fail("the ground the watchman's round can look after is not washed");
        else say(`${String(washed)} rows of ground are washed as the round's reach`);
        const link = await look(id("inspector-book"));
        if (link === null || !link.hit) fail('the post\'s panel has no "how it works" link, or it is covered');
        await page.mouse.move(window.width / 2 - 200, 200);
        await sleep(300);
        await shoot("watch-post-panel");
        if (link !== null) {
          await press(id("inspector-book"));
          if ((await data(id("ref-book"), "entry")) !== "fire.watch") fail(`the post's link opened the book at "${String(await data(id("ref-book"), "entry"))}"`);
          await sleep(500);
          const lit = await look(`${id("book-entry")}[data-lit="yes"]`);
          const leaf = await look(id("book-page"));
          if (lit === null || leaf === null || lit.y < leaf.y - 2 || lit.y > leaf.y + leaf.h - 40) fail(`the entry the link leads to is not in view (${lit === null ? "not found" : describe(lit)})`);
          const faults = await pageFaults();
          if (faults.keys !== "" || faults.holes !== "") fail(`the watch entry shows ${faults.keys} ${faults.holes}`);
          await shoot("book-watch");
          await closeBook();
        }
        // The lot beside the post: its panel, and the house's needs with their link, are checked by the unit tests; here the treasury.
        stop = "treasury";
        await page.keyboard.press("Escape");
        await press('[data-value="funds"]');
        const note = await textOf(id("status-note"));
        say(`the treasury's note: "${note.replace(/\s+/g, " ")}"`);
        if (!note.includes(texts["ui.purse.stock"] ?? "?")) fail("the treasury's note does not say that the Council's rings are a stock");
        if (!/\d/.test(note) || !note.includes((texts["ui.purse.allowance"] ?? "?").split("{")[0] ?? "?")) fail("the treasury's note does not say what the Council sends and when");
        if ((await count(id("status-book"))) !== 1) fail('the treasury\'s note has no "how it works" link');
        else {
          await shoot("treasury-note");
          await press(id("status-book"));
          if ((await data(id("ref-book"), "entry")) !== "treasury.rings") fail(`the treasury's link opened the book at "${String(await data(id("ref-book"), "entry"))}"`);
          await closeBook();
        }
      }
    }

    stop = "end";
    const error = await call<string | null>("window.__game.error");
    if (error !== null) fail(`page error: ${error}`);
    if (session.consoleErrors.length > 0) fail(`console errors: ${session.consoleErrors.join(" | ")}`);
  } catch (error) {
    fail(`the walk stopped: ${error instanceof Error ? error.message.split("\n")[0] ?? "" : String(error)}`);
    await shoot("book-stopped").catch(() => undefined);
  } finally {
    await session.close();
  }
  return problems;
}
