// The saves folder on a real disk, alone and under the file storage of @rc/save.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createFileStorage } from "@rc/save";

import { diskFolder } from "./folder";

let path = "";
beforeEach(() => {
  path = mkdtempSync(join(tmpdir(), "saves-"));
});
afterEach(() => rmSync(path, { recursive: true, force: true }));

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

describe("the saves folder on the disk", () => {
  it("makes the folder, writes, replaces, reads and removes a file, and leaves nothing unfinished", async () => {
    const folder = diskFolder(join(path, "saves"));
    expect(await folder.list()).toEqual({ ok: true, value: [] });
    expect(await folder.read("a.rcsave")).toEqual({ ok: true, value: null });
    expect(await folder.write("a.rcsave", bytes("one"))).toEqual({ ok: true, value: null });
    expect(await folder.write("a.rcsave", bytes("two"))).toEqual({ ok: true, value: null });
    expect(await folder.read("a.rcsave")).toEqual({ ok: true, value: bytes("two") });
    expect(readdirSync(join(path, "saves"))).toEqual(["a.rcsave"]);
    expect((await folder.remove("a.rcsave")).ok).toBe(true);
    expect((await folder.remove("a.rcsave")).ok).toBe(true);
    expect(readdirSync(join(path, "saves"))).toEqual([]);
  });

  it("takes the names of its own files only", async () => {
    writeFileSync(join(path, "outside.json"), "{}");
    mkdirSync(join(path, "saves"));
    const folder = diskFolder(join(path, "saves"));
    for (const name of ["../outside.json", "..\\outside.json", "/etc/passwd", "a/b.rcsave", "notes.txt", ".json", "C:x.json", ""]) {
      expect((await folder.read(name)).ok, name).toBe(false);
      expect((await folder.write(name, bytes("x"))).ok, name).toBe(false);
      expect((await folder.remove(name)).ok, name).toBe(false);
    }
    expect(readFileSync(join(path, "outside.json"), "utf8")).toBe("{}");
  });

  it("keeps the old file when the new one cannot be put in its place", async () => {
    mkdirSync(join(path, "b.json"));
    writeFileSync(join(path, "b.json", "inside"), "kept");
    const answer = await diskFolder(path).write("b.json", bytes("new"));
    expect(answer.ok).toBe(false);
    expect(readdirSync(path)).toEqual(["b.json"]);
    expect(readFileSync(join(path, "b.json", "inside"), "utf8")).toBe("kept");
  });

  it("keeps the settings of the game through a new start", async () => {
    expect((await createFileStorage(diskFolder(path)).writeMeta("missions.won", ["m01"])).ok).toBe(true);
    expect(await createFileStorage(diskFolder(path)).readMeta("missions.won")).toEqual({ ok: true, value: ["m01"] });
  });
});
