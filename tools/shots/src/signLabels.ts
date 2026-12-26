// The signs over buildings as a player meets them (D_signs_speak), the last part of
// `pnpm shot --signs`: the game itself with two towns played in Node (`@rc/settler scenes
// --only signs`), a mouse in a full window and a finger in a low and a tall one.
//
//   signs-far.png, signs-default.png, signs-near.png     a town with more places of work than hands
//   signs-hover.png, signs-hover-small.png               the label at a large and at a small sign
//   signs-panel.png                                      a click on the sign opens the building's panel
//   signs-danger-far.png, -default.png, -near.png        a street in danger of fire: one message
//   signs-danger-hover.png                               what the danger sign says
//   signs-<window>-tap.png, -danger.png, -panel.png, -book.png   the same with a finger
//
// It checks: few large signs and a small one on every other; the pointed end of each stands
// on the window where its building is; the label names what is wrong and what helps, lies in
// the window and leaves its sign free; a card of the Herald explains the sign.

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage } from "./browser.js";
import { openScene, writeScenes, type Scene } from "./playScenes.js";
import { SHOTS_OUT_DIR } from "./paths.js";

interface Sign { readonly building: number; readonly kind: string; readonly full: boolean; readonly x: number; readonly y: number; readonly top: number; readonly size: number }
interface Box { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

const WINDOWS = [
  { name: "full", width: 1280, height: 800, touch: false },
  { name: "low", width: 826, height: 378, touch: true },
  { name: "tall", width: 402, height: 874, touch: true },
] as const;
/** Steps of a save's camera, counted from the nearest: one step out, the default one, one step in. */
const STEPS = [["far", 4], ["default", 3], ["near", 2]] as const;
const CENTRE = { centreX: 57, centreY: 9, heading: 3 };
/** The most large signs of each kind (`fullSigns` of view-signs.json). */
const MOST_FULL: Readonly<Record<string, number>> = { noHands: 3, noRoad: 6, fireRisk: 4, noGoods: 4 };

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;

export async function shootSignLabels(args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  const folder = args.has("keep-scenes") ? resolve(SHOTS_OUT_DIR, "scenes") : writeScenes("signs");
  for (const window of WINDOWS) problems.push(...(await walk(window, folder, args)));
  return problems;
}

async function walk(window: (typeof WINDOWS)[number], folder: string, args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  const fail = (problem: string): void => void problems.push(`signs, ${window.name} window: ${problem}`);
  const session = await openPage(
    {
      // Not "new city": looking for a save makes the store that the scenes are put into.
      url: null, rebuild: false, width: window.width, height: window.height, query: "debug=1&sw=0&dpr=1", touch: window.touch,
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 180_000,
    },
    "__game",
    "The game",
  );
  const { page } = session;
  const call = async <T>(code: string): Promise<T> => (await page.evaluate(`JSON.parse(JSON.stringify((${code}) ?? null))`)) as T;
  const game = new URL(await call<string>("window.location.href"));
  const signs = (): Promise<Sign[]> => call<Sign[]>("window.__game.signs()");
  const count = (selector: string): Promise<number> => page.locator(selector).count();
  const textOf = (selector: string): Promise<string> => call<string>(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ""`);
  const box = (selector: string): Promise<Box | null> =>
    call<Box | null>(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; })()`);
  const shoot = async (name: string): Promise<void> => {
    const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
    writeFileSync(file, await page.screenshot());
    console.log(file);
    const missing = await call<string>("(document.getElementById('ui-root')?.innerText.match(/\\[[a-z][A-Za-z0-9_.]+\\]/g) ?? []).join(' ')");
    if (missing !== "") fail(`${name}.png shows text keys: ${missing}`);
  };
  const open = async (name: string, zoomStep: number): Promise<Scene> => {
    const scene = await openScene(page, game, folder, name, { ...CENTRE, zoomStep });
    // The town goes on until the watch has told what it sees, and then stands still. Beside the
    // overview of the valley one card stands open and the others are chips.
    // A tall window has neither: there the bell counts.
    const told = window.name === "tall" ? `${id("herald-bell")}:not([data-unread="0"])` : `${id("herald-card")}, ${id("herald-chip")}`;
    for (let i = 0; i < 60 && (await count(told)) < (window.name === "tall" ? 1 : 2); i++) await sleep(500);
    if (!(await call<boolean>("window.__game.paused"))) await page.keyboard.press("Space");
    await sleep(900);
    return scene;
  };
  /** Whether the point is on the map and not under a panel. */
  const free = (sign: Sign): Promise<boolean> =>
    call<boolean>(`document.elementFromPoint(${String(sign.x)}, ${String((sign.top + sign.y) / 2)})?.tagName === "CANVAS"`);
  const pick = async (wanted: (sign: Sign) => boolean): Promise<Sign | null> => {
    for (const sign of (await signs()).filter(wanted)) if (await free(sign)) return sign;
    return null;
  };
  const middle = (sign: Sign): readonly [number, number] => [sign.x, sign.top + sign.size / 2];
  const point = async (sign: Sign): Promise<void> => {
    const [x, y] = middle(sign);
    if (window.touch) await page.touchscreen.tap(x, y);
    else {
      await page.mouse.move(x - 3, y);
      await page.mouse.move(x, y);
    }
    await sleep(600);
  };
  const readLabel = async (sign: Sign, words: readonly RegExp[]): Promise<void> => {
    const at = await box(id("sign-label"));
    if (at === null) {
      fail(`no label at the sign ${sign.kind} of building ${String(sign.building)}`);
      return;
    }
    const text = await textOf(id("sign-label"));
    console.log(`  ${window.name}, ${sign.kind} ${sign.full ? "large" : "small"}: "${text}"`);
    for (const word of words) if (!word.test(text)) fail(`the label of ${sign.kind} does not say ${String(word)}: "${text}"`);
    if ((await call<string>(`document.querySelector('${id("sign-label")}').dataset.building`)) !== String(sign.building)) fail("the label speaks of another building");
    if (at.x0 < 0 || at.y0 < 0 || at.x1 > window.width || at.y1 > window.height) fail(`the label leaves the window: ${JSON.stringify(at)}`);
    // The sign it speaks of, as large as it now is, stays free.
    const now = (await signs()).find((other) => other.building === sign.building && other.kind === sign.kind);
    if (now !== undefined && at.x0 < now.x + now.size / 2 && now.x - now.size / 2 < at.x1 && at.y0 < now.y && now.top < at.y1) fail(`the label covers its sign: ${JSON.stringify({ at, now })}`);
  };
  const tally = async (stop: string): Promise<void> => {
    const now = await signs();
    const facts: string[] = [];
    for (const kind of Object.keys(MOST_FULL)) {
      const of = now.filter((sign) => sign.kind === kind);
      const full = of.filter((sign) => sign.full).length;
      facts.push(`${kind} ${String(full)} large of ${String(of.length)}`);
      if (full > (MOST_FULL[kind] ?? 0)) fail(`${stop}: ${String(full)} large signs ${kind}`);
      if (of.length > 0 && full === 0) fail(`${stop}: no large sign ${kind}`);
    }
    console.log(`  ${window.name}, ${stop}: ${facts.join(", ")}`);
  };

  try {
    if (!window.touch) {
      // ---- A mouse. ----
      for (const [name, zoomStep] of STEPS) {
        await open("signs-idle", zoomStep);
        await tally(name);
        await shoot(`signs-${name}`);
      }
      await open("signs-idle", 3);
      // Messages of one subject share a card, and a card folds by itself after its time: then its chip is pressed.
      if ((await count(id("herald-card"))) === 0 && (await count(id("herald-chip"))) > 0) {
        await page.locator(`${id("herald-chip")} >> nth=0`).click({ timeout: 15_000 });
        await sleep(400);
      }
      const words = (): Promise<string[]> => call<string[]>(`[...document.querySelectorAll('[data-value="sign-note"], ${id("herald-card")}')].map((e) => e.textContent)`);
      const cards = await words();
      // The card of a subject turns to its next message with a press.
      const next = `${id("herald-next")} >> nth=0`;
      for (let i = 0; i < 4 && !cards.some((text) => /[Зз]нак/.test(text)) && (await count(id("herald-next"))) > 0; i++) {
        await page.locator(next).click({ timeout: 15_000 });
        await sleep(300);
        cards.push(...(await words()));
      }
      if (!cards.some((text) => /[Зз]нак/.test(text))) fail(`no card of the Herald explains the sign: ${cards.join(" | ")}`);
      const large = await pick((sign) => sign.kind === "noHands" && sign.full);
      const small = await pick((sign) => sign.kind === "noHands" && !sign.full);
      const road = await pick((sign) => sign.kind === "noRoad");
      if (large === null || small === null || road === null) fail("a sign without hands, large and small, and one without a road were not all in view");
      else {
        await point(large);
        await readLabel(large, [/работ/i, /\d+ из \d+/]);
        await shoot("signs-hover");
        await point(small);
        await readLabel(small, [/работ/i, /\d+ из \d+/, /ещё над \d+/]);
        if (!((await signs()).find((sign) => sign.building === small.building && sign.kind === "noHands")?.full ?? false)) fail("a small sign does not grow under the pointer");
        await shoot("signs-hover-small");
        await point(road);
        await readLabel(road, [/дорог/i, /\d+ клет/]);
        await page.mouse.move(60, window.height - 260);
        await sleep(400);
        const [x, y] = middle(large);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.up();
        for (let i = 0; i < 25 && (await count(id("inspector"))) === 0; i++) await sleep(200);
        await sleep(400);
        if ((await count(id("inspector"))) !== 1) fail("a click on a sign opens no panel");
        if ((await count(id("sign-label"))) !== 0) fail("the label stays beside the open panel of the same building");
        if (!/\d+ из \d+|\d+/.test(await textOf(`${id("inspector")} [data-value="sign-help"]`))) fail("the panel does not say what helps");
        await shoot("signs-panel");
      }
      for (const [name, zoomStep] of STEPS) {
        await open("signs-danger", zoomStep);
        await tally(`danger, ${name}`);
        await shoot(`signs-danger-${name}`);
      }
      await open("signs-danger", 3);
      const danger = await pick((sign) => sign.kind === "fireRisk");
      if (danger === null) fail("no danger sign in view");
      else {
        await point(danger);
        await readLabel(danger, [/ещё не горит/, /Риск \d+ из \d+/, /дозорн/i, /ещё над \d+/]);
        await shoot("signs-danger-hover");
      }
    } else {
      // ---- A finger. ----
      await open("signs-idle", 3);
      const sign = (await pick((one) => one.kind === "noHands" && !one.full)) ?? (await pick((one) => one.kind !== "fireRisk"));
      if (sign === null) fail("no sign can be tapped");
      else {
        await point(sign);
        await readLabel(sign, [/\d+/]);
        if ((await count(id("inspector"))) !== 0) fail("the first tap opened the panel");
        await shoot(`signs-${window.name}-tap`);
        await page.locator(id("sign-label-open")).tap({ timeout: 15_000 });
        await sleep(800);
        if ((await count(id("inspector"))) !== 1 || (await count(id("sign-label"))) !== 0) fail("the label's button does not open the panel in its place");
        await shoot(`signs-${window.name}-panel`);
      }
      await open("signs-danger", 3);
      let danger = await pick((one) => one.kind === "fireRisk");
      // In a low window the open card may lie over the whole street: it is folded first, as a player would.
      if (danger === null && (await count(`${id("herald-fold-all")}[data-does="fold"]`)) > 0) {
        await page.locator(id("herald-fold-all")).tap({ timeout: 15_000 });
        await sleep(400);
        danger = await pick((one) => one.kind === "fireRisk");
      }
      if (danger === null) fail("no danger sign can be tapped");
      else {
        await point(danger);
        await readLabel(danger, [/ещё не горит/, /Риск \d+ из \d+/]);
        await shoot(`signs-${window.name}-danger`);
        await page.locator(id("sign-label-book")).tap({ timeout: 15_000 });
        await sleep(1000);
        if ((await count(id("book-signs"))) !== 1) fail("the label does not lead to the page about the signs");
        await shoot(`signs-${window.name}-book`);
      }
    }
    if ((await call<number>("window.__game.hashFailures")) !== 0) fail("the view changed the state");
    if (session.consoleErrors.length > 0) fail(`page errors: ${session.consoleErrors.join(" | ")}`);
  } finally {
    await session.close();
  }
  return problems;
}
