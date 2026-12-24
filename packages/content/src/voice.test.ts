import { describe, expect, it } from "vitest";

import { textCatalogues } from "./base";
import { compileVoice, compileVoiceFiles, loadVoice, loadVoiceFiles, rawVoice, rawVoiceFiles, voiceFileOf } from "./voice";

const raw = rawVoice as Record<string, unknown>;
const rawFiles = rawVoiceFiles as Record<string, unknown>;
const part = (key: string): Record<string, unknown> => raw[key] as Record<string, unknown>;
const lines = raw["lines"] as Record<string, unknown>[];
const entries = rawFiles["files"] as Record<string, unknown>[];

describe("voice tunables", () => {
  it("compile: one letter that opens the mission, one for the victory, the rest on the strip", () => {
    const voice = loadVoice();
    expect(voice.lines.filter((line) => line.place === "letter").map((line) => line.id)).toEqual(["m01.letter.open"]);
    expect(voice.lines.filter((line) => line.place === "victory").map((line) => line.id)).toEqual(["m01.victory"]);
    expect(voice.lines.filter((line) => line.place === "strip").length).toBe(voice.lines.length - 2);
    expect(voice.play.queueLimit).toBeGreaterThan(0);
  });

  it("every line has its words in both catalogues", () => {
    for (const line of loadVoice().lines) {
      expect(textCatalogues.ru[line.textKey], line.textKey).toBeTypeOf("string");
      expect(textCatalogues.en[line.textKey], line.textKey).toBeTypeOf("string");
    }
  });

  it("refuse a missing note, an unknown key and a number out of its range", () => {
    expect(() => compileVoice({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileVoice({ ...raw, loud: 1 })).toThrow("loud");
    expect(() => compileVoice({ ...raw, encode: { ...part("encode"), loudnessLufs: -5 } })).toThrow("loudnessLufs");
    expect(() => compileVoice({ ...raw, encode: { ...part("encode"), speed: 2 } })).toThrow("speed");
    expect(() => compileVoice({ ...raw, play: { ...part("play"), defaultVolumePercent: 120 } })).toThrow("defaultVolumePercent");
  });

  it("refuse a fade longer than the silence left at an end, and a shortest reading time above the longest", () => {
    expect(() => compileVoice({ ...raw, encode: { ...part("encode"), headPadMs: 5, fadeMs: 10 } })).toThrow("fade");
    expect(() => compileVoice({ ...raw, play: { ...part("play"), readMinMs: 9000, readMaxMs: 8000 } })).toThrow("readMinMs");
  });

  it("refuse a line listed twice, a line without a text key and a rank or a place that does not exist", () => {
    expect(() => compileVoice({ ...raw, lines: [...lines, lines[0]] })).toThrow("duplicate");
    expect(() => compileVoice({ ...raw, lines: [{ ...lines[0], text: "Plain words." }] })).toThrow("text");
    expect(() => compileVoice({ ...raw, lines: [{ ...lines[0], rank: "shout" }] })).toThrow("rank");
    expect(() => compileVoice({ ...raw, lines: [{ ...lines[0], place: "sky" }] })).toThrow("place");
    expect(() => compileVoice({ ...raw, lines: [{ ...lines[0], per: "day" }] })).toThrow("per");
    expect(() => compileVoice({ ...raw, lines: [{ ...lines[0], id: "Letter" }] })).toThrow("id");
  });
});

describe("the list of shipped recordings", () => {
  it("compiles, and finds the recording of a line in a language or none", () => {
    const files = loadVoiceFiles();
    expect(files.files.length).toBeGreaterThan(0);
    expect(voiceFileOf(files, "m01.letter.open", "ru")?.file).toBe("voice/ru/m01.letter.open.ru.m4a");
    expect(voiceFileOf(files, "m01.letter.open", "en")).toBeNull();
    expect(voiceFileOf(files, "m01.no.such.line", "ru")).toBeNull();
  });

  it("lists recordings only of lines the table knows", () => {
    const known = new Set(loadVoice().lines.map((line) => line.id));
    expect(loadVoiceFiles().files.filter((file) => !known.has(file.line))).toEqual([]);
  });

  it("may be empty: a game without recordings shows its lines as text", () => {
    expect(compileVoiceFiles({ ...rawFiles, settingsSha256: "", files: [] }).files).toEqual([]);
  });

  it("refuses a missing note, an unknown key, a line listed twice and a path outside the voice folder", () => {
    expect(() => compileVoiceFiles({ ...rawFiles, _note: "" })).toThrow("note");
    expect(() => compileVoiceFiles({ ...rawFiles, extra: 1 })).toThrow("extra");
    expect(() => compileVoiceFiles({ ...rawFiles, files: [...entries, entries[0]] })).toThrow("twice");
    expect(() => compileVoiceFiles({ ...rawFiles, files: [{ ...entries[0], file: "../secret.m4a" }] })).toThrow("file");
    expect(() => compileVoiceFiles({ ...rawFiles, files: [{ ...entries[0], sha256: "abc" }] })).toThrow("sha256");
    expect(() => compileVoiceFiles({ ...rawFiles, files: [{ ...entries[0], master: "" }] })).toThrow("master");
    expect(() => compileVoiceFiles({ ...rawFiles, settingsSha256: "" })).toThrow("settingsSha256");
  });
});
