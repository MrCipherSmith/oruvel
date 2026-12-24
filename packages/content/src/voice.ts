// The voice (D_voice, D_voice_single): its tunables (data/voice.json) and the list of the
// shipped recordings (data/voice-files.json, written by `pnpm voice:encode`). Sound and its
// text only, so both are kept apart from ContentDb, like street life: `dataVersion`, which
// saves and replays record, does not depend on them.
//
// A line is known by its id from the story script ("m01.flood.coming"). A recording belongs
// to one line and one language. A language without recordings is not an error: its lines are
// shown and not spoken, and recordings can be added later without a change to any code.

import rawFiles from "../data/voice-files.json";
import raw from "../data/voice.json";
import { asArray, asEnum, asInt, asObject, asTextKey, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

/** How a master becomes a shipped file. Read by the encode step and by its check. */
export interface VoiceEncodeDef {
  readonly loudnessLufs: number;
  readonly loudnessToleranceLu: number;
  readonly truePeakMaxDb: number;
  readonly encodedTruePeakMaxDb: number;
  readonly silenceThresholdDb: number;
  readonly headPadMs: number;
  readonly tailPadMs: number;
  readonly fadeMs: number;
  readonly minEdgeSilenceMs: number;
  readonly sampleRate: number;
  readonly bitrateKbps: number;
  readonly pauseMaxMs: number;
  readonly letterPauseMaxMs: number;
}

/** How a line is spoken and shown. Real time, never game time. */
export interface VoicePlayDef {
  readonly defaultVolumePercent: number;
  /** Lines that may wait behind the one being spoken. */
  readonly queueLimit: number;
  readonly staleSeconds: number;
  readonly gapMs: number;
  readonly fadeOutMs: number;
  readonly loadTimeoutMs: number;
  readonly readMsPerChar: number;
  readonly readMinMs: number;
  readonly readMaxMs: number;
  readonly afterMs: number;
}

/** When the moments that need a number come. The moments themselves are shell code. */
export interface VoiceCuesDef {
  /** Full game years without a fire after which the herald speaks of it, and the day of the year (1 is the first) on which he does. */
  readonly fireFreeYears: number;
  readonly fireFreeDay: number;
  /** Game days without anything placed after which the town counts as idle. */
  readonly idleDays: number;
  /** Residents at which the letter about the first hundred comes. */
  readonly letterPopulation: number;
  /** How full a granary must be for the letter about much grain. */
  readonly letterGranaryPercent: number;
  /** Share of the debt limit at which the Council writes about the debt. */
  readonly letterDebtPercent: number;
}

/**
 * How often a moment may be spoken of, whichever of its lines is said: once in a mission,
 * once in a game year, or once in a stretch (the trigger itself says when a new one begins).
 */
export const VOICE_PERIODS = ["mission", "year", "stretch"] as const;
/** The order of lines that wait: a letter first, then a warning, then news. */
export const VOICE_RANKS = ["letter", "warning", "news"] as const;
/** Where the spoken words stand on screen: in the Council's letter, on the victory card, on the herald's strip. */
export const VOICE_PLACES = ["letter", "victory", "strip"] as const;

/**
 * What must be true of the town for a line's words to be true, where they are not always.
 * It asks for the deeds the Council pays for: "noOpenDeeds" none is left to do (or the town
 * has none), "noDeeds" the town has none at all.
 */
export const VOICE_CONDITIONS = ["noOpenDeeds", "noDeeds"] as const;
export type VoiceCondition = (typeof VOICE_CONDITIONS)[number];

/** A moment of the game that has words: every line that belongs to it shares its limit, rank and place. */
export interface VoiceMomentDef {
  readonly id: string;
  readonly per: (typeof VOICE_PERIODS)[number];
  readonly rank: (typeof VOICE_RANKS)[number];
  readonly place: (typeof VOICE_PLACES)[number];
}

/** One voiced line of the story script. */
export interface VoiceLineDef {
  /** The id of the script; recordings are named after it. Its first part says where it may be said: a mission's number, or "town" for every town. */
  readonly id: string;
  /** The moment it belongs to. */
  readonly moment: string;
  /** The catalogue key of the words that are spoken. */
  readonly textKey: string;
  /** Said only while this holds; null for words that are true in every town. */
  readonly when: VoiceCondition | null;
}

export interface VoiceDef {
  readonly encode: VoiceEncodeDef;
  readonly play: VoicePlayDef;
  readonly cues: VoiceCuesDef;
  readonly moments: readonly VoiceMomentDef[];
  readonly lines: readonly VoiceLineDef[];
}

const ENCODE_KEYS = [
  "loudnessLufs", "loudnessToleranceLu", "truePeakMaxDb", "encodedTruePeakMaxDb", "silenceThresholdDb", "headPadMs", "tailPadMs", "fadeMs",
  "minEdgeSilenceMs", "sampleRate", "bitrateKbps", "pauseMaxMs", "letterPauseMaxMs",
] as const;
const PLAY_KEYS = [
  "defaultVolumePercent", "queueLimit", "staleSeconds", "gapMs", "fadeOutMs", "loadTimeoutMs", "readMsPerChar", "readMinMs", "readMaxMs", "afterMs",
] as const;
const CUES_KEYS = ["fireFreeYears", "fireFreeDay", "idleDays", "letterPopulation", "letterGranaryPercent", "letterDebtPercent"] as const;

const LINE_ID = /^[a-z][a-z0-9]*(\.[a-z0-9]+)+$/;
const MOMENT_ID = /^[a-z]+(\.[a-z]+)*$/;
const LANGUAGE = /^[a-z]{2}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const SHIPPED_PATH = /^voice\/[a-z]{2}\/[a-z0-9.]+\.m4a$/;

function asMatch(value: unknown, path: string, pattern: RegExp, what: string): string {
  if (typeof value !== "string" || !pattern.test(value)) throw new ContentError(path, `expected ${what}`);
  return value;
}

export function compileVoice(value: unknown): VoiceDef {
  const path = "voice";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "encode", "play", "cues", "moments", "lines"]);
  const encode = asObject(doc["encode"], `${path}.encode`);
  rejectUnknownKeys(encode, `${path}.encode`, ENCODE_KEYS);
  const play = asObject(doc["play"], `${path}.play`);
  rejectUnknownKeys(play, `${path}.play`, PLAY_KEYS);
  const cues = asObject(doc["cues"], `${path}.cues`);
  rejectUnknownKeys(cues, `${path}.cues`, CUES_KEYS);
  const enc = (key: (typeof ENCODE_KEYS)[number], min: number, max: number): number => asInt(encode[key], `${path}.encode.${key}`, min, max);
  const pl = (key: (typeof PLAY_KEYS)[number], min: number, max: number): number => asInt(play[key], `${path}.play.${key}`, min, max);
  const cue = (key: (typeof CUES_KEYS)[number], min: number, max: number): number => asInt(cues[key], `${path}.cues.${key}`, min, max);
  const def: VoiceDef = {
    encode: {
      loudnessLufs: enc("loudnessLufs", -40, -10),
      loudnessToleranceLu: enc("loudnessToleranceLu", 1, 6),
      truePeakMaxDb: enc("truePeakMaxDb", -12, 0),
      encodedTruePeakMaxDb: enc("encodedTruePeakMaxDb", -12, 0),
      silenceThresholdDb: enc("silenceThresholdDb", -90, -20),
      headPadMs: enc("headPadMs", 0, 2000),
      tailPadMs: enc("tailPadMs", 0, 2000),
      fadeMs: enc("fadeMs", 0, 200),
      minEdgeSilenceMs: enc("minEdgeSilenceMs", 0, 5000),
      // What the target browsers' decoders take for AAC-LC without resampling surprises.
      sampleRate: enc("sampleRate", 22050, 48000),
      bitrateKbps: enc("bitrateKbps", 24, 256),
      pauseMaxMs: enc("pauseMaxMs", 0, 10000),
      letterPauseMaxMs: enc("letterPauseMaxMs", 0, 10000),
    },
    play: {
      defaultVolumePercent: pl("defaultVolumePercent", 0, 100),
      queueLimit: pl("queueLimit", 0, 20),
      staleSeconds: pl("staleSeconds", 1, 600),
      gapMs: pl("gapMs", 0, 10000),
      fadeOutMs: pl("fadeOutMs", 0, 5000),
      loadTimeoutMs: pl("loadTimeoutMs", 500, 60000),
      readMsPerChar: pl("readMsPerChar", 10, 500),
      readMinMs: pl("readMinMs", 500, 60000),
      readMaxMs: pl("readMaxMs", 500, 120000),
      afterMs: pl("afterMs", 0, 10000),
    },
    cues: {
      fireFreeYears: cue("fireFreeYears", 1, 100),
      fireFreeDay: cue("fireFreeDay", 1, 1000),
      idleDays: cue("idleDays", 1, 10000),
      letterPopulation: cue("letterPopulation", 1, 100000),
      letterGranaryPercent: cue("letterGranaryPercent", 1, 100),
      letterDebtPercent: cue("letterDebtPercent", 1, 100),
    },
    moments: asArray(doc["moments"], `${path}.moments`, 0).map((entry, i): VoiceMomentDef => {
      const at = `${path}.moments[${String(i)}]`;
      const moment = asObject(entry, at);
      rejectUnknownKeys(moment, at, ["id", "per", "rank", "place"]);
      return {
        id: asMatch(moment["id"], `${at}.id`, MOMENT_ID, "a moment such as \"flood.coming\""),
        per: asEnum(moment["per"], `${at}.per`, VOICE_PERIODS),
        rank: asEnum(moment["rank"], `${at}.rank`, VOICE_RANKS),
        place: asEnum(moment["place"], `${at}.place`, VOICE_PLACES),
      };
    }),
    lines: asArray(doc["lines"], `${path}.lines`, 0).map((entry, i): VoiceLineDef => {
      const at = `${path}.lines[${String(i)}]`;
      const line = asObject(entry, at);
      rejectUnknownKeys(line, at, ["id", "moment", "text", "when"]);
      return {
        id: asMatch(line["id"], `${at}.id`, LINE_ID, "a line id such as \"m01.flood.coming\""),
        moment: asMatch(line["moment"], `${at}.moment`, MOMENT_ID, "a moment such as \"flood.coming\""),
        textKey: asTextKey(line["text"], `${at}.text`),
        when: line["when"] === undefined ? null : asEnum(line["when"], `${at}.when`, VOICE_CONDITIONS),
      };
    }),
  };
  const moments = new Set<string>();
  for (const moment of def.moments) {
    if (moments.has(moment.id)) throw new ContentError(`${path}.moments`, `duplicate moment "${moment.id}"`);
    moments.add(moment.id);
  }
  const ids = new Set<string>();
  for (const line of def.lines) {
    if (ids.has(line.id)) throw new ContentError(`${path}.lines`, `duplicate line "${line.id}"`);
    if (!moments.has(line.moment)) throw new ContentError(`${path}.lines`, `"${line.id}" belongs to "${line.moment}", which is no moment of the table`);
    ids.add(line.id);
  }
  if (def.encode.fadeMs > def.encode.headPadMs || def.encode.fadeMs > def.encode.tailPadMs) {
    throw new ContentError(`${path}.encode.fadeMs`, "the fade must fit into the silence left at both ends");
  }
  if (def.play.readMinMs > def.play.readMaxMs) throw new ContentError(`${path}.play.readMinMs`, "the shortest reading time is above the longest");
  return def;
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawVoice: unknown = raw;

export function loadVoice(): VoiceDef {
  return compileVoice(raw);
}

/** One shipped recording. */
export interface VoiceFile {
  /** The line's id in the story script. */
  readonly line: string;
  readonly language: string;
  /** Path below the site's root, forward slashes. */
  readonly file: string;
  /** Length of the shipped file in milliseconds, silence at both ends included. */
  readonly ms: number;
  readonly bytes: number;
  readonly sha256: string;
  /** Repository path and hash of the master the file was made from, and the hash of the line's text then. */
  readonly master: string;
  readonly masterSha256: string;
  readonly textSha256: string;
  /** Integrated loudness and true peak of the decoded shipped file, in hundredths of LUFS and dB. */
  readonly loudnessCentiLufs: number;
  readonly truePeakCentiDb: number;
}

export interface VoiceFilesDef {
  /** Hash of the `encode` tunables the files were made with. */
  readonly settingsSha256: string;
  /** The encoder, as it names itself. */
  readonly encoder: string;
  readonly files: readonly VoiceFile[];
}

export function compileVoiceFiles(value: unknown): VoiceFilesDef {
  const path = "voice-files";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "schema", "settingsSha256", "encoder", "files"]);
  asInt(doc["schema"], `${path}.schema`, 1, 1);
  const seen = new Set<string>();
  const files = asArray(doc["files"], `${path}.files`, 0).map((entry, i): VoiceFile => {
    const at = `${path}.files[${String(i)}]`;
    const file = asObject(entry, at);
    rejectUnknownKeys(file, at, ["line", "language", "file", "ms", "bytes", "sha256", "master", "masterSha256", "textSha256", "loudnessCentiLufs", "truePeakCentiDb"]);
    const line = asMatch(file["line"], `${at}.line`, LINE_ID, "a line id such as \"m01.flood.coming\"");
    const language = asMatch(file["language"], `${at}.language`, LANGUAGE, "a two-letter language");
    if (seen.has(`${line} ${language}`)) throw new ContentError(at, `"${line}" is listed twice for "${language}"`);
    seen.add(`${line} ${language}`);
    if (typeof file["master"] !== "string" || file["master"] === "") throw new ContentError(`${at}.master`, "expected the master's path");
    return {
      line,
      language,
      file: asMatch(file["file"], `${at}.file`, SHIPPED_PATH, "a path such as \"voice/ru/m01.flood.coming.ru.m4a\""),
      ms: asInt(file["ms"], `${at}.ms`, 1, 600000),
      bytes: asInt(file["bytes"], `${at}.bytes`, 1, 25 * 1024 * 1024),
      sha256: asMatch(file["sha256"], `${at}.sha256`, SHA256, "a SHA-256 in hex"),
      master: file["master"],
      masterSha256: asMatch(file["masterSha256"], `${at}.masterSha256`, SHA256, "a SHA-256 in hex"),
      textSha256: asMatch(file["textSha256"], `${at}.textSha256`, SHA256, "a SHA-256 in hex"),
      loudnessCentiLufs: asInt(file["loudnessCentiLufs"], `${at}.loudnessCentiLufs`, -7000, 0),
      truePeakCentiDb: asInt(file["truePeakCentiDb"], `${at}.truePeakCentiDb`, -7000, 600),
    };
  });
  const settingsSha256 = files.length === 0 && doc["settingsSha256"] === "" ? "" : asMatch(doc["settingsSha256"], `${path}.settingsSha256`, SHA256, "a SHA-256 in hex");
  if (typeof doc["encoder"] !== "string") throw new ContentError(`${path}.encoder`, "expected the encoder's name");
  return { settingsSha256, encoder: doc["encoder"], files };
}

/** Raw document of the shipped list; tests copy and alter it. */
export const rawVoiceFiles: unknown = rawFiles;

export function loadVoiceFiles(): VoiceFilesDef {
  return compileVoiceFiles(rawFiles);
}

/** The recording of a line in a language, or null: the line is then shown and not spoken. */
export function voiceFileOf(files: VoiceFilesDef, line: string, language: string): VoiceFile | null {
  return files.files.find((file) => file.line === line && file.language === language) ?? null;
}
