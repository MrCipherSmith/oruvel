// `pnpm voice:encode`: the masters under `assets/src/voice` become the files the game ships.
// This is the one step that needs ffmpeg, so it is a command of its own and no part of
// `pnpm assets`, `pnpm build` or `pnpm check`: its results are committed, and
// `pnpm voice:check` (which needs no encoder) proves that they still belong to the masters.
//
// For every line, with the tunables of `packages/content/data/voice.json`:
//   1. the silence before the first and after the last sound is cut down to `headPadMs` and
//      `tailPadMs` (the places are found in the samples, not guessed by a filter);
//   2. the loudness of what is left is measured (EBU R 128, integrated) and one fixed gain
//      brings it to `loudnessLufs`; the gain is held back where it would lift the true peak
//      above `truePeakMaxDb`. Nothing else touches the sound: no compressor, no limiter, no
//      equaliser, no noise gate;
//   3. both ends get a fade of `fadeMs`, and the line is encoded as AAC-LC in an `.m4a`
//      file, mono, at `sampleRate` and `bitrateKbps` (FR-AUD-06, AST-X6: no Ogg-only file);
//   4. the shipped file is decoded again and measured: what the list says about loudness
//      and peak is what the file has, not what was aimed at.
// The masters are read and never written. A master that is not a WAV file (the reading
// guide also allows FLAC, and MP3 where a tool gives nothing else) is first decoded to one in
// a scratch folder; the hash in the list is always that of the master itself.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import type { VoiceEncodeDef, VoiceFile, VoiceFilesDef } from "@rc/content";

import { settingsHash } from "./check.js";
import { SHIPPED_ROOT, VOICE_FILES_JSON, readVoiceSources, sha256, shippedPathOf, shippedVoiceFiles, type VoiceSourceLine } from "./lines.js";
import { measureWav, readWav } from "./wav.js";

const FFMPEG = process.env["FFMPEG"] ?? "ffmpeg";

export interface Loudness {
  /** Integrated loudness, LUFS. */
  readonly lufs: number;
  /** Loudness range, LU. */
  readonly rangeLu: number;
  /** True peak, dB below full scale. */
  readonly truePeakDb: number;
}

/** The encoder's own name and version, or null when none is installed. */
export function ffmpegVersion(): string | null {
  const run = spawnSync(FFMPEG, ["-hide_banner", "-version"], { encoding: "utf8" });
  if (run.status !== 0) return null;
  return /^ffmpeg version (\S+)/.exec(run.stdout)?.[1] ?? null;
}

/** Runs the file through `filters` and reads the summary of the loudness meter at its end. */
export function measureLoudness(file: string, filters: readonly string[] = []): Loudness {
  const run = spawnSync(FFMPEG, ["-hide_banner", "-nostats", "-i", file, "-af", [...filters, "ebur128=peak=true"].join(","), "-f", "null", "-"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`ffmpeg could not measure ${file}: ${run.stderr.slice(-400)}`);
  const summary = run.stderr.slice(run.stderr.lastIndexOf("Summary:"));
  const read = (pattern: RegExp): number => {
    const found = pattern.exec(summary)?.[1];
    if (found === undefined) throw new Error(`no loudness summary for ${file}`);
    return Number(found);
  };
  return { lufs: read(/I:\s+(-?[\d.]+) LUFS/), rangeLu: read(/LRA:\s+(-?[\d.]+) LU/), truePeakDb: read(/Peak:\s+(-?[\d.]+) dBFS/) };
}

export interface TrimPlan {
  /** Frames of the master that are kept: from `start` up to `end` (exclusive). */
  readonly start: number;
  readonly end: number;
  /** Silence added where the master has less than the pad, in milliseconds. */
  readonly padHeadMs: number;
  readonly padTailMs: number;
  /** Length of the result. */
  readonly ms: number;
}

/** Where to cut: `headPadMs` before the first sound and `tailPadMs` after the last. */
export function planTrim(facts: { readonly firstFrame: number; readonly lastFrame: number }, frames: number, sampleRate: number, encode: VoiceEncodeDef): TrimPlan {
  if (facts.firstFrame < 0) throw new Error("the master is silent");
  const head = Math.round((encode.headPadMs * sampleRate) / 1000);
  const tail = Math.round((encode.tailPadMs * sampleRate) / 1000);
  const start = Math.max(0, facts.firstFrame - head);
  const end = Math.min(frames, facts.lastFrame + 1 + tail);
  const missingHead = head - (facts.firstFrame - start);
  const missingTail = tail - (end - facts.lastFrame - 1);
  const ms = (count: number): number => Math.round((count * 1000) / sampleRate);
  return { start, end, padHeadMs: ms(missingHead), padTailMs: ms(missingTail), ms: ms(end - start + missingHead + missingTail) };
}

/** The gain in dB, to two places: to the target, and never so far that the true peak passes its limit. */
export function planGain(measured: Loudness, encode: VoiceEncodeDef): number {
  const wanted = encode.loudnessLufs - measured.lufs;
  const room = encode.truePeakMaxDb - measured.truePeakDb;
  return Math.round(Math.min(wanted, room) * 100) / 100;
}

export interface EncodedLine {
  readonly line: VoiceSourceLine;
  readonly entry: VoiceFile;
  /** The master as a whole, and its trimmed part before the gain. */
  readonly master: Loudness;
  readonly trimmed: Loudness;
  readonly gainDb: number;
  readonly shipped: Loudness;
  readonly masterSeconds: number;
  readonly problems: readonly string[];
}

function encodeLine(root: string, line: VoiceSourceLine, encode: VoiceEncodeDef, scratch: string): EncodedLine {
  const original = join(root, line.master);
  const masterBytes = new Uint8Array(readFileSync(original));
  // A master in another format than WAV is decoded once, without loss, and read from there on.
  const masterFile = line.master.endsWith(".wav") ? original : join(scratch, `${line.id}.${line.language}.wav`);
  if (masterFile !== original) {
    execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-i", original, "-map", "0:a:0", "-map_metadata", "-1", "-c:a", "pcm_s24le", "-f", "wav", masterFile], { stdio: ["ignore", "ignore", "inherit"] });
  }
  const wav = readWav(masterFile === original ? masterBytes : new Uint8Array(readFileSync(masterFile)));
  const facts = measureWav(wav, encode.silenceThresholdDb);
  const trim = planTrim(facts, wav.frames, wav.sampleRate, encode);
  const cut = [
    `atrim=start_sample=${String(trim.start)}:end_sample=${String(trim.end)}`, "asetpts=N/SR/TB",
    ...(trim.padHeadMs > 0 ? [`adelay=${String(trim.padHeadMs)}:all=1`] : []),
    ...(trim.padTailMs > 0 ? [`apad=pad_dur=${(trim.padTailMs / 1000).toFixed(3)}`] : []),
  ];
  const master = measureLoudness(masterFile);
  const trimmed = measureLoudness(masterFile, cut);
  const gainDb = planGain(trimmed, encode);
  const fade = (encode.fadeMs / 1000).toFixed(3);
  const filters = [
    ...cut,
    `volume=${gainDb.toFixed(2)}dB`,
    ...(encode.fadeMs > 0 ? [`afade=t=in:st=0:d=${fade}`, `afade=t=out:st=${((trim.ms - encode.fadeMs) / 1000).toFixed(3)}:d=${fade}`] : []),
    `aresample=${String(encode.sampleRate)}:resampler=soxr:precision=28`,
  ];
  const shippedPath = shippedPathOf(line.id, line.language);
  const out = join(root, SHIPPED_ROOT, shippedPath);
  mkdirSync(dirname(out), { recursive: true });
  // No tags, no encoder stamp and no dates: the same master and settings give the same bytes.
  execFileSync(FFMPEG, [
    "-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-i", masterFile, "-map", "0:a:0", "-map_metadata", "-1", "-af", filters.join(","),
    "-c:a", "aac", "-profile:a", "aac_low", "-b:a", `${String(encode.bitrateKbps)}k`, "-ac", "1", "-ar", String(encode.sampleRate),
    "-fflags", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart", "-f", "ipod", out,
  ], { stdio: ["ignore", "ignore", "inherit"] });
  const shipped = measureLoudness(out);
  const bytes = new Uint8Array(readFileSync(out));
  const problems: string[] = [];
  if (Math.abs(shipped.lufs - encode.loudnessLufs) > encode.loudnessToleranceLu) {
    problems.push(`${shippedPath}: ${shipped.lufs.toFixed(1)} LUFS, more than ${String(encode.loudnessToleranceLu)} LU from the target ${String(encode.loudnessLufs)} (the peak limit held the gain back)`);
  }
  if (shipped.truePeakDb > encode.encodedTruePeakMaxDb) problems.push(`${shippedPath}: true peak ${shipped.truePeakDb.toFixed(1)} dB, above ${String(encode.encodedTruePeakMaxDb)}`);
  const entry: VoiceFile = {
    line: line.id, language: line.language, file: shippedPath, ms: trim.ms, bytes: bytes.length, sha256: sha256(bytes),
    master: line.master, masterSha256: sha256(masterBytes), textSha256: sha256(line.text),
    loudnessCentiLufs: Math.round(shipped.lufs * 100), truePeakCentiDb: Math.round(shipped.truePeakDb * 100),
  };
  return { line, entry, master, trimmed, gainDb, shipped, masterSeconds: facts.seconds, problems };
}

export interface EncodeReport {
  readonly encoder: string;
  readonly lines: readonly EncodedLine[];
  readonly removed: readonly string[];
  readonly problems: readonly string[];
}

const NOTE =
  "Written by `pnpm voice:encode` (tools/asset-build/src/voice/encode.ts); not edited by hand. One entry for each shipped recording: " +
  "the line and the language, the file below the site's root with its length, size and hash, the master it was made from with the hash " +
  "of that master and of the line's words at that time, and the loudness (hundredths of LUFS) and true peak (hundredths of dB) measured " +
  "on the decoded shipped file. settingsSha256 is the hash of the encode tunables of voice.json the files were made with. `pnpm voice:check` " +
  "compares all of it with the tree and needs no encoder. Not part of ContentDb and not in dataVersion: a save or a replay never depends on it.";

/** Encodes every line that has a master, writes the list, and removes shipped files no line owns any more. */
export function encodeVoice(root: string, encode: VoiceEncodeDef): EncodeReport {
  const version = ffmpegVersion();
  if (version === null) throw new Error("ffmpeg was not found; this step needs it (set FFMPEG to its path)");
  const sources = readVoiceSources(root);
  if (sources.errors.length > 0) throw new Error(sources.errors.join("\n"));
  const scratch = mkdtempSync(join(tmpdir(), "voice-encode-"));
  let lines: EncodedLine[];
  try {
    // A line of a batch that is still being recorded waits for its master; any other line must have one.
    lines = sources.lines.filter((line) => line.recorded || existsSync(join(root, line.master))).map((line) => encodeLine(root, line, encode, scratch));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  const kept = new Set(lines.map((line) => line.entry.file));
  const removed = shippedVoiceFiles(root).filter((file) => !kept.has(file));
  for (const file of removed) rmSync(join(root, SHIPPED_ROOT, file));
  const files: VoiceFilesDef = { settingsSha256: settingsHash(encode), encoder: `ffmpeg ${version}, native AAC-LC encoder`, files: lines.map((line) => line.entry) };
  const doc = { _note: NOTE, schema: 1, settingsSha256: files.settingsSha256, encoder: files.encoder, files: files.files };
  writeFileSync(join(root, VOICE_FILES_JSON), `${JSON.stringify(doc, null, 2)}\n`);
  return { encoder: files.encoder, lines, removed, problems: lines.flatMap((line) => line.problems) };
}

const pad = (text: string, width: number): string => text.padEnd(width);
const num = (value: number, digits: number, width: number): string => value.toFixed(digits).padStart(width);

export function formatEncodeReport(report: EncodeReport): string {
  const out = [`encoder: ${report.encoder}`, `${pad("line", 34)} master s  LUFS    TP | gain dB | shipped s  LUFS    TP   bytes`];
  let masterSeconds = 0;
  let ms = 0;
  let bytes = 0;
  for (const { line, entry, master, gainDb, shipped, masterSeconds: seconds } of report.lines) {
    masterSeconds += seconds;
    ms += entry.ms;
    bytes += entry.bytes;
    out.push(
      `${pad(`${line.id} (${line.language})`, 34)} ${num(seconds, 2, 8)} ${num(master.lufs, 1, 5)} ${num(master.truePeakDb, 1, 5)} | ${num(gainDb, 2, 7)} | ` +
      `${num(entry.ms / 1000, 2, 9)} ${num(shipped.lufs, 1, 5)} ${num(shipped.truePeakDb, 1, 5)} ${String(entry.bytes).padStart(7)}`,
    );
  }
  for (const file of report.removed) out.push(`removed ${file}: no line owns it`);
  for (const problem of report.problems) out.push(`PROBLEM ${problem}`);
  out.push(`voice encode: ${String(report.lines.length)} lines, masters ${masterSeconds.toFixed(1)} s, shipped ${(ms / 1000).toFixed(1)} s in ${String(bytes)} bytes, ${String(report.problems.length)} problems`);
  return out.join("\n");
}
