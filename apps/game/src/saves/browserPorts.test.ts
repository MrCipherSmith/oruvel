// @vitest-environment happy-dom
// A copy handed to the player: the Share sheet where there is one that takes the file, the
// download everywhere else and whenever the sheet does not open.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { browserFiles, type ShareSheet } from "./browserPorts";

const BYTES = new Uint8Array([1, 2, 3]);
let downloads: string[];

beforeEach(() => {
  vi.useFakeTimers();
  downloads = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
});

afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const refusal = (name: string) => () => Promise.reject(new DOMException("no", name));

describe("a file handed to the player", () => {
  it("goes through the Share sheet under its own name", async () => {
    const shared: (string | undefined)[] = [];
    const sheet: ShareSheet = {
      canShare: () => true,
      share: (data) => {
        shared.push(...(data?.files ?? []).map((file) => file.name));
        return Promise.resolve();
      },
    };
    expect(await browserFiles(document, () => sheet).save("town.rcsave", BYTES)).toBe(true);
    expect(shared).toEqual(["town.rcsave"]);
    expect(downloads).toEqual([]);
  });

  it("is neither kept nor lost when the player closes the sheet", async () => {
    const sheet: ShareSheet = { canShare: () => true, share: refusal("AbortError") };
    expect(await browserFiles(document, () => sheet).save("town.rcsave", BYTES)).toBeNull();
    expect(downloads).toEqual([]);
  });

  it.each<[string, ShareSheet]>([
    ["there is no sheet", null],
    ["the sheet does not take such a file", { canShare: () => false, share: refusal("TypeError") }],
    ["the sheet did not open", { canShare: () => true, share: refusal("NotAllowedError") }],
  ])("is a download when %s", async (_, sheet) => {
    expect(await browserFiles(document, () => sheet).save("town.rcsave", BYTES)).toBe(true);
    expect(downloads).toEqual(["town.rcsave"]);
  });
});
