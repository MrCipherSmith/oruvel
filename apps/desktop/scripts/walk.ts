// `pnpm --filter @rc/desktop run walk`: starts the packed program as a player would and checks
// what only the desktop build has: the game from its own files, saves as files, the last save
// waited for on closing, a town whole after the program was killed, one game at a time.
//
//   --app <file>     the program; without it the one that `pnpm desktop` packed for this machine
//   --gpu true       the machine's graphics card in place of drawing in software
//   --out <folder>   where the pictures go (default `shots-out`)
//
// The program is the one players get: it is steered through Chromium's own debugging port. It
// needs Playwright as a global install, as the browser walks do (tools/shots), and a screen; on
// Linux without one: `xvfb-run -a`.

import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

interface Page {
  goto(url: string): Promise<unknown>;
  url(): string;
  evaluate(expression: string): Promise<unknown>;
  screenshot(options: { path: string; timeout?: number }): Promise<unknown>;
  on(event: "pageerror", listener: (error: Error) => void): void;
  on(event: "console", listener: (message: { type(): string; text(): string }) => void): void;
  locator(selector: string): { click(options?: { timeout?: number }): Promise<void>; innerText(options?: { timeout?: number }): Promise<string> };
}
interface Browser {
  contexts(): { pages(): Page[] }[];
  close(): Promise<void>;
}
interface Playwright {
  chromium: { connectOverCDP(url: string, options?: { timeout?: number }): Promise<Browser> };
}
interface Facts {
  readonly tick: number;
  readonly paused: boolean;
  readonly continued: boolean;
  readonly openedTick: number;
  readonly openedFrom: string | null;
}

const HERE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOFTWARE = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const READY_MS = 120_000;
const option = (name: string): string | null => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? null : (process.argv[at + 1] ?? null);
};
const version = (JSON.parse(readFileSync(join(HERE, "package.json"), "utf8")) as { version: string }).version;
const packed = (target: string, ...file: string[]): string => join(HERE, "dist/out", `SiltAndSun-${version}-${target}`, ...file);
const PROGRAM = option("app") ?? (
  process.platform === "win32" ? packed("win-x64", "Silt and Sun.exe")
    : process.platform === "darwin" ? packed(`mac-${process.arch}`, "Silt and Sun.app/Contents/MacOS/Silt and Sun")
      : packed("linux-x64", "Silt and Sun"));
const OUT = resolve(option("out") ?? join(HERE, "../../shots-out"));

const { chromium } = createRequire(import.meta.url)("playwright") as Playwright;
const profile = mkdtempSync(join(tmpdir(), "desktop-walk-"));
const problems: string[] = [];
const check = (good: boolean, what: string): void => {
  console.log(`${good ? "ok  " : "FAIL"} ${what}`);
  if (!good) problems.push(what);
};
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const id = (name: string): string => `[data-testid="${name}"]`;

interface Running { readonly page: Page; readonly child: ChildProcess; readonly ended: Promise<number | null>; readonly browser: Browser }

function launch(port: number): { child: ChildProcess; ended: Promise<number | null> } {
  const child = spawn(PROGRAM, [
    `--user-data-dir=${profile}`, `--remote-debugging-port=${String(port)}`, ...(option("gpu") === null ? SOFTWARE : []),
    // A program started by root, as in a container, may not use the sandbox of Linux.
    ...(process.platform === "linux" && process.getuid?.() === 0 ? ["--no-sandbox"] : []),
  ], { stdio: "ignore" });
  return { child, ended: new Promise((done) => child.on("exit", (code) => done(code))) };
}

let port = 9320;
async function start(): Promise<Running> {
  port += 1;
  const { child, ended } = launch(port);
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    if (child.exitCode !== null) throw new Error(`the program ended by itself with ${String(child.exitCode)}`);
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${String(port)}`, { timeout: 5000 }).catch(() => null);
    const page = browser?.contexts()[0]?.pages().find((one) => one.url().startsWith("app://game/"));
    if (browser !== null && page !== undefined) {
      page.on("pageerror", (error) => problems.push(`error in the page: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(`error in the console: ${message.text()}`);
      });
      return { page, child, ended, browser };
    }
    await browser?.close();
  }
  throw new Error("the window did not open");
}

/** Asks again and again from outside: the game's content security policy lets no script of text run in the page. */
async function until(page: Page, expression: string, timeout = READY_MS): Promise<void> {
  const end = Date.now() + timeout;
  while ((await page.evaluate(`Boolean(${expression})`).catch(() => false)) !== true) {
    if (Date.now() > end) throw new Error(`waited ${String(timeout)} ms in vain for: ${expression}`);
    await sleep(200);
  }
}
const see = (page: Page, name: string): Promise<void> => until(page, `document.querySelector(${JSON.stringify(id(name))}) !== null`);
const facts = async (page: Page): Promise<Facts> => (await page.evaluate("(({ tick, paused, continued, openedTick, openedFrom }) => ({ tick, paused, continued, openedTick, openedFrom }))(window.__game)")) as Facts;
const townReady = (page: Page): Promise<unknown> => until(page, "window.__game?.ready === true");
const shoot = (page: Page, name: string): Promise<unknown> => page.screenshot({ path: join(OUT, `desktop-${process.platform}-${name}.png`), timeout: 90_000 });
const saveFiles = (): string[] => readdirSync(join(profile, "saves")).sort();
/** The title with facts of the town to come; its picture is painted once, which is quicker in software. */
const openTitle = async (page: Page): Promise<void> => {
  await page.goto("app://game/?debug=1&title=1&picture=still");
  await see(page, "title-screen");
};
/**
 * Asks the program to end as the system does: on Windows its window gets the message of the
 * closing button, elsewhere the program is told to quit, which closes the window in its turn.
 * Null when it is still there after the wait.
 */
async function leave({ ended, child, browser }: Running): Promise<number | null> {
  if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(child.pid)], { stdio: "ignore" });
  else child.kill("SIGTERM");
  const code = await Promise.race([ended, sleep(20_000).then(() => "still there" as const)]);
  await browser.close().catch(() => undefined);
  if (code === "still there") {
    child.kill("SIGKILL");
    return null;
  }
  return code;
}

mkdirSync(OUT, { recursive: true });
try {
  // ---- The first start, as a player sees it ----
  const first = await start();
  await see(first.page, "title-screen");
  check(first.page.url() === "app://game/", "the title opens from the program's own files");
  check((await first.page.evaluate("navigator.serviceWorker.getRegistrations().then((all) => all.length, () => 0)")) === 0, "no service worker");
  await sleep(3000);
  check((await first.page.evaluate("document.querySelector('#notice')?.innerText ?? ''")) === "", "no notice about a browser that may clear the saves");
  await shoot(first.page, "title");

  const canvas = "const gl = document.createElement('canvas').getContext('webgl2'); const info = gl?.getExtension('WEBGL_debug_renderer_info');";
  const card = await first.page.evaluate(`(() => { ${canvas} return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "none"; })()`);
  check(card !== "none", `the window draws in 3D (${String(card)})`);

  // ---- A second start gives way to the first ----
  const second = launch(9399);
  const gaveWay = await Promise.race([second.ended.then(() => true), sleep(20_000).then(() => false)]);
  if (!gaveWay) second.child.kill("SIGKILL");
  check(gaveWay, "a second game does not open beside the first");

  // ---- A town, left while it runs ----
  await openTitle(first.page);
  await first.page.locator(id("title-new")).click({ timeout: 30_000 });
  await townReady(first.page);
  await first.page.locator(id("letter-begin")).click({ timeout: 30_000 });
  await until(first.page, "window.__game.tick >= window.__game.openedTick + 40");
  await sleep(1000);
  await shoot(first.page, "town");
  const before = await facts(first.page);
  const code = await leave(first);
  check(code === 0, `closing the window ends the program (${String(code)})`);
  const files = saveFiles();
  console.log(`     files: ${files.join(", ")}`);
  check(files.some((name) => name.startsWith("city-1~auto~") && name.endsWith(".rcsave")) && files.includes("index.json") && files.includes("settings.json"), "the town lies in the saves folder");
  check(!files.some((name) => name.endsWith(".tmp")), "no half-written file is left");

  // ---- The same town again ----
  const again = await start();
  await openTitle(again.page);
  await again.page.locator(id("title-continue")).click({ timeout: 30_000 });
  await townReady(again.page);
  const after = await facts(again.page);
  check(after.continued && after.openedTick >= before.tick, `the town goes on where it was left (tick ${String(before.tick)} before closing, ${String(after.openedTick)} opened)`);

  // ---- Killed in the middle ----
  await until(again.page, "window.__game.paused === false", 5000).catch(() => again.page.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }))"));
  await until(again.page, "window.__game.savesWritten > 0 && window.__game.tick > window.__game.openedTick + 20");
  await again.browser.close().catch(() => undefined);
  again.child.kill("SIGKILL");
  await again.ended;
  const third = await start();
  await openTitle(third.page);
  await third.page.locator(id("title-continue")).click({ timeout: 30_000 });
  await townReady(third.page);
  check((await facts(third.page)).openedTick > after.openedTick, `a killed game opens its town again (tick ${String((await facts(third.page)).openedTick)})`);

  // ---- The words speak of the computer ----
  await third.page.locator(id("menu-button")).click({ timeout: 30_000 });
  await third.page.locator(id("menu-settings")).click({ timeout: 30_000 });
  await third.page.locator(id("settings-open-data")).click({ timeout: 30_000 });
  const words = await third.page.locator('[data-value="kept"]').innerText({ timeout: 10_000 });
  check(words.includes("На этом компьютере"), `the settings say where the saves are ("${words}")`);
  await shoot(third.page, "data");
  check((await leave(third)) === 0, "the program ends once more");
} catch (error) {
  problems.push(error instanceof Error ? error.message : String(error));
} finally {
  writeFileSync(join(OUT, `desktop-${process.platform}.json`), `${JSON.stringify({ program: PROGRAM, problems }, null, 2)}\n`);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
for (const problem of problems) console.error(`PROBLEM ${problem}`);
process.exit(problems.length === 0 ? 0 : 1);
