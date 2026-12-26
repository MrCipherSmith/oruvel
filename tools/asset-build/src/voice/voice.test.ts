// The voice files' check and the arithmetic of the encode step. No encoder runs here: the
// masters of the small trees are made in the test, and the last test reads the real tree, so
// that `pnpm check` fails when a line has no shipped file or one that was made from
// another master, from other words or with other settings.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { compileVoice, loadAllTexts, loadVoice, loadVoiceFiles, rawVoice, type VoiceDef, type VoiceFile, type VoiceFilesDef } from "@rc/content";
import { afterEach, describe, expect, it } from "vitest";

import { REPO_ROOT } from "../paths";
import { checkVoice, settingsHash, tagBytes } from "./check";
import { planGain, planTrim } from "./encode";
import { readVoiceSources, sha256, shippedPathOf } from "./lines";
import { measureWav, readWav, writeWav16 } from "./wav";

const RATE = 8000;
/** A master: silence, a tone, a pause, a tone, silence; lengths in milliseconds. */
function master(parts: { head: number; speech: number; pause?: number; tail: number; level?: number }): Uint8Array {
  const frames = (ms: number): number => Math.round((ms * RATE) / 1000);
  const tone = (ms: number): number[] => Array.from({ length: frames(ms) }, (_, i) => (parts.level ?? 0.5) * (i % 2 === 0 ? 1 : -1));
  const quiet = (ms: number): number[] => Array.from({ length: frames(ms) }, () => 0);
  const pause = parts.pause ?? 0;
  return writeWav16([...quiet(parts.head), ...tone(parts.speech / 2), ...quiet(pause), ...tone(parts.speech / 2), ...quiet(parts.tail)], RATE);
}

describe("reading a master", () => {
  it("finds the silence at both ends, the speech between them and the longest pause", () => {
    const facts = measureWav(readWav(master({ head: 250, speech: 1000, pause: 300, tail: 400 })), -50);
    expect(facts.headMs).toBeCloseTo(250, 0);
    expect(facts.tailMs).toBeCloseTo(400, 0);
    expect(facts.speechSeconds).toBeCloseTo(1.3, 2);
    expect(facts.longestPauseMs).toBeCloseTo(300, 0);
    expect(facts.seconds).toBeCloseTo(1.95, 2);
    expect(facts.peakDb).toBeCloseTo(-6.02, 1);
    expect(facts.clipped).toBe(0);
  });

  it("counts samples at full scale and knows a silent file", () => {
    expect(measureWav(readWav(master({ head: 100, speech: 100, tail: 100, level: 1 })), -50).clipped).toBeGreaterThan(0);
    const silent = measureWav(readWav(writeWav16(Array.from({ length: 800 }, () => 0), RATE)), -50);
    expect(silent).toMatchObject({ firstFrame: -1, lastFrame: -1, speechSeconds: 0, peakDb: Number.NEGATIVE_INFINITY });
  });

  it("refuses what is not a WAV file", () => {
    expect(() => readWav(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toThrow();
  });
});

describe("planning the encode", () => {
  const encode = loadVoice().encode;

  it("cuts to the pads before the first and after the last sound", () => {
    const wav = readWav(master({ head: 250, speech: 1000, tail: 400 }));
    const plan = planTrim(measureWav(wav, encode.silenceThresholdDb), wav.frames, wav.sampleRate, encode);
    expect(plan.start).toBe(Math.round(((250 - encode.headPadMs) * RATE) / 1000));
    expect(plan).toMatchObject({ padHeadMs: 0, padTailMs: 0, ms: 1000 + encode.headPadMs + encode.tailPadMs });
  });

  it("adds silence where the master has less than the pad", () => {
    const wav = readWav(master({ head: 20, speech: 1000, tail: 50 }));
    const plan = planTrim(measureWav(wav, encode.silenceThresholdDb), wav.frames, wav.sampleRate, encode);
    expect(plan).toMatchObject({ start: 0, end: wav.frames, padHeadMs: encode.headPadMs - 20, padTailMs: encode.tailPadMs - 50 });
    expect(plan.ms).toBe(1000 + encode.headPadMs + encode.tailPadMs);
  });

  it("refuses a silent master", () => {
    expect(() => planTrim({ firstFrame: -1, lastFrame: -1 }, 100, RATE, encode)).toThrow("silent");
  });

  it("brings a line to the target, and holds the gain back where the peak would pass its limit", () => {
    expect(planGain({ lufs: -20.5, rangeLu: 1, truePeakDb: -6 }, encode)).toBeCloseTo(encode.loudnessLufs + 20.5, 6);
    expect(planGain({ lufs: -17.2, rangeLu: 1, truePeakDb: -1 }, encode)).toBeCloseTo(encode.loudnessLufs + 17.2, 6);
    // A quiet line with a high peak: the peak decides.
    expect(planGain({ lufs: -24, rangeLu: 1, truePeakDb: -3.5 }, encode)).toBeCloseTo(encode.truePeakMaxDb + 3.5, 6);
  });
});

describe("tags in a shipped file", () => {
  const box = (name: string, content: number[]): number[] => {
    const size = 8 + content.length;
    return [(size >>> 24) & 255, (size >>> 16) & 255, (size >>> 8) & 255, size & 255, ...[...name].map((letter) => letter.charCodeAt(0)), ...content];
  };

  /** The place of tags in a file: movie, user data, metadata (four bytes of its own first), item list. */
  const tagged = (items: number[]): number[] => box("moov", [...box("mvhd", [0, 0, 0, 0]), ...box("udta", box("meta", [0, 0, 0, 0, ...box("hdlr", [1, 2, 3]), ...box("ilst", items)]))]);

  it("are none in a file without an item list, or with an empty one", () => {
    expect(tagBytes(Uint8Array.from(box("ftyp", [1, 2, 3, 4])))).toBe(0);
    expect(tagBytes(Uint8Array.from([...box("ftyp", [1, 2, 3, 4]), ...tagged([])]))).toBe(0);
  });

  it("are counted when the list holds anything", () => {
    const title = box("\u00a9nam", box("data", [0, 0, 0, 1, 0, 0, 0, 0, 65, 66]));
    expect(tagBytes(Uint8Array.from([...box("ftyp", [1, 2, 3, 4]), ...tagged(title), ...box("mdat", [9, 9])]))).toBe(title.length);
  });

  it("are not taken from sound data that happens to spell the list's name", () => {
    expect(tagBytes(Uint8Array.from([...box("ftyp", [1, 2, 3, 4]), ...box("mdat", box("ilst", [1, 2, 3, 4]))]))).toBe(0);
  });
});

// ---- A small tree: two lines, their masters, their shipped files. ----

const LINES = [
  { id: "m01.letter.open", kind: "letter", text: "A letter.", key: "mission.m01_first_furrow.letter", seconds: "1–2" },
  { id: "m01.well.first", kind: "news", text: "The first well.", key: "voice.m01.well.first", seconds: "1–2" },
];

interface Tree {
  readonly root: string;
  readonly voice: VoiceDef;
  files: VoiceFilesDef;
  catalogues: Record<string, Record<string, string>>;
  write(path: string, content: Uint8Array | string): void;
  remove(path: string): void;
  check(): ReturnType<typeof checkVoice>;
}

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tree(): Tree {
  const root = mkdtempSync(join(tmpdir(), "voice-check-"));
  made.push(root);
  const write = (path: string, content: Uint8Array | string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  const raw = rawVoice as Record<string, unknown>;
  const voice = compileVoice({ ...raw, lines: (raw["lines"] as { id: string }[]).filter((line) => LINES.some((known) => known.id === line.id)) });
  const sound = master({ head: 250, speech: 1200, pause: 200, tail: 300 });
  write("assets/src/voice/ru/m01-lines.json", JSON.stringify({
    mission: "m01", language: "ru",
    lines: LINES.map((line) => ({ id: line.id, file: `${line.id}.ru.wav`, kind: line.kind, text: line.text, seconds: line.seconds })),
  }));
  const entries: VoiceFile[] = [];
  for (const [index, line] of LINES.entries()) {
    const bytes = Uint8Array.from([...sound, index]); // two different masters
    write(`assets/src/voice/ru/m01/${line.id}.ru.wav`, bytes);
    const shipped = Uint8Array.from([0, 0, 0, 8, 102, 116, 121, 112, index]);
    write(`apps/game/public/${shippedPathOf(line.id, "ru")}`, shipped);
    entries.push({
      line: line.id, language: "ru", file: shippedPathOf(line.id, "ru"), ms: 1700, bytes: shipped.length, sha256: sha256(shipped),
      master: `assets/src/voice/ru/m01/${line.id}.ru.wav`, masterSha256: sha256(bytes), textSha256: sha256(line.text), loudnessCentiLufs: -1900, truePeakCentiDb: -300,
    });
  }
  write("assets/src/voice/ru/m01/render-log.json", JSON.stringify({ files: entries.map((entry) => ({ file: `${entry.line}.ru.wav`, sha256: entry.masterSha256 })) }));
  const state: Tree = {
    root, voice, write,
    files: { settingsSha256: settingsHash(voice.encode), encoder: "test", files: entries },
    catalogues: { ru: Object.fromEntries(LINES.map((line) => [line.key, line.text])), en: Object.fromEntries(LINES.map((line) => [line.key, `${line.text} (en)`])) },
    remove: (path) => rmSync(join(root, path)),
    check: () => checkVoice({ root, voice, files: state.files, catalogues: state.catalogues }),
  };
  return state;
}

const alter = (files: VoiceFilesDef, line: string, change: Partial<VoiceFile>): VoiceFilesDef => ({
  ...files, files: files.files.map((entry) => (entry.line === line ? { ...entry, ...change } : entry)),
});

describe("the check of the voice files", () => {
  it("passes a tree in which lines, masters, words and shipped files agree", () => {
    const result = tree().check();
    expect(result.errors).toEqual([]);
    expect(result).toMatchObject({ lines: 2, shipped: 2 });
    expect(result.masters).toHaveLength(2);
    expect(result.warnings).toEqual([]);
  });

  it("fails for a line without a master and for a master no list names", () => {
    const t = tree();
    t.remove("assets/src/voice/ru/m01/m01.well.first.ru.wav");
    t.write("assets/src/voice/ru/m01/m01.extra.ru.wav", master({ head: 250, speech: 500, tail: 250 }));
    const { errors } = t.check();
    expect(errors.some((error) => error.includes('line "m01.well.first" (ru) has no master'))).toBe(true);
    expect(errors.some((error) => error.includes("m01.extra.ru.wav: a master that no list of lines names"))).toBe(true);
  });

  it("fails when a master is not the file its render log describes", () => {
    const t = tree();
    t.write("assets/src/voice/ru/m01/m01.well.first.ru.wav", master({ head: 250, speech: 1400, tail: 300 }));
    const { errors } = t.check();
    expect(errors.some((error) => error.includes("render-log.json describes"))).toBe(true);
    // And the shipped file was made from the master that was there before.
    expect(errors.some((error) => error.includes("made from another master"))).toBe(true);
  });

  it("fails when a line has no shipped file", () => {
    const t = tree();
    t.files = { ...t.files, files: t.files.files.filter((entry) => entry.line !== "m01.well.first") };
    const { errors } = t.check();
    expect(errors.some((error) => error.includes('line "m01.well.first" (ru) has no shipped file'))).toBe(true);
    // Its file still lies in the shipped folder, and nothing lists it.
    expect(errors.some((error) => error.includes("ships, and packages/content/data/voice-files.json does not list it"))).toBe(true);
  });

  it("fails when the shipped file was made from another master, from other words or with other settings", () => {
    const other = tree();
    other.files = alter(other.files, "m01.well.first", { masterSha256: "0".repeat(64) });
    expect(other.check().errors).toEqual([expect.stringContaining("made from another master")]);

    const words = tree();
    words.files = alter(words.files, "m01.well.first", { textSha256: sha256("Another well.") });
    expect(words.check().errors).toEqual([expect.stringContaining("the words of \"m01.well.first\" changed after the file was made")]);

    const settings = tree();
    settings.files = { ...settings.files, settingsSha256: "1".repeat(64) };
    expect(settings.check().errors).toEqual([expect.stringContaining("other encode settings")]);
  });

  it("fails when what is spoken is not what the catalogue shows, or the catalogue has no such text", () => {
    const t = tree();
    t.catalogues = { ...t.catalogues, ru: { ...t.catalogues["ru"], "voice.m01.well.first": "The second well." } };
    expect(t.check().errors).toEqual([expect.stringContaining("what is spoken must be what is shown")]);
    const letterOnly = Object.fromEntries(LINES.filter((line) => line.kind === "letter").map((line) => [line.key, line.text]));
    t.catalogues = { ru: Object.fromEntries(LINES.map((line) => [line.key, line.text])), en: letterOnly };
    expect(t.check().errors).toEqual([expect.stringContaining("is not in the en catalogue")]);
  });

  it("fails when a shipped file is missing, was changed, carries tags, or nothing lists it", () => {
    const missing = tree();
    missing.remove(`apps/game/public/${shippedPathOf("m01.well.first", "ru")}`);
    expect(missing.check().errors).toEqual([expect.stringContaining("listed and missing")]);

    const changed = tree();
    changed.write(`apps/game/public/${shippedPathOf("m01.well.first", "ru")}`, Uint8Array.from([9, 9, 9]));
    expect(changed.check().errors).toEqual([expect.stringContaining("size or hash differs")]);

    const tagged = tree();
    // moov > udta > meta > ilst with four bytes in it.
    const withTag = Uint8Array.from([0, 0, 0, 40, 109, 111, 111, 118, 0, 0, 0, 32, 117, 100, 116, 97, 0, 0, 0, 24, 109, 101, 116, 97, 0, 0, 0, 0, 0, 0, 0, 12, 105, 108, 115, 116, 1, 2, 3, 4]);
    tagged.write(`apps/game/public/${shippedPathOf("m01.well.first", "ru")}`, withTag);
    tagged.files = alter(tagged.files, "m01.well.first", { bytes: withTag.length, sha256: sha256(withTag) });
    expect(tagged.check().errors).toEqual([expect.stringContaining("carries tags")]);

    const extra = tree();
    extra.write("apps/game/public/voice/ru/m01.old.line.ru.m4a", Uint8Array.from([1]));
    expect(extra.check().errors).toEqual([expect.stringContaining("m01.old.line.ru.m4a: ships")]);
  });

  it("fails for a line that the table of voiced lines does not know, and for one with a misnamed file", () => {
    const t = tree();
    t.write("assets/src/voice/ru/m01-lines.json", JSON.stringify({
      mission: "m01", language: "ru",
      lines: [
        ...LINES.map((line) => ({ id: line.id, file: `${line.id}.ru.wav`, kind: line.kind, text: line.text, seconds: line.seconds })),
        { id: "m01.unknown.line", file: "unknown.wav", kind: "news", text: "?", seconds: "1–2" },
      ],
    }));
    const { errors } = t.check();
    expect(errors.some((error) => error.includes('"m01.unknown.line" is not in the table of voiced lines'))).toBe(true);
    expect(errors.some((error) => error.includes("must be named m01.unknown.line.ru.wav"))).toBe(true);
  });

  it("warns about a master that is not what the reading guide asks for, without failing", () => {
    const t = tree();
    const odd = master({ head: 50, speech: 3000, pause: 1500, tail: 300, level: 1 });
    t.write("assets/src/voice/ru/m01/m01.well.first.ru.wav", odd);
    t.write("assets/src/voice/ru/m01/render-log.json", JSON.stringify({ files: [
      { file: "m01.letter.open.ru.wav", sha256: t.files.files[0]?.masterSha256 }, { file: "m01.well.first.ru.wav", sha256: sha256(odd) },
    ] }));
    t.files = alter(t.files, "m01.well.first", { masterSha256: sha256(odd) });
    const result = t.check();
    expect(result.errors).toEqual([]);
    const warnings = result.warnings.join("\n");
    expect(warnings).toContain("50 ms of silence before the first sound");
    expect(warnings).toContain("the guide expects 1 to 2 s");
    expect(warnings).toContain("a pause of 1500 ms inside");
    expect(warnings).toContain("clipping");
  });

  it("reads several lists: two that share a folder, and one with a folder of its own", () => {
    const t = tree();
    const [letter, well] = LINES.map((line) => ({ id: line.id, file: `${line.id}.ru.wav`, kind: line.kind, text: line.text, seconds: line.seconds }));
    t.write("assets/src/voice/ru/m01-lines.json", JSON.stringify({ mission: "m01", language: "ru", lines: [letter] }));
    t.write("assets/src/voice/ru/m01-more-lines.json", JSON.stringify({ mission: "m01", folder: "m01", language: "ru", lines: [{ ...well, event: "well.first" }] }));
    expect(t.check().errors).toEqual([]);
    t.write("assets/src/voice/ru/town-lines.json", JSON.stringify({ folder: "town", language: "ru", lines: [] }));
    const sources = readVoiceSources(t.root);
    expect(sources.folders).toEqual(["assets/src/voice/ru/m01", "assets/src/voice/ru/town"]);
    expect(sources.lines.map((line) => line.master)).toEqual(LINES.map((line) => `assets/src/voice/ru/m01/${line.id}.ru.wav`));
  });

  it("fails for a line listed twice, a line of another folder, and a folder that is no plain name", () => {
    const t = tree();
    const well = { id: "m01.well.first", file: "m01.well.first.ru.wav", kind: "news", text: "The first well.", seconds: "1–2" };
    t.write("assets/src/voice/ru/m01-more-lines.json", JSON.stringify({ folder: "m01", language: "ru", lines: [well] }));
    t.write("assets/src/voice/ru/town-lines.json", JSON.stringify({ folder: "town", language: "ru", lines: [{ ...well, id: "m01.other", file: "m01.other.ru.wav" }] }));
    t.write("assets/src/voice/ru/x-lines.json", JSON.stringify({ folder: "../m01", language: "ru", lines: [] }));
    const errors = readVoiceSources(t.root).errors.join("\n");
    expect(errors).toContain('"m01.well.first" is listed twice');
    expect(errors).toContain('"m01.other" does not belong to the folder town');
    expect(errors).toContain('"../m01" is not a plain name');
  });

  it("reports the lines of a batch that is still being recorded, without failing, and fails for them once it is", () => {
    const t = tree();
    t.remove("assets/src/voice/ru/m01/m01.well.first.ru.wav");
    t.remove(`apps/game/public/${shippedPathOf("m01.well.first", "ru")}`);
    t.write("assets/src/voice/ru/m01/render-log.json", JSON.stringify({ files: [{ file: "m01.letter.open.ru.wav", sha256: t.files.files[0]?.masterSha256 }] }));
    t.files = { ...t.files, files: t.files.files.filter((entry) => entry.line !== "m01.well.first") };
    const [letter, well] = LINES.map((line) => ({ id: line.id, file: `${line.id}.ru.wav`, kind: line.kind, text: line.text, seconds: line.seconds }));
    t.write("assets/src/voice/ru/m01-lines.json", JSON.stringify({ folder: "m01", language: "ru", lines: [letter] }));
    const batch = (recorded: boolean): void => t.write("assets/src/voice/ru/m01-more-lines.json", JSON.stringify({ folder: "m01", language: "ru", recorded, lines: [well] }));
    batch(false);
    const waiting = t.check();
    expect(waiting.errors).toEqual([]);
    expect(waiting.waiting).toEqual([expect.stringContaining("m01.well.first")]);
    batch(true);
    expect(t.check().errors).toContainEqual(expect.stringContaining('line "m01.well.first" (ru) has no master'));
    expect(t.check().waiting).toEqual([]);
  });

  it("fails when a list and the table disagree on the moment of a line, or on what it is a variant of", () => {
    const t = tree();
    const [letter, well] = LINES.map((line) => ({ id: line.id, file: `${line.id}.ru.wav`, kind: line.kind, text: line.text, seconds: line.seconds }));
    const list = (change: Record<string, unknown>): void => t.write("assets/src/voice/ru/m01-lines.json", JSON.stringify({ language: "ru", lines: [letter, { ...well, ...change }] }));
    list({ event: "well.first" });
    expect(t.check().errors).toEqual([]);
    list({ event: "flood.coming" });
    expect(t.check().errors).toEqual([expect.stringContaining("flood.coming")]);
    list({ event: "well.first", variantOf: "m01.letter.open" });
    expect(t.check().errors).toEqual([expect.stringContaining("m01.letter.open")]);
  });

  it("reads a second language from its own folder, with no language named in code", () => {
    const t = tree();
    t.write("assets/src/voice/en/m01-lines.json", JSON.stringify({
      mission: "m01", language: "en", lines: [{ id: "m01.well.first", file: "m01.well.first.en.wav", kind: "news", text: "The first well. (en)", seconds: "1–2" }],
    }));
    const sources = readVoiceSources(t.root);
    expect(sources.lines.map((line) => `${line.id} ${line.language}`)).toEqual(["m01.well.first en", "m01.letter.open ru", "m01.well.first ru"]);
    expect(t.check().errors.some((error) => error.includes('line "m01.well.first" (en) has no master'))).toBe(true);
  });
});

describe("the voice files of the game", () => {
  it("every line has its master, its words in the catalogue, and a shipped file made from them with today's settings", async () => {
    const result = checkVoice({ root: REPO_ROOT, voice: loadVoice(), files: loadVoiceFiles(), catalogues: await loadAllTexts() });
    expect(result.errors).toEqual([]);
    expect(result.lines).toBeGreaterThan(0);
    expect(result.shipped).toBe(result.lines);
    expect(result.masters).toHaveLength(result.lines);
  });
});
