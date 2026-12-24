// The check of the voice files (`pnpm voice:check`, and a test of `pnpm check`). It needs no
// encoder: it reads the lists of lines, the masters, the shipped files and the list of what
// was shipped (`packages/content/data/voice-files.json`), and compares hashes.
//
// It FAILS when
//   - a line of a list has no master, or a master folder holds a sound file no list names;
//   - a master is not the file its render log describes (the origin record rests on that log);
//   - a line belongs to another moment in its list than in the table, or stands beside a line
//     of another moment;
//   - a line is not in the table of voiced lines (data/voice.json), or its words are not the
//     words of the catalogue the game shows;
//   - a line has no shipped file, the shipped file was made from another master or from other
//     words, or with other encode settings than the tunables give now;
//   - a shipped file is not the file the list describes, or a file ships that the list does
//     not know;
//   - a shipped file carries tags (a title, a comment, the name of a tool or of a person):
//     the files say nothing beyond what their container needs.
// A line of a list marked `"recorded": false` that has no master yet is counted as waiting:
// nothing else is asked of it, and the check does not fail.
// It WARNS, for whoever prepares the masters, when a master is not what the reading guide asked for: not mono,
// too little silence at an end, clipped, longer or shorter than expected, a long pause
// inside. Whether a line is read well cannot be checked here: nobody listens.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { VoiceDef, VoiceEncodeDef, VoiceFilesDef } from "@rc/content";

import {
  SHIPPED_ROOT, VOICE_FILES_JSON, masterFilesIn, readVoiceSources, renderLogHashes, sha256, shippedPathOf, shippedVoiceFiles,
  type VoiceSourceLine,
} from "./lines.js";
import { measureWav, readWav, type WavFacts } from "./wav.js";

/** The hash of the encode settings: the same values give the same hash whatever the order of the keys. */
export function settingsHash(encode: VoiceEncodeDef): string {
  const sorted = Object.fromEntries(Object.entries(encode).sort(([a], [b]) => (a < b ? -1 : 1)));
  return sha256(JSON.stringify(sorted));
}

/**
 * Bytes of tags in an MPEG-4 audio file: what its item list holds (title, comment, tool and
 * the like). 0 for a file without a list or with an empty one. Read from the boxes of the
 * file (movie, user data, metadata, item list), so that the check needs no encoder.
 */
export function tagBytes(file: Uint8Array): number {
  const size = (at: number): number => ((file[at] ?? 0) * 2 ** 24) + ((file[at + 1] ?? 0) << 16) + ((file[at + 2] ?? 0) << 8) + (file[at + 3] ?? 0);
  const name = (at: number): string => String.fromCharCode(file[at + 4] ?? 0, file[at + 5] ?? 0, file[at + 6] ?? 0, file[at + 7] ?? 0);
  // Boxes that hold boxes, with the bytes that stand before the first of them.
  const inside: Readonly<Record<string, number>> = { moov: 0, udta: 0, meta: 4 };
  const walk = (from: number, to: number): number => {
    let total = 0;
    let at = from;
    while (at + 8 <= to) {
      const length = size(at);
      // A box that runs to the end of the file, a 64-bit length or a broken one: nothing below it is read.
      if (length < 8 || at + length > to) break;
      const kind = name(at);
      if (kind === "ilst") total += length - 8;
      else if (kind in inside) total += walk(at + 8 + (inside[kind] ?? 0), at + length);
      at += length;
    }
    return total;
  };
  return walk(0, file.length);
}

export interface MasterFacts extends WavFacts {
  readonly line: VoiceSourceLine;
  readonly channels: number;
  readonly sampleRate: number;
  readonly bits: number;
  readonly sha256: string;
}

export interface VoiceCheck {
  readonly lines: number;
  readonly shipped: number;
  /** Lines of a batch that is still being recorded, without a master yet: "<id> (<language>)". */
  readonly waiting: readonly string[];
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  /** What was measured of every master that could be read. */
  readonly masters: readonly MasterFacts[];
}

export interface VoiceCheckInput {
  readonly root: string;
  readonly voice: VoiceDef;
  readonly files: VoiceFilesDef;
  /** The text catalogues by language. */
  readonly catalogues: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/** What the reading guide expects of a master, as warnings. */
export function masterWarnings(facts: MasterFacts, encode: VoiceEncodeDef): string[] {
  const { line } = facts;
  const out: string[] = [];
  const say = (problem: string): void => {
    out.push(`${line.master}: ${problem}`);
  };
  if (facts.channels !== 1) say(`${String(facts.channels)} channels, mono was asked for`);
  if (facts.firstFrame < 0) say("silent");
  if (facts.clipped > 0) say(`${String(facts.clipped)} samples at full scale (clipping)`);
  if (facts.headMs < encode.minEdgeSilenceMs) say(`${facts.headMs.toFixed(0)} ms of silence before the first sound, ${String(encode.minEdgeSilenceMs)} were asked for`);
  if (facts.tailMs < encode.minEdgeSilenceMs) say(`${facts.tailMs.toFixed(0)} ms of silence after the last sound, ${String(encode.minEdgeSilenceMs)} were asked for`);
  // The guide gives the length of the speech; a master carries silence at both ends on top.
  if (facts.speechSeconds > line.secondsMax || facts.speechSeconds < line.secondsMin) {
    say(`the speech lasts ${facts.speechSeconds.toFixed(2)} s, the guide expects ${String(line.secondsMin)} to ${String(line.secondsMax)} s`);
  }
  const pauseMax = line.kind === "letter" ? encode.letterPauseMaxMs : encode.pauseMaxMs;
  if (facts.longestPauseMs > pauseMax) say(`a pause of ${facts.longestPauseMs.toFixed(0)} ms inside, the voice direction allows ${String(pauseMax)}`);
  return out;
}

export function checkVoice(input: VoiceCheckInput): VoiceCheck {
  const { root, voice, files, catalogues } = input;
  const sources = readVoiceSources(root);
  const errors: string[] = [...sources.errors];
  const warnings: string[] = [];
  const masters: MasterFacts[] = [];
  const waits = new Set(sources.lines.filter((line) => !line.recorded && !existsSync(join(root, line.master))));
  const lines = sources.lines.filter((line) => !waits.has(line));

  // Masters: one for each line, none besides, and each the file its render log describes.
  for (const folder of sources.folders) {
    const listed = new Set(sources.lines.filter((line) => line.master.startsWith(`${folder}/`)).map((line) => line.master));
    for (const name of masterFilesIn(root, folder)) {
      if (!listed.has(`${folder}/${name}`)) errors.push(`${folder}/${name}: a master that no list of lines names`);
    }
  }
  const logs = new Map<string, ReadonlyMap<string, string>>();
  const masterHash = new Map<VoiceSourceLine, string>();
  for (const line of lines) {
    const file = join(root, line.master);
    if (!existsSync(file)) {
      errors.push(`${line.master}: line "${line.id}" (${line.language}) has no master`);
      continue;
    }
    const bytes = new Uint8Array(readFileSync(file));
    const hash = sha256(bytes);
    masterHash.set(line, hash);
    const folder = line.master.slice(0, line.master.lastIndexOf("/"));
    if (!logs.has(folder)) logs.set(folder, renderLogHashes(root, folder));
    const logged = logs.get(folder)?.get(line.master.slice(folder.length + 1));
    if (logged === undefined) errors.push(`${line.master}: ${folder}/render-log.json gives no hash for it`);
    else if (logged !== hash) errors.push(`${line.master}: not the file ${folder}/render-log.json describes (the hash differs)`);
    if (!line.master.endsWith(".wav")) continue;
    try {
      const wav = readWav(bytes);
      const facts: MasterFacts = { line, channels: wav.channels, sampleRate: wav.sampleRate, bits: wav.bits, sha256: hash, ...measureWav(wav, voice.encode.silenceThresholdDb) };
      masters.push(facts);
      warnings.push(...masterWarnings(facts, voice.encode));
    } catch (error) {
      errors.push(`${line.master}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // Words: every line is a voiced line of the game, and says what the catalogue shows.
  for (const line of lines) {
    const def = voice.lines.find((known) => known.id === line.id);
    if (def === undefined) {
      errors.push(`${line.list}: line "${line.id}" is not in the table of voiced lines (packages/content/data/voice.json)`);
      continue;
    }
    if (line.event !== null && line.event !== def.moment) errors.push(`${line.list}: "${line.id}" belongs to the moment ${line.event} there and to ${def.moment} in packages/content/data/voice.json`);
    const beside = line.variantOf === null ? undefined : voice.lines.find((known) => known.id === line.variantOf);
    if (line.variantOf !== null && beside?.moment !== def.moment) errors.push(`${line.list}: "${line.id}" is a variant of "${line.variantOf}", which is no line of the moment ${def.moment}`);
    const shown = catalogues[line.language]?.[def.textKey];
    if (shown === undefined) errors.push(`${line.list}: the text key ${def.textKey} of "${line.id}" is not in the ${line.language} catalogue`);
    else if (shown !== line.text) errors.push(`${line.list}: the words of "${line.id}" differ from ${def.textKey} in the ${line.language} catalogue; what is spoken must be what is shown`);
  }
  for (const def of voice.lines) {
    for (const language of Object.keys(catalogues)) {
      if (catalogues[language]?.[def.textKey] === undefined) errors.push(`packages/content/data/voice.json: the text key ${def.textKey} of "${def.id}" is not in the ${language} catalogue`);
    }
  }

  // Shipped files: one for each line, made from this master, these words and these settings.
  const current = settingsHash(voice.encode);
  if (lines.length > 0 && files.settingsSha256 !== current) {
    errors.push(`${VOICE_FILES_JSON}: the shipped files were made with other encode settings than packages/content/data/voice.json gives now; run \`pnpm voice:encode\``);
  }
  for (const line of lines) {
    const entry = files.files.find((file) => file.line === line.id && file.language === line.language);
    if (entry === undefined) {
      errors.push(`${line.master}: line "${line.id}" (${line.language}) has no shipped file; run \`pnpm voice:encode\``);
      continue;
    }
    if (entry.file !== shippedPathOf(line.id, line.language)) errors.push(`${VOICE_FILES_JSON}: the file of "${line.id}" (${line.language}) must be ${shippedPathOf(line.id, line.language)}`);
    const hash = masterHash.get(line);
    if (hash !== undefined && (entry.master !== line.master || entry.masterSha256 !== hash)) {
      errors.push(`${SHIPPED_ROOT}/${entry.file}: made from another master than ${line.master} is now; run \`pnpm voice:encode\``);
    }
    if (entry.textSha256 !== sha256(line.text)) errors.push(`${SHIPPED_ROOT}/${entry.file}: the words of "${line.id}" changed after the file was made; the line needs a new recording`);
  }
  for (const entry of files.files) {
    if (!lines.some((line) => line.id === entry.line && line.language === entry.language)) {
      errors.push(`${VOICE_FILES_JSON}: "${entry.line}" (${entry.language}) is listed, and no list of lines names it`);
    }
    const file = join(root, SHIPPED_ROOT, entry.file);
    if (!existsSync(file)) {
      errors.push(`${SHIPPED_ROOT}/${entry.file}: listed and missing`);
      continue;
    }
    const bytes = new Uint8Array(readFileSync(file));
    if (bytes.length !== entry.bytes || sha256(bytes) !== entry.sha256) errors.push(`${SHIPPED_ROOT}/${entry.file}: not the file ${VOICE_FILES_JSON} describes (size or hash differs)`);
    if (tagBytes(bytes) > 0) errors.push(`${SHIPPED_ROOT}/${entry.file}: carries tags; a shipped recording says nothing beyond what its container needs`);
  }
  const known = new Set(files.files.map((entry) => entry.file));
  for (const file of shippedVoiceFiles(root)) {
    if (!known.has(file)) errors.push(`${SHIPPED_ROOT}/${file}: ships, and ${VOICE_FILES_JSON} does not list it`);
  }
  return { lines: lines.length, shipped: files.files.length, waiting: [...waits].map((line) => `${line.id} (${line.language})`), errors, warnings, masters };
}

export function formatVoiceCheck(check: VoiceCheck): string {
  const lines = [...check.waiting.map((line) => `WAIT ${line}: not recorded yet`), ...check.warnings.map((warning) => `WARN ${warning}`), ...check.errors.map((error) => `FAIL ${error}`)];
  lines.push(`voice check: ${String(check.lines)} lines, ${String(check.shipped)} shipped files, ${String(check.waiting.length)} waiting for a recording, ${String(check.warnings.length)} warnings, ${String(check.errors.length)} errors`);
  return lines.join("\n");
}
