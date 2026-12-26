import { afterEach, describe, expect, it, vi } from "vitest";
import { loadGameKit } from "./kit.js";

vi.mock("../spike/kitGlb.js", () => ({ parseKitGlb: (data: Uint8Array) => ({ triangles: data.byteLength }) }));

const FILES = ["buildings/well", "buildings/kiln", "ground/road"];
const arrives = (type = "model/gltf-binary", status = 200): Response => new Response(new Uint8Array(4), { status, headers: { "content-type": type } });

/** A network that answers each file by the list given for it, and by a model after the list has ended. */
function network(answers: Record<string, (() => Response)[]>): string[] {
  const asked: string[] = [];
  vi.stubGlobal("fetch", (address: string) => {
    asked.push(address);
    const next = answers[address.replace("./kit/", "").replace(".glb", "")]?.shift();
    return Promise.resolve().then(() => (next ?? arrives)());
  });
  return asked;
}
const lost = (): never => { throw new TypeError("Load failed"); };

describe("the models of a town", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks again for a file that got lost, and for no other", async () => {
    const asked = network({ "buildings/kiln": [lost, lost] });
    const waits: number[] = [];
    const kit = await loadGameKit("./kit/", FILES, (ms) => (waits.push(ms), Promise.resolve()));
    expect([...kit.models.keys()].sort()).toEqual([...FILES].sort());
    expect([kit.problems, kit.missing, asked.length, waits.length]).toEqual([[], [], 5, 2]);
  });

  it("opens the town without a file that stays away, and gets it later", async () => {
    network({ "buildings/kiln": [lost, lost, lost, lost] });
    const kit = await loadGameKit("./kit/", FILES, () => Promise.resolve());
    expect(kit.problems).toEqual(["buildings/kiln: Load failed"]);
    expect(await kit.fetchLacking()).toBe(false);
    expect(await kit.fetchLacking()).toBe(true);
    expect([kit.models.size, kit.problems, kit.bytes]).toEqual([3, [], 12]);
    expect(await kit.fetchLacking()).toBe(false);
  });

  it("does not hold the town up for a file the site does not have", async () => {
    const asked = network({ "buildings/kiln": [() => arrives("text/html")], "ground/road": [() => arrives("text/plain", 404)] });
    const kit = await loadGameKit("./kit/", FILES, () => Promise.reject(new Error("no waiting")));
    expect([kit.missing, asked.length]).toEqual([["buildings/kiln", "ground/road"], 3]);
    expect(await kit.fetchLacking()).toBe(true);
    expect(kit.missing).toEqual([]);
  });
});
