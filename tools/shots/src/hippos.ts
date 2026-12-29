// `pnpm shot --hippos`: the hippo pen in the browser (D_hippo_pen), on the built page with real clicks and
// taps in a new town of mission 1:
//
//   1. the button of the dock gives the pen into the hand, free of charge; a click stands it on dry ground and the
//      tool is put down; the purse and the town's hash are as before
//   2. a click on them makes them dance, in a paused town too, and opens no panel; many clicks tire them
//   3. the page is opened again: the pen stands where it stood
//   4. placed again it moves, here right against an edge of the ground; the demolish tool takes it away
//   5. an upright phone: by finger, with the draft's bar
//
// Pictures in `shots-out/`: hippos-*.png. It returns the list of problems.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { launchBrowser, serveStatic, type BrowserPage } from "./browser.js";
import { SHOTS_OUT_DIR, WEB_BUILD_DIR } from "./paths.js";

interface Tile { readonly x: number; readonly y: number }
interface Facts { readonly at: Tile | null; readonly doing: string; readonly hash: number; readonly funds: number; readonly tool: string; readonly error: string | null }

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const FACTS = "(() => { const g = window.__game; return { at: g.hippos.at, doing: g.hippos.doing, hash: g.hash(), funds: g.funds, tool: g.tool, error: g.error }; })()";

export async function runHippoWalk(): Promise<string[]> {
  const problems: string[] = [];
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const server = await serveStatic(WEB_BUILD_DIR);
  const browser = await launchBrowser({ gpu: false, headed: false, channel: null });
  const walk = async (name: string, width: number, height: number, touch: boolean): Promise<void> => {
    const fail = (what: string): void => void problems.push(`${name}: ${what}`);
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, ...(touch ? { hasTouch: true } : {}) });
    const page: BrowserPage = await context.newPage();
    page.on("pageerror", (error) => fail(`page error: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") fail(`console error: ${message.text()}`);
    });
    const facts = async (): Promise<Facts> => (await page.evaluate(FACTS)) as Facts;
    const open = async (query: string): Promise<void> => {
      await page.goto(new URL(`?debug=1&sw=0&lang=ru${query}`, server.url).href, { waitUntil: "load", timeout: 60_000 });
      await page.waitForFunction("window.__game && (window.__game.ready || window.__game.error)", undefined, { timeout: 120_000 });
    };
    const press = async (x: number, y: number): Promise<void> => {
      if (touch) return page.touchscreen.tap(x, y);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.up();
    };
    const button = (testId: string): Promise<void> => (touch ? page.locator(id(testId)).tap({ timeout: 30_000 }) : page.locator(id(testId)).click({ timeout: 30_000 }));
    const shoot = async (what: string): Promise<void> => writeFileSync(resolve(SHOTS_OUT_DIR, `hippos-${name}-${what}.png`), await page.screenshot({ timeout: 180_000 }));
    const middle = async (at: Tile): Promise<Tile> => (await page.evaluate(`window.__game.tileToClient(${String(at.x + 1)}, ${String(at.y + 1)})`)) as Tile;
    try {
      await open("&new=1&seed=3");
      await page.keyboard.press("Escape");
      if ((await page.locator(id("letter-close")).count()) > 0) await button("letter-close");
      await page.evaluate("window.__game.paused || document.activeElement?.blur()");
      if (!((await page.evaluate("window.__game.paused")) as boolean)) await page.keyboard.press("Space");
      const before = await facts();
      await button("dock-category-works");
      if ((await facts()).tool !== "fun") fail("the button does not give the pen into the hand");
      // To the dry ground beyond the floodplain, and nearer.
      const keys = touch ? ["ArrowDown", "ArrowRight"] : ["ArrowDown"];
      for (const key of keys) await page.keyboard.down(key);
      await sleep(touch ? 1500 : 900);
      for (const key of keys) await page.keyboard.up(key);
      for (let i = 0; i < 2; i++) {
        await page.keyboard.press("Equal");
        await sleep(500);
      }
      // Free ground near the middle of the picture: the tool itself says where it may stand.
      let placed: Facts | null = null;
      // From the middle outwards, clear of the bars above and below.
      const points = Array.from({ length: 99 }, (_, i) => ({ x: width * (0.2 + 0.075 * (i % 9)), y: height * (0.28 + 0.045 * Math.floor(i / 9)) }))
        .sort((a, b) => Math.hypot(a.x - width / 2, a.y - height / 2) - Math.hypot(b.x - width / 2, b.y - height / 2));
      for (const { x, y } of points) {
        if (touch) await press(x, y);
        else await page.mouse.move(x, y);
        await sleep(120);
        if ((await page.locator(`${id(touch ? "draft-bar" : "pointer-hint")}[data-verdict="allowed"]`).count()) === 0) continue;
        await shoot("in-hand");
        if (touch) await button("draft-confirm");
        else await press(x, y);
        await sleep(300);
        placed = await facts();
        break;
      }
      if (placed?.at == null) return fail("the pen could not be placed");
      if (placed.tool !== "inspect") fail("the tool stays in hand");
      if (placed.hash !== before.hash || placed.funds !== before.funds) fail("the town noticed the pen");
      await sleep(400);
      await shoot("dozing");
      const spot = await middle(placed.at);
      await press(spot.x, spot.y);
      await sleep(1500);
      if ((await facts()).doing !== "dancing") fail("a click does not make them dance");
      if ((await page.locator(id("inspector")).count()) > 0) fail("a click on them opens a panel");
      await shoot("dancing");
      for (let i = 0; i < 7; i++) await press(spot.x, spot.y);
      await sleep(1500);
      if ((await facts()).doing !== "resting") fail("many clicks do not tire them");
      await shoot("resting");
      if ((await facts()).hash !== before.hash) fail("the town noticed the dance");
      // The save is written a moment later.
      await sleep(3000);
      await open("&continue=1");
      const again = await facts();
      if (again.at?.x !== placed.at.x || again.at.y !== placed.at.y) fail(`after a reload the pen stands at ${JSON.stringify(again.at)} and not at ${JSON.stringify(placed.at)}`);
      if (!touch) {
        // Placed again it moves: right against an edge of the ground, where the curve gives way to the fence.
        const from = await middle(placed.at);
        await button("dock-category-works");
        let edge: Tile | null = null;
        for (const [dx, dy] of [[-16, -8], [16, -8], [-16, 8], [16, 8]] as const) {
          let last = from;
          for (let i = 1; i < 28; i++) {
            const next = { x: from.x + dx * i, y: from.y + dy * i };
            if (next.x < 60 || next.x > width - 60 || next.y < 120 || next.y > height - 160) break;
            await page.mouse.move(next.x, next.y);
            await sleep(80);
            if ((await page.locator(`${id("pointer-hint")}[data-verdict="allowed"]`).count()) === 0) {
              if (i > 3) edge = last;
              break;
            }
            last = next;
          }
          if (edge !== null) break;
        }
        if (edge === null) return fail("no edge of the ground near the pen");
        await press(edge.x, edge.y);
        await sleep(600);
        const moved = await facts();
        if (moved.at === null || (moved.at.x === placed.at.x && moved.at.y === placed.at.y)) return fail("placed again, the pen does not move");
        await shoot("edge");
        await button("dock-demolish");
        const there = await middle(moved.at);
        await page.mouse.move(there.x, there.y);
        await sleep(300);
        await shoot("clearing");
        await press(there.x, there.y);
        await sleep(300);
        if ((await facts()).at !== null) fail("the demolish tool does not take it away");
        await shoot("cleared");
      }
      const { error } = await facts();
      if (error !== null) fail(error);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    } finally {
      await context.close();
    }
  };
  try {
    await Promise.all([walk("desk", 1280, 800, false), walk("phone", 402, 874, true)]);
  } finally {
    await browser.close();
    await server.close();
  }
  return problems;
}
