// Chromium through the machine's global Playwright, which is never a dependency of this
// repository (same rule and same software-rendering flags as `tools/shots/src/browser.ts`,
// whose browser code is not part of that package's public entry). Types by hand.

import { createRequire } from "node:module";

export interface ConsoleMessage {
  type(): string;
  text(): string;
  location(): { readonly url?: string; readonly lineNumber?: number };
}
export interface PageRequest {
  url(): string;
  method(): string;
  failure(): { readonly errorText: string } | null;
}
export interface PageResponse {
  url(): string;
  status(): number;
}
export interface Page {
  goto(url: string, options?: { waitUntil?: "load"; timeout?: number }): Promise<unknown>;
  reload(options?: { waitUntil?: "load"; timeout?: number }): Promise<unknown>;
  url(): string;
  evaluate(expression: string): Promise<unknown>;
  screenshot(options: { path: string; timeout?: number }): Promise<unknown>;
  setViewportSize(size: { width: number; height: number }): Promise<void>;
  on(event: "console", listener: (message: ConsoleMessage) => void): void;
  on(event: "pageerror", listener: (error: Error) => void): void;
  on(event: "requestfailed", listener: (request: PageRequest) => void): void;
  on(event: "response", listener: (response: PageResponse) => void): void;
  on(event: "crash", listener: () => void): void;
  readonly mouse: {
    move(x: number, y: number, options?: { steps?: number }): Promise<void>;
    down(options?: { button?: MouseButton }): Promise<void>;
    up(options?: { button?: MouseButton }): Promise<void>;
    wheel(deltaX: number, deltaY: number): Promise<void>;
  };
  readonly keyboard: {
    press(key: string): Promise<void>;
    down(key: string): Promise<void>;
    up(key: string): Promise<void>;
    type(text: string): Promise<void>;
  };
}
export type MouseButton = "left" | "right" | "middle";

export interface Context {
  pages(): Page[];
  newPage(): Promise<Page>;
  browser(): { version(): string } | null;
  close(): Promise<void>;
}
interface ConnectedBrowser {
  contexts(): Context[];
  version(): string;
  close(): Promise<void>;
}
export interface PersistentOptions {
  headless: boolean;
  args: string[];
  viewport: { width: number; height: number };
  deviceScaleFactor: number;
  proxy?: { server: string; bypass?: string };
}
interface Playwright {
  chromium: {
    launchPersistentContext(userDataDir: string, options: PersistentOptions): Promise<Context>;
    connectOverCDP(endpoint: string): Promise<ConnectedBrowser>;
  };
}

/** Software WebGL: works without a GPU. Frame rates seen this way say nothing about a real machine. */
export const SOFTWARE_GL_ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

export function loadPlaywright(): Playwright {
  const require = createRequire(import.meta.url);
  try {
    return require("playwright") as Playwright;
  } catch {
    throw new Error("Playwright was not found. It is expected as a global install (NODE_PATH); do not add it to this repository.");
  }
}
