// `pnpm shot --music`: the music in the built game (D_music_moods), in a real browser and
// behind the response headers of the deployed site. Real presses only; what is claimed is
// read from the player's own state (`window.__music`, with `debug=1`) and from the browser's
// list of requests. Pictures of the setting go to `shots-out/music-*.png`.
//
//   1. the title: no file and no sound context before a press; a press on the picture starts
//      the opening piece; a new town is founded and the same playing goes on in it
//   2. the Council's letter is read: the music goes under it, and comes back after it
//   3. the setting in the menu, in a wide, a low and a tall window: the slider, the switch,
//      and that both are kept for the next visit
//   4. a town just before the end of its opening: "start", then "routine" by growing; the
//      piece that belongs to both plays on, and the routine piece is the next one
//   5. a town whose house catches fire: "routine", then "trouble" with a crossfade in which
//      both pieces sound; it outlasts the flames, because this small town is hungry
//   6. a hidden page is silent, and the piece goes on from its place
//   7. with the service worker: nothing of the music is fetched ahead, a played piece is kept
//      and sounds without a network, and a piece that is not there is skipped quietly
//
// What this cannot tell: how it sounds. "Sounds" means that a decoded piece was started in a
// running sound context, with the gain that is printed.

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { ensureWebBuild, launchBrowser, type BrowserPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";
import { startPreview } from "./preview.js";

const READY_MS = 120_000;
const START = "desert_theme";
const ROUTINE = "meditation";
const TROUBLE = "desert_loop";
/** The town with the fire: how long its houses may burn at the fastest speed, on a slow machine. */
const FIRE_OUT_MS = 180_000;

interface MusicFacts {
  readonly mood: string;
  readonly wanted: string;
  readonly state: string;
  readonly piece: string | null;
  readonly sounding: readonly { readonly piece: string; readonly level: number }[];
  readonly silenceMs: number | null;
  readonly ducked: boolean;
  readonly begun: readonly string[];
  readonly skipped: number;
  readonly volumePercent: number;
  readonly muted: boolean;
  readonly output: { readonly context: string; readonly requested: number; readonly started: number; readonly failed: number; readonly level: number; readonly volume: number };
}

interface Context {
  newPage(): Promise<BrowserPage>;
  setOffline(offline: boolean): Promise<void>;
  close(): Promise<void>;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.02;

export async function runMusicCheck(args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  const fail = (problem: string): void => {
    problems.push(problem);
    console.log(`  PROBLEM ${problem}`);
  };
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  ensureWebBuild(!args.has("no-build"));
  const scenes = resolve(SHOTS_OUT_DIR, "scenes-music");
  for (const script of ["music-scenes", "round1-scenes"]) execFileSync("pnpm", ["--filter", "@rc/settler", script, "--out", scenes], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
  const preview = await startPreview("dist/web");
  const browser = await launchBrowser({ gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null });

  const open = async (viewport = { width: 1280, height: 800 }) => {
    const context = (await browser.newContext({ viewport, deviceScaleFactor: 1 })) as unknown as Context;
    const page = await context.newPage();
    const requests: string[] = [];
    const errors: string[] = [];
    page.on("request", (request) => {
      if (/\/music\//.test(request.url())) requests.push(request.url());
    });
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => void errors.push(error.message));
    const call = async <T>(expression: string): Promise<T> => (await page.evaluate(expression)) as T;
    const music = (): Promise<MusicFacts> => call<MusicFacts>("JSON.parse(JSON.stringify(window.__music))");
    // Asked from outside, again and again: the site's policy forbids the page to evaluate a string.
    const until = async (what: string, done: () => Promise<boolean>, longest: number): Promise<boolean> => {
      const end = Date.now() + longest;
      while (!(await done())) {
        if (Date.now() > end) {
          fail(`waited ${String(longest)} ms for ${what}; the music: ${JSON.stringify(await music().catch(() => null))}`);
          return false;
        }
        await sleep(100);
      }
      return true;
    };
    const go = (query: string): Promise<unknown> => page.goto(`${preview.url}?${query}`, { waitUntil: "load", timeout: 60_000 });
    const ready = async (): Promise<void> => {
      await until("the town", () => call<boolean>("!!window.__game && window.__game.ready"), READY_MS);
      await call("window.__game.drawCoarsely(true)");
    };
    const press = (name: string): Promise<void> => page.locator(id(name)).click({ timeout: 30_000 });
    const there = (name: string): Promise<boolean> => until(`"${name}" on the page`, async () => (await page.locator(id(name)).count()) > 0, 60_000);
    /** A press on the title's picture, where there is no button. */
    const pressPicture = async (): Promise<void> => {
      await page.mouse.move(900, 300);
      await page.mouse.down();
      await page.mouse.up();
    };
    const plays = (piece: string, longest = 20_000): Promise<boolean> => until(`"${piece}" to sound`, async () => (await music()).piece === piece, longest);
    const say = (facts: MusicFacts): string =>
      `${facts.mood}, ${facts.state}, ${facts.sounding.map((sound) => `${sound.piece} ${sound.level.toFixed(2)}`).join(" + ") || "nothing"}, level ${facts.output.level.toFixed(2)}, volume ${facts.output.volume.toFixed(3)}`;
    /** Puts a scene's save in place of the autosaves and opens the game on it. */
    const scene = async (name: string): Promise<void> => {
      await go("debug=1&title=1&picture=still&sw=0"); // makes the store
      await there("title-screen");
      await sleep(500);
      const save = readFileSync(resolve(scenes, `${name}.json`), "utf8");
      await call(`new Promise((done, failed) => {
        const { envelope, payload } = ${save};
        const bytes = Uint8Array.from(atob(payload), (letter) => letter.charCodeAt(0));
        const opening = indexedDB.open("rc", 1);
        opening.onerror = () => failed(opening.error);
        opening.onsuccess = () => {
          const change = opening.result.transaction(["saves", "meta"], "readwrite");
          change.objectStore("saves").clear();
          change.objectStore("meta").clear();
          change.objectStore("saves").put({ ...envelope, payload: bytes.buffer }, envelope.missionId + "/auto/1");
          change.oncomplete = () => { opening.result.close(); done(true); };
          change.onabort = () => failed(change.error);
        };
      })`);
      await go("debug=1&sw=0");
      await ready();
      if (!(await call<boolean>("window.__game.continued"))) fail(`the scene "${name}" was not loaded`);
    };
    const finish = async (): Promise<void> => {
      if (errors.length > 0) fail(`page errors: ${errors.join(" | ")}`);
      await context.close();
    };
    return { context, page, requests, errors, call, music, until, go, ready, press, pressPicture, there, plays, say, scene, finish };
  };

  try {
    console.log(`browser ${browser.version()}, the built game at ${preview.url}`);

    console.log("1. the title and a new town");
    {
      const game = await open();
      const { page, music, until, press } = game;
      await game.go("debug=1&title=1&picture=still&sw=0&lang=ru");
      await game.there("title-new");
      await sleep(1500);
      const before = await music();
      console.log(`  before a press: ${before.state}, context ${before.output.context}, requests ${String(game.requests.length)}`);
      if (before.output.context !== "none" || game.requests.length > 0 || before.state !== "waiting") fail("something of the music happened before the first press");
      await game.pressPicture(); // the picture: nothing to press there
      await game.plays(START);
      await sleep(3000);
      const title = await music();
      console.log(`  after a press on the picture: ${game.say(title)}`);
      if (!near(title.sounding[0]?.level ?? 0, 1) || !near(title.output.volume, 0.25)) fail("the opening piece does not stand at its level");
      if (game.requests.length !== 1 || !/\/music\/desert_theme\.[0-9a-f]{10}\.m4a$/.test(game.requests[0] ?? "")) fail(`expected one request for the opening piece, got ${game.requests.join(", ")}`);
      await press("title-new");
      await game.ready();
      const town = await music();
      console.log(`  in the town: ${game.say(town)}; begun ${town.begun.join(", ")}`);
      if (town.begun.length !== 1 || town.piece !== START) fail("the opening piece did not go on from the title into the town");

      console.log("2. the herald speaks");
      await until("the letter to be read", () => game.call<boolean>('window.__game.voice.sound === "spoken"'), 30_000);
      await sleep(700);
      const under = await music();
      console.log(`  while the letter is read: ${game.say(under)}`);
      if (!under.ducked || !near(under.output.level, 0.35)) fail("the music does not go under the letter");
      await press("letter-begin");
      await until("the voice to end", () => game.call<boolean>("window.__game.voice.line === null"), 5000);
      const just = await music();
      if (!near(just.output.level, 0.35)) fail("the music came back before the moment after the words");
      await until("the music to come back", async () => near((await music()).output.level, 1), 8000);
      console.log(`  after it: ${game.say(await music())}`);
      await page.keyboard.press("Space");
      await until("the music of a paused town", async () => near((await music()).output.level, 0.6), 4000);
      console.log(`  paused: ${game.say(await music())}`);

      console.log("3. the setting");
      for (const [name, width, height] of [["full", 1280, 800], ["low", 844, 390], ["tall", 402, 874]] as const) {
        await page.setViewportSize({ width, height });
        await sleep(600);
        await press("menu-button");
        await press("menu-settings");
        await press("settings-open-sound");
        await game.call(`document.querySelector('${id("music-row")}')?.scrollIntoView({ block: "center" })`);
        await sleep(200);
        const seen = await game.call<{ cls: string; row: number[]; slider: number[]; button: number[]; hit: boolean[] }>(`(() => {
          const at = (name) => document.querySelector('[data-testid="' + name + '"]');
          const box = (name) => { const r = at(name).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
          const hit = (name) => { const r = at(name).getBoundingClientRect(); return at(name).contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)); };
          return { cls: document.documentElement.dataset.rcWindow, row: box("music-row"), slider: box("music-volume"), button: box("music-mute"), hit: [hit("music-volume"), hit("music-mute")] };
        })()`);
        console.log(`  ${name} ${String(width)}x${String(height)} (${seen.cls}): row ${seen.row.join(",")}, slider ${seen.slider.join(",")}, switch ${seen.button.join(",")}`);
        if (seen.cls !== name) fail(`the window ${String(width)}x${String(height)} is "${seen.cls}", not "${name}"`);
        const [left, top, right, bottom] = seen.row as [number, number, number, number];
        if (left < 0 || top < 0 || right > width || bottom > height || seen.hit.includes(false)) fail(`the music's row cannot be used in the ${name} window`);
        if ((seen.slider[2] as number) > (seen.button[0] as number)) fail(`the slider lies under the switch in the ${name} window`);
        writeFileSync(resolve(SHOTS_OUT_DIR, `music-menu-${name}.png`), await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
        console.log(resolve(SHOTS_OUT_DIR, `music-menu-${name}.png`));
        const volume = page.locator(id("music-volume"));
        await volume.focus();
        await page.keyboard.press("Home");
        for (let i = 0; i < 14; i++) await page.keyboard.press("ArrowRight");
        await sleep(300);
        const set = await music();
        if (set.volumePercent !== 70 || !near(set.output.volume, 0.49)) fail(`the slider in the ${name} window set ${String(set.volumePercent)} %, gain ${set.output.volume.toFixed(2)}, not 70 % and 0.49`);
        await press("music-mute");
        await sleep(900);
        const off = await music();
        if (off.state !== "off" || off.sounding.length > 0) fail(`the switch in the ${name} window did not silence the music: ${game.say(off)}`);
        await press("music-mute");
        if (await until("the music to sound again", async () => (await music()).piece === START, 10_000)) console.log(`  70 %, off and on again: ${game.say(await music())}`);
        for (let step = 0; step < 3; step++) await page.keyboard.press("Escape");
        await sleep(300);
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      await press("menu-button");
      await press("menu-settings");
      await press("settings-open-sound");
      await press("music-mute");
      await sleep(700); // the setting is written beside the saves
      game.requests.length = 0;
      await game.go("debug=1&title=1&picture=still&sw=0&lang=ru");
      await game.there("title-new");
      await game.pressPicture();
      await sleep(2000);
      const again = await music();
      console.log(`  the next visit: muted ${String(again.muted)}, ${String(again.volumePercent)} %, ${again.state}, requests ${String(game.requests.length)}`);
      if (!again.muted || again.volumePercent !== 70 || again.state !== "off" || game.requests.length > 0) fail("the setting was not kept, or a game without music asked for a piece");
      await game.finish();
    }

    console.log("4. the opening ends");
    {
      const game = await open();
      const { page, music, until } = game;
      await game.scene("music-start");
      await page.keyboard.press("Shift"); // any key is a press; this one does nothing
      await game.plays(START);
      const start = await music();
      console.log(`  ${String(await game.call<number>("window.__game.population"))} residents: ${game.say(start)}`);
      if (start.mood !== "start") fail(`a young town has the mood "${start.mood}"`);
      await page.keyboard.press("KeyC");
      await until("the everyday", async () => (await music()).mood === "routine", 120_000);
      await sleep(1000);
      const grown = await music();
      console.log(`  ${String(await game.call<number>("window.__game.population"))} residents: ${game.say(grown)}`);
      if (grown.piece !== START) fail("the opening piece was cut off although the everyday has it too");
      if (await until("the opening piece to end and the silence after it", async () => (await music()).state === "silence", 110_000)) {
        const gap = (await music()).silenceMs ?? 0;
        console.log(`  a silence of ${(gap / 1000).toFixed(0)} s`);
        if (gap < 15_000 || gap > 60_000) fail(`the silence is ${String(gap)} ms`);
        await game.plays(ROUTINE, 65_000);
        console.log(`  then: ${game.say(await music())}`);
      }
      console.log("6. a hidden page");
      await sleep(4000);
      const requested = (await music()).output.requested;
      const show = (state: string): Promise<unknown> => game.call(`Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "${state}" }); document.dispatchEvent(new Event("visibilitychange"));`);
      await show("hidden");
      await sleep(800);
      const hidden = await music();
      console.log(`  hidden: ${game.say(hidden)}`);
      if (hidden.state !== "hidden" || hidden.sounding.length > 0) fail("a hidden page still sounds");
      await show("visible");
      await game.plays(ROUTINE, 10_000);
      const back = await music();
      console.log(`  seen again: ${game.say(back)}; the same playing: ${String(back.begun.length === hidden.begun.length)}`);
      if (back.begun.length !== hidden.begun.length || back.output.requested !== requested + 1) fail("the piece did not go on from its place");
      await game.finish();
    }

    console.log("5. fire");
    {
      const game = await open();
      const { page, music, until } = game;
      await game.scene("r1-fire");
      await page.keyboard.press("Space");
      await until("the pause", () => game.call<boolean>("window.__game.paused"), 5000);
      await game.plays(ROUTINE);
      await sleep(3500);
      const calm = await music();
      console.log(`  before the fire: ${game.say(calm)}`);
      if (calm.mood !== "routine") fail(`the town before the fire has the mood "${calm.mood}"`);
      await page.keyboard.press("Space");
      await until("the fire", () => game.call<boolean>("window.__game.fire.burning > 0"), 30_000);
      await until("trouble", async () => (await music()).mood === "trouble", 60_000);
      await game.plays(TROUBLE);
      const steps: MusicFacts[] = [];
      for (let i = 0; i < 9; i++) {
        steps.push(await music());
        await sleep(800);
      }
      for (const step of steps) console.log(`  crossfade: ${step.sounding.map((sound) => `${sound.piece} ${sound.level.toFixed(2)}`).join(" + ")}`);
      const level = (facts: MusicFacts | undefined, piece: string): number => facts?.sounding.find((sound) => sound.piece === piece)?.level ?? 0;
      const both = steps.filter((step) => level(step, ROUTINE) > 0.05 && level(step, TROUBLE) > 0.05);
      const last = steps[steps.length - 1];
      if (both.length < 3) fail("the two pieces did not sound together");
      if (both.some((step, i) => i > 0 && (level(step, TROUBLE) <= level(both[i - 1], TROUBLE) || level(step, ROUTINE) >= level(both[i - 1], ROUTINE)))) fail("the crossfade does not rise and fall evenly");
      if (level(last, ROUTINE) > 0 || !near(level(last, TROUBLE), 1)) fail("the crossfade did not end with the trouble piece alone");
      console.log(`  causes: ${(await game.call<string[]>("window.__game.music.causes")).join(", ")}`);
      await page.keyboard.press("KeyC");
      // This town has no stall: what the fire leaves is a few hungry people, so the trouble must
      // outlast the flames. That it ends when nothing is wrong any more is in mood.test.ts.
      if (await until("the last flame", () => game.call<boolean>("window.__game.fire.burning === 0"), FIRE_OUT_MS)) {
        const after = await music();
        const causes = await game.call<string[]>("window.__game.music.causes");
        console.log(`  after the fire: ${game.say(after)}; causes: ${causes.join(", ")}`);
        if (after.mood !== "trouble" || causes.length === 0) fail("a hungry town has no trouble piece after its fire");
      }
      if ((await game.call<number>("window.__game.hashFailures")) !== 0) fail("the view changed simulation state");
      await game.finish();
    }

    console.log("7. without a network");
    {
      const game = await open();
      const { page, music, until } = game;
      const query = "debug=1&new=1&lang=en";
      await game.go(query);
      await game.ready();
      await until("the service worker to hold the game", () => game.call<boolean>("window.__app.update.offlineReady === true"), 60_000);
      const ahead = await game.call<number>("caches.keys().then((names) => Promise.all(names.map((name) => caches.open(name).then((cache) => cache.keys())))).then((lists) => lists.flat().filter((request) => /\\/music\\//.test(request.url)).length)");
      if (ahead !== 0) fail(`${String(ahead)} pieces were fetched ahead`);
      // First with no piece ever asked for: then neither the worker nor the browser has it.
      const visit = async (): Promise<void> => {
        await game.go(query);
        await game.ready();
        await page.keyboard.press("Shift");
      };
      await game.context.setOffline(true);
      await visit();
      await until("the missing piece to be skipped", async () => (await music()).skipped === 1, 30_000);
      const without = await music();
      console.log(`  no network, nothing kept: ${game.say(without)}, skipped ${String(without.skipped)}`);
      if (without.sounding.length > 0 || typeof (await game.call<string | null>("window.__game.error")) === "string") fail("the game did not go on quietly without its piece");
      const unreachable = game.errors.filter((text) => !/ERR_INTERNET_DISCONNECTED|ERR_FAILED|no-response/.test(text));
      if (unreachable.length > 0) fail(`page errors without a network: ${unreachable.join(" | ")}`);
      game.errors.length = 0; // the browser itself reports the request that could not be made
      await game.context.setOffline(false);
      await visit();
      await game.plays(START);
      const kept = "caches.open('music').then((cache) => cache.keys()).then((keys) => keys.map((key) => key.url).join(' '))";
      await until("the piece to be kept", async () => (await game.call<string>(kept)) !== "", 10_000);
      console.log(`  fetched ahead: ${String(ahead)}; kept after it was played: ${await game.call<string>(kept)}`);
      await game.context.setOffline(true);
      await visit();
      await game.plays(START);
      console.log(`  no network, the piece kept: ${game.say(await music())}`);
      await game.finish();
    }
  } finally {
    await browser.close();
    await preview.stop();
  }
  return problems;
}
