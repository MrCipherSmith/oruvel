// A message is one card for a few seconds and then a line of the journal under the bell
// (D_messages_into_the_bell). A part of `pnpm shot --game`, walked in the small town of handsFree.ts,
// which has a granary without a road and houses without water and food to tell of. Proven here, with
// a real mouse and the clock of the page:
//
//   - never two cards at once; a card left alone goes after its seconds and nothing stays in its corner
//   - it waits for as long as the pointer rests on it, or the focus is in it
//   - the bell counts it once it has gone, and shows by a shape how grave the gravest open matter is
//   - the journal has that matter under "Now"; when it is over the line stands under "Before", and the bell is quiet
//   - in a wide, a low and a tall window the card lies over nothing the player needs
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { BrowserPage } from "./browser.js";
import { cardOf, closeJournal, holdCard, lineOf, openJournal, WATCH_CARDS, type SeenCard } from "./heraldWords.js";
import { REPO_ROOT } from "./paths.js";
import { takeTool } from "./takeTool.js";

interface Point { readonly x: number; readonly y: number }
interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

export interface MessagesTown {
  readonly page: BrowserPage;
  readonly at: (tile: Point) => Promise<Point>;
  readonly fail: (problem: string) => void;
  readonly shoot: (name: string) => Promise<void>;
  readonly pause: (wanted: boolean) => Promise<void>;
  readonly waitFor: (what: string, done: () => Promise<boolean>, longest?: number) => Promise<boolean>;
  /** The granary that no road reaches, a tile of the first lot, and the row of the road. */
  readonly granary: Point;
  readonly house: Point;
  readonly road: number;
}

const { cardSeconds } = JSON.parse(readFileSync(resolve(REPO_ROOT, "packages/content/data/messages.json"), "utf8")) as { readonly cardSeconds: number };
const DESK = { width: 1280, height: 800 } as const;
const OTHERS = [["full", { width: 1728, height: 1085 }], ["low", { width: 844, height: 390 }], ["tall", { width: 390, height: 780 }]] as const;
/** What a card may not lie over, beside the panel or tray that is open at the time. */
const APART = ["status-cluster", "town-strip", "goal-pills", "time-control", "herald-bell", "menu-button", "book-button", "build-dock", "voice-strip", "guide", "overview", "overview-open", "undo-chip"];
/** A busy machine draws late: how much later than its seconds a card may be seen to go. */
const LATE_MS = 2500;

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;

export async function walkMessages({ page, at, fail, shoot, pause, waitFor, granary, house, road }: MessagesTown): Promise<void> {
  const ask = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const bell = (): Promise<{ unread: number; gravest: string; shape: boolean; label: string }> =>
    ask(`(() => { const b = document.querySelector('${id("herald-bell")}'); return { unread: Number(b?.dataset.unread ?? "-1"), gravest: b?.dataset.gravest ?? "", shape: b?.querySelector('[data-value="gravest"] svg') != null, label: b?.getAttribute("aria-label") ?? "" }; })()`);
  const seen = (): Promise<{ seen: SeenCard[]; most: number; now: string | null }> => ask("window.__cards()");
  const away = (): Promise<void> => page.mouse.move(DESK.width / 2, 260);
  /** Pressed in the page, so that the focus stays where it is. */
  const pressInPage = (name: string): Promise<null> => ask(`(document.querySelector('${id(name)}')?.click(), null)`);

  // ---- A card left alone. ----
  await away();
  await ask<null>(`(${WATCH_CARDS}, null)`);
  if (!(await waitFor("a card of the Herald", async () => (await count(id("herald-card"))) > 0))) return;
  // Read before the picture: on a slow machine that takes longer than the card stands.
  const before = await bell();
  await shoot("messages-card");
  if (!(await waitFor("a card that nobody touches to go", async () => (await seen()).seen.length > 0, 30_000))) return;
  await sleep(1000);
  const alone = (await seen()).seen[0] as SeenCard;
  console.log(`  a card about "${alone.topic}" stood ${(alone.ms / 1000).toFixed(1)} s; the bell went from ${String(before.unread)} to ${String((await bell()).unread)}`);
  if (alone.ms > cardSeconds * 1000 + LATE_MS) fail(`a card nobody touched stood ${(alone.ms / 1000).toFixed(1)} s, not ${String(cardSeconds)}`);
  if ((await bell()).unread <= before.unread) fail("the bell does not count the card that went");

  // ---- A warning, held by the pointer in a paused town. ----
  const warning = `${id("herald-card")}[data-severity="warning"]`;
  if (!(await waitFor("the card of a warning", async () => (await count(warning)) > 0 && (await holdCard(page)) && (await count(warning)) > 0))) return;
  await pause(true);
  const topic = await ask<string>(`document.querySelector('${id("herald-card")}').dataset.topic`);
  await sleep((cardSeconds + 3) * 1000);
  if ((await count(cardOf(topic))) !== 1) fail(`the card about "${topic}" went from under the pointer`);
  const held = await bell();
  if (held.gravest !== "warning" || !held.shape) fail(`a warning goes on and the bell shows "${held.gravest}"${held.shape ? "" : " without a shape"}`);
  await shoot("messages-card-held");

  // ---- The same card, held by the focus: what it lies over, with a panel and a tray open and in other windows. ----
  const focus = async (): Promise<null> => {
    // A focus that a key brought holds the card; one that a press of the mouse left does not.
    await page.keyboard.press("Tab");
    return ask(`(document.querySelector('${id("herald-dismiss")}, ${id("news-dismiss")}')?.focus(), null)`);
  };
  const apart = async (where: string, more: readonly string[] = []): Promise<void> => {
    const boxes = await ask<Record<string, Box | null>>(`Object.fromEntries(${JSON.stringify(["herald-card", "news-line", ...APART, ...more])}.map((name) => { const r = document.querySelector('[data-testid="' + name + '"]')?.getBoundingClientRect(); return [name, r === undefined || r.width === 0 ? null : { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }]; }))`);
    const size = await ask<{ w: number; h: number }>("({ w: innerWidth, h: innerHeight })");
    const own = boxes["herald-card"] ?? boxes["news-line"] ?? null;
    if (own === null) return fail(`${where}: the held card is not on the screen`);
    if (own.x0 < -0.5 || own.y0 < -0.5 || own.x1 > size.w + 0.5 || own.y1 > size.h + 0.5) fail(`${where}: the card leaves the window`);
    for (const name of more) if (boxes[name] == null) fail(`${where}: no ${name} on the page`);
    for (const name of [...APART, ...more]) {
      const other = boxes[name] ?? null;
      if (other !== null && Math.min(own.x1, other.x1) - Math.max(own.x0, other.x0) > 1 && Math.min(own.y1, other.y1) - Math.max(own.y0, other.y0) > 1) fail(`${where}: the card and ${name} lie over each other`);
    }
  };
  await focus();
  await away();
  await sleep((cardSeconds + 1) * 1000);
  if ((await count(cardOf(topic))) !== 1) fail("the card went although the focus is in it");
  await apart("1280 x 800");
  await pressInPage("dock-category-stores_trade");
  await sleep(500);
  await apart("1280 x 800, a tray open", ["build-tray"]);
  await pressInPage("dock-category-stores_trade");
  for (const [mark, size] of OTHERS) {
    await page.setViewportSize(size);
    await focus();
    await sleep(1200);
    await focus();
    const where = `${String(size.width)} x ${String(size.height)}`;
    const now = await ask<string>('document.documentElement.getAttribute("data-rc-window") ?? "full"');
    if (now !== mark) fail(`a window of ${where} is marked "${now}", not "${mark}"`);
    await apart(where);
    await shoot(`messages-card-${String(size.width)}x${String(size.height)}`);
  }
  await page.setViewportSize(DESK);
  await sleep(1200);

  // ---- It goes to the bell, and the corner is empty. ----
  await away();
  await ask<null>("(document.activeElement?.blur(), null)");
  if (!(await waitFor("the held card to go", async () => (await count(id("herald-card"))) === 0, 30_000))) return;
  await sleep(1000);
  if ((await count(`${id("herald-card")}, ${id("herald-card-leaving")}`)) !== 0) fail("something of the card stays on the map");
  const after = await bell();
  if (after.unread <= held.unread) fail(`the bell counted ${String(held.unread)} before the warning went and ${String(after.unread)} after it`);
  await shoot("messages-gone");

  // ---- The journal: what goes on is at the top, and there is no card beside it. ----
  const now = `${id("herald-now")} ${id("herald-line")}`;
  await openJournal(page);
  await shoot("messages-journal");
  const open = await ask<string[]>(`[...document.querySelectorAll('${now}')].map((line) => line.dataset.topic)`);
  console.log(`  now: ${open.join(", ")}; the bell says "${after.label}"`);
  if (!open.includes(topic)) fail(`"${topic}" goes on and is not under "Now"`);
  if ((await bell()).unread !== 0) fail("the bell counts what the open journal shows");
  await pause(false);
  if (!(await waitFor("the granary without a road under \"Now\"", async () => (await count(`${id("herald-now")} ${lineOf("noRoad")}`)) === 1))) return;
  if ((await count(id("herald-card"))) !== 0) fail("a card stands beside the open journal");
  await pause(true);
  await page.locator(`${id("herald-now")} ${lineOf("noRoad")} ${id("herald-line-show")}`).click({ timeout: 15_000 });
  await sleep(700);
  if ((await ask<string | null>(`document.querySelector('${id("inspector")}')?.dataset.slot ?? null`)) !== "building") fail('"Show" of a line under "Now" does not open the building');
  await page.keyboard.press("Escape");
  await closeJournal(page);

  // ---- A road to the granary: the matter is over. ----
  await takeTool({ count, press: (selector) => page.locator(selector).click({ timeout: 15_000 }) }, "roads", "road_dirt");
  const [from, to] = [await at({ x: granary.x - 1, y: road }), await at({ x: granary.x - 1, y: granary.y })];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await sleep(200);
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await openJournal(page);
  if (!(await waitFor("the granary to leave \"Now\"", async () => (await count(`${id("herald-now")} ${lineOf("noRoad")}`)) === 0, 10_000))) fail("the granary has a road and is still under \"Now\"");
  if ((await count(`${id("herald-before")} ${lineOf("noRoad")}[data-over="yes"]`)) < 1) fail("the matter that is over does not stand under \"Before\" as over");
  await closeJournal(page);

  // ---- The houses go: nothing is open, and the bell says nothing of a trouble. ----
  // Each press waits until the tool has the house in its light, and then until the house is gone: a busy machine is slow in both.
  // The panel of what the journal showed would lie over the last houses.
  if ((await count(id("inspector-close"))) > 0) await page.locator(id("inspector-close")).click({ timeout: 15_000 });
  await page.locator(id("dock-demolish")).click({ timeout: 15_000 });
  for (let i = 0; i < 3; i++) {
    const p = await at({ x: house.x + 0.5 + i * 2, y: house.y + 0.5 });
    await page.mouse.move(p.x, p.y, { steps: 3 });
    if (!(await waitFor("a house in the light of the tool that pulls down", async () => (await ask<number>("window.__game.demolishHighlights")) === 1, 10_000))) return;
    const houses = await ask<number>("window.__game.buildings");
    await page.mouse.down();
    await page.mouse.up();
    if (!(await waitFor("a house to be pulled down", async () => {
      // Where people live the game asks first.
      if ((await count(id("confirm-accept"))) > 0) await pressInPage("confirm-accept");
      return (await ask<number>("window.__game.buildings")) < houses;
    }, 10_000))) return;
  }
  await page.keyboard.press("Escape");
  await openJournal(page);
  await waitFor("nothing under \"Now\"", async () => (await count(now)) === 0, 10_000);
  const left = await ask<string[]>(`[...document.querySelectorAll('${now}')].map((line) => line.dataset.topic + "/" + line.dataset.severity)`);
  await shoot("messages-journal-over");
  await closeJournal(page);
  const quiet = await bell();
  console.log(`  at the end: open ${left.length === 0 ? "nothing" : left.join(", ")}, the bell shows "${quiet.gravest}"`);
  if (left.length === 0 ? quiet.gravest !== "none" || quiet.shape : !left.some((line) => line.endsWith("/warning")) && quiet.gravest === "warning") fail(`the bell shows "${quiet.gravest}" with ${left.join(", ") || "nothing"} open`);

  const all = await seen();
  console.log(`  ${String(all.seen.length)} cards: ${all.seen.map((card) => `${card.topic} ${(card.ms / 1000).toFixed(1)} s`).join(", ")}`);
  if (all.most > 1) fail(`${String(all.most)} cards stood at once`);
}
