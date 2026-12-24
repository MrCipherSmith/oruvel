// The music files belong to their masters and settings (no encoder needed), and the numbers
// the encode step works with.
import { loadMusic, loadMusicFiles } from "@rc/content";
import { describe, expect, it } from "vitest";

import { REPO_ROOT } from "../paths.js";
import { checkMusic } from "./check.js";
import { musicGain, pieceFilters } from "./encode.js";

const music = loadMusic();
const files = loadMusicFiles();

describe("music files", () => {
  it("are the files the list describes, made from these masters with these settings, without tags", () => {
    expect(checkMusic(REPO_ROOT, music, files)).toEqual([]);
  });

  it("all lie at one loudness, clear of full scale", () => {
    for (const file of files.files) {
      expect(Math.abs(file.loudnessCentiLufs / 100 - music.encode.loudnessLufs)).toBeLessThanOrEqual(music.encode.loudnessToleranceLu);
      expect(file.truePeakCentiDb / 100).toBeLessThanOrEqual(music.encode.encodedTruePeakMaxDb);
    }
  });

  it("the check notices other settings, another master, and a file nobody lists", () => {
    expect(checkMusic(REPO_ROOT, { ...music, encode: { ...music.encode, bitrateKbps: 64 } }, files).join()).toContain("other settings");
    const [first, ...others] = files.files;
    if (first === undefined) throw new Error("no files");
    expect(checkMusic(REPO_ROOT, music, { ...files, files: [{ ...first, masterSha256: "0".repeat(64) }, ...others] }).join()).toContain("another master");
    expect(checkMusic(REPO_ROOT, music, { ...files, files: others }).join()).toContain("does not list it");
  });
});

describe("the encode step's numbers", () => {
  it("one gain to the target, held back under the peak limit", () => {
    expect(musicGain({ lufs: -31, rangeLu: 1, truePeakDb: -16 }, music.encode)).toBe(7);
    expect(musicGain({ lufs: -31, rangeLu: 1, truePeakDb: -5 }, music.encode)).toBe(3);
  });

  it("a loop is cut by samples and carries its beginning once more; a single piece gets its fades", () => {
    const loop = music.pieces.find((piece) => piece.rounds > 1);
    const single = music.pieces.find((piece) => piece.rounds === 1 && piece.fadeInMs > 0);
    if (loop === undefined || single === undefined) throw new Error("no such piece");
    expect(pieceFilters(loop, 44100, -4.8).whole).toContain("end_sample=2822400");
    expect(pieceFilters(loop, 44100, -4.8).whole).toContain("concat");
    expect(pieceFilters(single, 44100, 6.9).whole).toMatch(/volume=6\.90dB,afade=t=in.*afade=t=out/);
  });
});
