// @vitest-environment happy-dom
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMockFrontBridge } from "../../mock/mockFront";
import { shippedCalendar } from "../../mock/mockCalendar";
import { mountFront } from "../../mountFront";
import type { Drawing } from "./drawing";
import type { DrawingOptions } from "./titleDrawing";
import { mountTitlePicture } from "./titlePicture";

const log: string[] = [];
let shown: (() => void) | null = null;
let broken = false;

vi.mock("./titleDrawing", () => ({
  startDrawing(host: HTMLElement, options: DrawingOptions): Drawing {
    if (broken) throw new Error("nothing to draw with");
    log.push(options.moving ? "start" : "start still");
    host.append(document.createElement("canvas"));
    shown = options.onShown;
    return { rest: () => log.push("rest"), wake: () => log.push("wake"), settle: () => log.push("settle"), stop: () => log.push("stop") };
  },
}));

let host: HTMLElement;
let root: HTMLElement;
const started = (): Promise<void> => vi.waitFor(() => expect(log.length).toBeGreaterThan(0));

beforeEach(() => {
  document.body.innerHTML = '<div id="picture" hidden></div><div id="ui-root"></div>';
  host = document.getElementById("picture") as HTMLElement;
  root = document.getElementById("ui-root") as HTMLElement;
  log.length = 0;
  broken = false;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the title's picture", () => {
  it("is one picture under the title, the saves list and the waking card", async () => {
    const picture = mountTitlePicture(host, { kitUrl: "kit/" });
    const front = mountFront(root, createMockFrontBridge(shippedCalendar()), { language: "ru", picture });
    await started();
    const canvas = host.querySelector("canvas");
    expect(host.hidden).toBe(false);
    expect(host.getAttribute("aria-hidden")).toBe("true");
    act(() => front.show("saves"));
    expect(host.dataset["scene"]).toBe("sheet");
    act(() => front.show("title"));
    act(() => front.unmount());
    picture.show("waking");
    expect(host.dataset["scene"]).toBe("waking");
    expect(log).toEqual(["start", "wake", "rest", "wake", "settle"]);
    expect(host.querySelector("canvas")).toBe(canvas);
    picture.close();
    expect(log.at(-1)).toBe("stop");
    expect(host.hidden).toBe(true);
    expect(host.childElementCount).toBe(0);
  });

  it("says when it is drawn, and not after it was closed", async () => {
    const picture = mountTitlePicture(host, { kitUrl: "kit/" });
    await started();
    expect(host.dataset["shown"]).toBe("no");
    shown?.();
    expect(host.dataset["shown"]).toBe("yes");
    picture.close();
  });

  it("waits for what the menu shows", async () => {
    let ready = (): void => undefined;
    const picture = mountTitlePicture(host, { kitUrl: "kit/", after: new Promise<void>((done) => { ready = done; }) });
    await import("./titleDrawing");
    await Promise.resolve();
    expect(log).toEqual([]);
    ready();
    await started();
    expect(log).toEqual(["start", "wake"]);
    picture.close();
  });

  it("is drawn once for a town that opens without the title, and lives again if it does not open", async () => {
    const picture = mountTitlePicture(host, { kitUrl: "kit/", scene: "waking" });
    await started();
    expect(log).toEqual(["start still", "settle"]);
    picture.show("sheet");
    expect(log).toEqual(["start still", "settle", "stop", "start", "rest"]);
    picture.close();
  });

  it("leaves the menu alone when it cannot be drawn at all", async () => {
    broken = true;
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const picture = mountTitlePicture(host, { kitUrl: "kit/" });
    const front = mountFront(root, createMockFrontBridge(shippedCalendar()), { language: "ru", picture });
    await vi.waitFor(() => expect(warned).toHaveBeenCalled());
    expect(root.querySelector('[data-testid="title-new"]')).not.toBeNull();
    act(() => front.show("saves"));
    expect(root.querySelector('[data-testid="saves-screen"]')).not.toBeNull();
    act(() => front.unmount());
    picture.close();
  });
});
