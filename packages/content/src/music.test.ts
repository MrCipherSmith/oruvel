import { describe, expect, it } from "vitest";

import { loadBaseContent } from "./base";
import { compileMusic, compileMusicFiles, loadMusic, loadMusicFiles, rawMusic, rawMusicFiles } from "./music";

const raw = rawMusic as Record<string, unknown>;
const part = (key: string): Record<string, unknown> => raw[key] as Record<string, unknown>;
const pieces = raw["pieces"] as Record<string, unknown>[];
const rawFiles = rawMusicFiles as Record<string, unknown>;
const entries = rawFiles["files"] as Record<string, unknown>[];
const altered = (index: number, patch: Record<string, unknown>): unknown => ({ ...raw, pieces: pieces.map((piece, i) => (i === index ? { ...piece, ...patch } : piece)) });

describe("music tunables", () => {
  it("compile, name a month the calendar has, and give trouble a piece that no other mood plays", () => {
    const music = loadMusic();
    expect(loadBaseContent().calendar.months.some((month) => month.id === music.rule.floodMonth)).toBe(true);
    const tense = music.moods.trouble.map((choice) => choice.piece);
    expect([...music.moods.start, ...music.moods.routine].some((choice) => tense.includes(choice.piece))).toBe(false);
  });

  it("the silences are those of FR-AUD-04", () => {
    expect(loadMusic().play).toMatchObject({ gapMinSeconds: 20, gapMaxSeconds: 60 });
  });

  it("refuse a missing note, unknown keys and pieces, and numbers that contradict each other", () => {
    expect(() => compileMusic({ ...raw, _note: " " })).toThrow("note");
    expect(() => compileMusic({ ...raw, loud: 1 })).toThrow("loud");
    expect(() => compileMusic({ ...raw, play: { ...part("play"), speed: 1 } })).toThrow("speed");
    expect(() => compileMusic({ ...raw, play: { ...part("play"), gapMinSeconds: 90 } })).toThrow("gapMinSeconds");
    expect(() => compileMusic({ ...raw, moods: { ...part("moods"), trouble: [{ piece: "drums", weight: 1 }] } })).toThrow("unknown piece");
    expect(() => compileMusic({ ...raw, moods: { ...part("moods"), start: [] } })).toThrow("start");
    expect(() => compileMusic({ ...raw, rule: { ...part("rule"), foodLeaveTenths: 1 } })).toThrow("foodLeaveTenths");
    expect(() => compileMusic(altered(0, { endMs: 1 }))).toThrow("endMs");
    expect(() => compileMusic(altered(2, { wrapMs: 0 }))).toThrow("wrapMs");
    expect(() => compileMusic(altered(2, { fadeOutMs: 500 }))).toThrow("loop");
    expect(() => compileMusic(altered(0, { master: "../song.ogg" }))).toThrow("master");
  });
});

describe("the list of shipped pieces", () => {
  it("has every piece once, as an .m4a whose name carries its hash", () => {
    const files = loadMusicFiles();
    expect(files.files.map((file) => file.piece)).toEqual(loadMusic().pieces.map((piece) => piece.id));
    for (const file of files.files) expect(file.file).toMatch(/^music\/\w+\.[0-9a-f]{10}\.m4a$/);
  });

  it("refuses a name without the file's hash and a piece listed twice; an empty list is allowed", () => {
    expect(() => compileMusicFiles({ ...rawFiles, files: [{ ...entries[0], sha256: "0".repeat(64) }] })).toThrow("hash");
    expect(() => compileMusicFiles({ ...rawFiles, files: [entries[0], entries[0]] })).toThrow("duplicate");
    expect(compileMusicFiles({ _note: "x", schema: 1, settingsSha256: "", encoder: "", files: [] }).files).toEqual([]);
  });
});
