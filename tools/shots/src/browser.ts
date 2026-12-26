// Headless Chromium through the machine's global Playwright, plus a small static file server
// for the built app (TST-M7).
//
// Playwright is deliberately not a dependency of this repository: it is resolved from the
// global install (NODE_PATH or the default global folders) with `createRequire`. The few
// members used here are typed by hand.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";
import { extname, resolve, sep } from "node:path";

import { REPO_ROOT, WEB_BUILD_DIR } from "./paths.js";

export interface BrowserPage {
  goto(url: string, options?: { waitUntil?: "load" | "domcontentloaded"; timeout?: number }): Promise<unknown>;
  evaluate(expression: string): Promise<unknown>;
  waitForFunction(expression: string, arg?: unknown, options?: { timeout?: number; polling?: number }): Promise<unknown>;
  on(event: "console", listener: (message: { type(): string; text(): string }) => void): void;
  on(event: "pageerror", listener: (error: Error) => void): void;
  on(event: "request", listener: (request: { url(): string }) => void): void;
  on(event: "response", listener: (response: { url(): string; status(): number }) => void): void;
  /** The next file the page hands over, and the next file chooser it opens. */
  waitForEvent(event: "download", options?: { timeout?: number }): Promise<{ saveAs(path: string): Promise<void>; suggestedFilename(): string }>;
  waitForEvent(event: "filechooser", options?: { timeout?: number }): Promise<{ setFiles(path: string): Promise<void> }>;
  locator(selector: string): {
    screenshot(options?: { path?: string; timeout?: number }): Promise<Uint8Array>;
    /** A real click in the middle of the element; waits until it can be clicked and nothing covers it. */
    click(options?: { timeout?: number }): Promise<void>;
    /** A real tap of one finger in the middle of the element, in a context made with `touch`. */
    tap(options?: { timeout?: number }): Promise<void>;
    count(): Promise<number>;
    focus(options?: { timeout?: number }): Promise<void>;
    innerText(options?: { timeout?: number }): Promise<string>;
    /** A box to type in: replaces what stands in it, and reads it. */
    fill(value: string, options?: { timeout?: number }): Promise<void>;
    inputValue(options?: { timeout?: number }): Promise<string>;
    isDisabled(options?: { timeout?: number }): Promise<boolean>;
    /** A list to choose from: takes the entry with this value. */
    selectOption(value: string, options?: { timeout?: number }): Promise<readonly string[]>;
    scrollIntoViewIfNeeded(options?: { timeout?: number }): Promise<void>;
    boundingBox(options?: { timeout?: number }): Promise<{ x: number; y: number; width: number; height: number } | null>;
  };
  screenshot(options?: { path?: string; clip?: { x: number; y: number; width: number; height: number }; fullPage?: boolean; timeout?: number }): Promise<Uint8Array>;
  /** Replaces the page by a document given as text. */
  setContent(html: string, options?: { waitUntil?: "load" }): Promise<void>;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  readonly mouse: {
    move(x: number, y: number, options?: { steps?: number }): Promise<void>;
    down(options?: { button?: "left" | "middle" | "right" }): Promise<void>;
    up(options?: { button?: "left" | "middle" | "right" }): Promise<void>;
    wheel(deltaX: number, deltaY: number): Promise<void>;
  };
  /** One finger down and up at a point of the window, in a context made with `touch`. */
  readonly touchscreen: { tap(x: number, y: number): Promise<void> };
  readonly keyboard: { press(key: string): Promise<void>; down(key: string): Promise<void>; up(key: string): Promise<void>; type(text: string): Promise<void> };
  close(): Promise<void>;
}

/** The browser's own protocol for one page: what the page object has no member for (several fingers at once). */
export interface ProtocolSession {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
}

export interface BrowserContext {
  newPage(): Promise<BrowserPage>;
  newCDPSession(page: BrowserPage): Promise<ProtocolSession>;
  /** A script that runs in every page of the context before the page's own. */
  addInitScript(script: { content: string }): Promise<void>;
  close(): Promise<void>;
}

export interface Browser {
  newContext(options: { viewport: { width: number; height: number }; deviceScaleFactor: number; hasTouch?: boolean }): Promise<BrowserContext>;
  version(): string;
  close(): Promise<void>;
}

interface PlaywrightModule {
  chromium: { launch(options: { headless: boolean; args: string[]; channel?: string }): Promise<Browser> };
}

/**
 * Software WebGL: ANGLE on SwiftShader. Works without a GPU, in the agent sandbox and on CI.
 * Frame times measured this way say nothing about real hardware.
 */
/**
 * How long a picture may take. With software rendering on a small CI runner a frame of the whole
 * valley takes seconds, and the living title leaves frames waiting: half a minute is not enough.
 */
export const SCREENSHOT_TIMEOUT_MS = 180_000;

export const SOFTWARE_GL_ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

export interface LaunchOptions {
  /** Use the machine's real GPU instead of SwiftShader (for runs on the target Mac). */
  readonly gpu: boolean;
  readonly headed: boolean;
  /** Playwright browser channel, for example "chrome" to use an installed Google Chrome. */
  readonly channel: string | null;
}

/** The machine's global Playwright module, untyped: each caller types the members it uses. */
export function requirePlaywright(): unknown {
  const require = createRequire(import.meta.url);
  try {
    return require("playwright") as unknown;
  } catch {
    throw new Error('Playwright was not found. It is expected as a global install (NODE_PATH); this repository does not depend on it.');
  }
}

export async function launchBrowser(options: LaunchOptions): Promise<Browser> {
  const playwright = requirePlaywright() as PlaywrightModule;
  return playwright.chromium.launch({
    headless: !options.headed,
    args: options.gpu ? ["--ignore-gpu-blocklist"] : SOFTWARE_GL_ARGS,
    ...(options.channel ? { channel: options.channel } : {}),
  });
}

/** Builds the web app unless it is already built and `rebuild` is false. Output goes to stderr. */
export function ensureWebBuild(rebuild: boolean): void {
  if (!rebuild && existsSync(resolve(WEB_BUILD_DIR, "index.html"))) {
    return;
  }
  execFileSync("pnpm", ["--filter", "@rc/game", "build"], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".bin": "application/octet-stream",
  ".glb": "model/gltf-binary",
  ".m4a": "audio/mp4",
  ".webmanifest": "application/manifest+json",
};

export interface StaticServer {
  readonly url: string;
  close(): Promise<void>;
}

/** Serves one folder on a free local port. Paths outside the folder are refused. */
export function serveStatic(root: string): Promise<StaticServer> {
  const server: Server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/");
    const file = resolve(root, `.${path.endsWith("/") ? `${path}index.html` : path}`);
    if ((file !== root && !file.startsWith(root + sep)) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end("not found");
      return;
    }
    response.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    response.end(readFileSync(file));
  });
  return new Promise((resolveServer, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolveServer({
        url: `http://127.0.0.1:${port}/`,
        close: () =>
          new Promise<void>((done) => {
            server.close(() => {
              done();
            });
            server.closeAllConnections();
          }),
      });
    });
  });
}

export interface SpikeSession {
  readonly page: BrowserPage;
  /** The browser's protocol for the page: for input the page object cannot make. */
  protocol(): Promise<ProtocolSession>;
  readonly browserVersion: string;
  readonly consoleErrors: string[];
  close(): Promise<void>;
}

export interface SessionOptions extends LaunchOptions {
  /** Address of a running dev or preview server; null serves the built app. */
  readonly url: string | null;
  readonly rebuild: boolean;
  readonly width: number;
  readonly height: number;
  /** Query string without the leading "?". */
  readonly query: string;
  readonly readyTimeoutMs: number;
  /**
   * Source of a script that runs before the page's own, at every load: for a stand-in of
   * something the browser cannot be made to report (see touchLayout.ts).
   */
  readonly initScript?: string;
  /**
   * The page has a touch screen: it gets touch events and pointer events of the kind "touch"
   * from taps, as a phone's browser gives them. The mouse still works beside it.
   */
  readonly touch?: boolean;
  /**
   * Device pixels per CSS pixel; default 1 (TST-M7). 2 is a laptop screen of double density,
   * for pictures that are looked at and not compared.
   */
  readonly deviceScaleFactor?: number;
  /** Called with the new page before it loads anything: for a listener that must miss nothing. */
  readonly beforeLoad?: (page: BrowserPage) => void;
}

/** Opens the spike page and waits until it reports that the first frame is drawn. */
export function openSpike(options: SessionOptions): Promise<SpikeSession> {
  return openPage(options, "__spike", "Spike page");
}

/**
 * Opens the app and waits until the automation object `window[handle]` reports `ready` or
 * `error` (the spike's `__spike`, the game dev entry's `__devGame`).
 */
export async function openPage(options: SessionOptions, handle: string, label: string): Promise<SpikeSession> {
  let server: StaticServer | null = null;
  let base = options.url;
  if (base === null) {
    ensureWebBuild(options.rebuild);
    server = await serveStatic(WEB_BUILD_DIR);
    base = server.url;
  }
  const browser = await launchBrowser(options);
  const close = async (): Promise<void> => {
    await browser.close();
    await server?.close();
  };
  try {
    // Fixed canvas size and device pixel ratio 1 (TST-M7).
    const context = await browser.newContext({
      viewport: { width: options.width, height: options.height }, deviceScaleFactor: options.deviceScaleFactor ?? 1, ...(options.touch === true ? { hasTouch: true } : {}),
    });
    if (options.initScript !== undefined) await context.addInitScript({ content: options.initScript });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") {
        consoleErrors.push(message.text());
      }
    });
    page.on("pageerror", (error) => {
      consoleErrors.push(error.message);
    });
    options.beforeLoad?.(page);
    await page.goto(`${base}${base.includes("?") ? "&" : "?"}${options.query}`, { waitUntil: "load", timeout: 60_000 });
    await page.waitForFunction(`window.${handle} && (window.${handle}.ready || window.${handle}.error)`, undefined, {
      timeout: options.readyTimeoutMs,
    });
    const error = await page.evaluate(`window.${handle}.error`);
    if (typeof error === "string") {
      throw new Error(`${label} failed: ${error}\n${consoleErrors.join("\n")}`);
    }
    return { page, browserVersion: browser.version(), consoleErrors, close, protocol: () => context.newCDPSession(page) };
  } catch (error) {
    await close();
    throw error;
  }
}
