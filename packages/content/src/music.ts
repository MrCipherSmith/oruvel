// The background music (D_music_moods): its tunables (data/music.json) and the list of the
// shipped files (data/music-files.json, written by `pnpm music:encode`). Sound only, so both
// are kept apart from ContentDb, like the voice: `dataVersion`, which saves and replays
// record, does not depend on them, and no rule of the simulation reads them.

import rawFiles from "../data/music-files.json";
import raw from "../data/music.json";
import { asArray, asId, asInt, asObject, ContentError, rejectUnknownKeys, requireNote, requireUniqueIds, type RawObject } from "./schema/validate";

/** What the music follows: the opening of a town (and the title), its everyday, and its troubles. */
export const MUSIC_MOODS = ["start", "routine", "trouble"] as const;
export type MusicMood = (typeof MUSIC_MOODS)[number];

/** How a master becomes a shipped file. Read by the encode step and by its check. */
export interface MusicEncodeDef {
  readonly loudnessLufs: number;
  readonly loudnessToleranceLu: number;
  readonly truePeakMaxDb: number;
  readonly encodedTruePeakMaxDb: number;
  readonly sampleRate: number;
  readonly bitrateKbps: number;
}

/** One piece: which part of its master is used, and how it ends. */
export interface MusicPieceDef {
  readonly id: string;
  /** Repository path of the master. */
  readonly master: string;
  readonly startMs: number;
  readonly endMs: number;
  /** Fades written into the shipped file. */
  readonly fadeInMs: number;
  readonly fadeOutMs: number;
  /**
   * How often the part is heard in one playing. Above 1 it is a true loop: the shipped file
   * then carries the first `wrapMs` once more after its end, so that a player can jump from
   * any place in that stretch back by one length of the part and nothing is heard of it.
   */
  readonly rounds: number;
  readonly wrapMs: number;
}

export interface MusicChoiceDef {
  readonly piece: string;
  readonly weight: number;
}

/** How the pieces are played. Real time, never game time. */
export interface MusicPlayDef {
  readonly defaultVolumePercent: number;
  readonly crossfadeMs: number;
  readonly softStartMs: number;
  readonly switchFadeMs: number;
  readonly hiddenFadeMs: number;
  readonly gapMinSeconds: number;
  readonly gapMaxSeconds: number;
  readonly repeatGapPercent: number;
  readonly gapCapSeconds: number;
  readonly maxInRow: number;
  readonly moodStaySeconds: number;
  readonly duckPercent: number;
  readonly duckMs: number;
  readonly unduckMs: number;
  readonly unduckDelayMs: number;
  readonly pausePercent: number;
  readonly pauseMs: number;
  readonly loadTimeoutMs: number;
  readonly retrySeconds: number;
}

/** When a town is in which mood. Days are game days. */
export interface MusicRuleDef {
  readonly startDays: number;
  readonly startResidents: number;
  readonly foodEnterTenths: number;
  readonly foodLeaveTenths: number;
  readonly foodHoldDays: number;
  readonly fireHoldDays: number;
  readonly leavingWindowDays: number;
  readonly leavingPercent: number;
  readonly leavingMinResidents: number;
  readonly leavingHoldDays: number;
  /** Month id of the calendar in which the year's flood is judged. */
  readonly floodMonth: string;
  readonly floodDryPlotsPercent: number;
  readonly floodMinPlots: number;
  readonly floodHoldDays: number;
  readonly debtHoldDays: number;
  readonly clearDays: number;
}

export interface MusicDef {
  readonly encode: MusicEncodeDef;
  readonly pieces: readonly MusicPieceDef[];
  /** For each mood its pieces; the first one opens the mood. */
  readonly moods: Readonly<Record<MusicMood, readonly MusicChoiceDef[]>>;
  readonly play: MusicPlayDef;
  readonly rule: MusicRuleDef;
}

type Ranges<T> = { readonly [K in keyof T]: readonly [min: number, max: number] };

const ENCODE: Ranges<MusicEncodeDef> = {
  loudnessLufs: [-40, -10], loudnessToleranceLu: [1, 6], truePeakMaxDb: [-12, 0], encodedTruePeakMaxDb: [-12, 0],
  sampleRate: [22050, 48000], bitrateKbps: [32, 320],
};
const PLAY: Ranges<MusicPlayDef> = {
  defaultVolumePercent: [0, 100], crossfadeMs: [0, 30000], softStartMs: [0, 30000], switchFadeMs: [0, 10000], hiddenFadeMs: [0, 5000],
  gapMinSeconds: [0, 600], gapMaxSeconds: [0, 600], repeatGapPercent: [100, 400], gapCapSeconds: [0, 1200], maxInRow: [1, 20],
  moodStaySeconds: [0, 600], duckPercent: [0, 100], duckMs: [0, 10000], unduckMs: [0, 20000], unduckDelayMs: [0, 10000],
  pausePercent: [0, 100], pauseMs: [0, 10000], loadTimeoutMs: [500, 120000], retrySeconds: [1, 3600],
};
const RULE: Ranges<Omit<MusicRuleDef, "floodMonth">> = {
  startDays: [0, 2400], startResidents: [1, 10000], foodEnterTenths: [0, 100], foodLeaveTenths: [0, 200], foodHoldDays: [0, 240],
  fireHoldDays: [0, 240], leavingWindowDays: [1, 480], leavingPercent: [1, 100], leavingMinResidents: [1, 1000], leavingHoldDays: [0, 240],
  floodDryPlotsPercent: [1, 100], floodMinPlots: [1, 100], floodHoldDays: [0, 240], debtHoldDays: [0, 480], clearDays: [0, 480],
};
const PIECE: Ranges<Omit<MusicPieceDef, "id" | "master">> = {
  startMs: [0, 600000], endMs: [1, 1200000], fadeInMs: [0, 30000], fadeOutMs: [0, 30000], rounds: [1, 10], wrapMs: [0, 30000],
};

function ints<T>(doc: RawObject, path: string, ranges: Ranges<T>, others: readonly string[] = []): T {
  const keys = Object.keys(ranges) as (keyof T & string)[];
  rejectUnknownKeys(doc, path, [...keys, ...others]);
  return Object.fromEntries(keys.map((key) => [key, asInt(doc[key], `${path}.${key}`, ranges[key][0], ranges[key][1])])) as T;
}

const MASTER = /^assets\/src\/music\/[a-z0-9_]+\.(ogg|mp3|wav|flac)$/;
const SHA256 = /^[0-9a-f]{64}$/;
const SHIPPED_PATH = /^music\/[a-z][a-z0-9_]*\.[0-9a-f]{10}\.m4a$/;

function asMatch(value: unknown, path: string, pattern: RegExp, what: string): string {
  if (typeof value !== "string" || !pattern.test(value)) throw new ContentError(path, `expected ${what}`);
  return value;
}

export function compileMusic(value: unknown): MusicDef {
  const path = "music";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "encode", "pieces", "moods", "play", "rule"]);
  const pieces = asArray(doc["pieces"], `${path}.pieces`, 1).map((entry, i): MusicPieceDef => {
    const at = `${path}.pieces[${String(i)}]`;
    const piece = asObject(entry, at);
    const numbers = ints(piece, at, PIECE, ["id", "master"]);
    if (numbers.endMs <= numbers.startMs) throw new ContentError(`${at}.endMs`, "the end lies before the start");
    if (numbers.fadeInMs + numbers.fadeOutMs > numbers.endMs - numbers.startMs) throw new ContentError(`${at}.fadeOutMs`, "the fades are longer than the piece");
    if (numbers.rounds > 1 !== numbers.wrapMs > 0) throw new ContentError(`${at}.wrapMs`, "a loop needs a wrap, and only a loop has one");
    if (numbers.rounds > 1 && numbers.fadeInMs + numbers.fadeOutMs > 0) throw new ContentError(`${at}.fadeInMs`, "a loop has no fades in its file: they would be heard in every round");
    return { id: asId(piece["id"], `${at}.id`), master: asMatch(piece["master"], `${at}.master`, MASTER, "a path such as \"assets/src/music/name.ogg\""), ...numbers };
  });
  requireUniqueIds(pieces.map((piece) => piece.id), `${path}.pieces`);
  const moodsDoc = asObject(doc["moods"], `${path}.moods`);
  rejectUnknownKeys(moodsDoc, `${path}.moods`, MUSIC_MOODS);
  const moodOf = (mood: MusicMood): MusicChoiceDef[] => {
    const at = `${path}.moods.${mood}`;
    const choices = asArray(moodsDoc[mood], at, 1).map((entry, i): MusicChoiceDef => {
      const choice = asObject(entry, `${at}[${String(i)}]`);
      rejectUnknownKeys(choice, `${at}[${String(i)}]`, ["piece", "weight"]);
      const id = asId(choice["piece"], `${at}[${String(i)}].piece`);
      if (!pieces.some((piece) => piece.id === id)) throw new ContentError(`${at}[${String(i)}].piece`, `unknown piece "${id}"`);
      return { piece: id, weight: asInt(choice["weight"], `${at}[${String(i)}].weight`, 1, 100) };
    });
    requireUniqueIds(choices.map((choice) => choice.piece), at);
    return choices;
  };
  const play = ints(asObject(doc["play"], `${path}.play`), `${path}.play`, PLAY);
  if (play.gapMinSeconds > play.gapMaxSeconds) throw new ContentError(`${path}.play.gapMinSeconds`, "the shortest silence is above the longest");
  if (play.gapMaxSeconds > play.gapCapSeconds) throw new ContentError(`${path}.play.gapCapSeconds`, "the cap is below the longest silence");
  const ruleDoc = asObject(doc["rule"], `${path}.rule`);
  const rule: MusicRuleDef = { ...ints(ruleDoc, `${path}.rule`, RULE, ["floodMonth"]), floodMonth: asId(ruleDoc["floodMonth"], `${path}.rule.floodMonth`) };
  if (rule.foodLeaveTenths < rule.foodEnterTenths) throw new ContentError(`${path}.rule.foodLeaveTenths`, "the food trouble would end before it began");
  return {
    encode: ints(asObject(doc["encode"], `${path}.encode`), `${path}.encode`, ENCODE),
    pieces, moods: { start: moodOf("start"), routine: moodOf("routine"), trouble: moodOf("trouble") }, play, rule,
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawMusic: unknown = raw;

export function loadMusic(): MusicDef {
  return compileMusic(raw);
}

/** One shipped piece. */
export interface MusicFile {
  readonly piece: string;
  /** Path below the site's root; its name carries the first ten digits of the file's own hash. */
  readonly file: string;
  /** Length of the shipped file in milliseconds, the wrap of a loop included. */
  readonly ms: number;
  readonly bytes: number;
  readonly sha256: string;
  readonly masterSha256: string;
  /** Integrated loudness and true peak of the decoded shipped file, in hundredths of LUFS and dB. */
  readonly loudnessCentiLufs: number;
  readonly truePeakCentiDb: number;
}

export interface MusicFilesDef {
  /** Hash of the `encode` and `pieces` sections the files were made with. */
  readonly settingsSha256: string;
  readonly encoder: string;
  readonly files: readonly MusicFile[];
}

export function compileMusicFiles(value: unknown): MusicFilesDef {
  const path = "music-files";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "schema", "settingsSha256", "encoder", "files"]);
  asInt(doc["schema"], `${path}.schema`, 1, 1);
  const files = asArray(doc["files"], `${path}.files`, 0).map((entry, i): MusicFile => {
    const at = `${path}.files[${String(i)}]`;
    const file = asObject(entry, at);
    rejectUnknownKeys(file, at, ["piece", "file", "ms", "bytes", "sha256", "masterSha256", "loudnessCentiLufs", "truePeakCentiDb"]);
    const found: MusicFile = {
      piece: asId(file["piece"], `${at}.piece`),
      file: asMatch(file["file"], `${at}.file`, SHIPPED_PATH, "a path such as \"music/name.0123456789.m4a\""),
      ms: asInt(file["ms"], `${at}.ms`, 1, 1200000),
      bytes: asInt(file["bytes"], `${at}.bytes`, 1, 25 * 1024 * 1024),
      sha256: asMatch(file["sha256"], `${at}.sha256`, SHA256, "a SHA-256 in hex"),
      masterSha256: asMatch(file["masterSha256"], `${at}.masterSha256`, SHA256, "a SHA-256 in hex"),
      loudnessCentiLufs: asInt(file["loudnessCentiLufs"], `${at}.loudnessCentiLufs`, -7000, 0),
      truePeakCentiDb: asInt(file["truePeakCentiDb"], `${at}.truePeakCentiDb`, -7000, 600),
    };
    if (found.file !== `music/${found.piece}.${found.sha256.slice(0, 10)}.m4a`) throw new ContentError(`${at}.file`, "the name does not carry the piece and the hash of the file");
    return found;
  });
  requireUniqueIds(files.map((file) => file.piece), `${path}.files`);
  const settingsSha256 = files.length === 0 && doc["settingsSha256"] === "" ? "" : asMatch(doc["settingsSha256"], `${path}.settingsSha256`, SHA256, "a SHA-256 in hex");
  if (typeof doc["encoder"] !== "string") throw new ContentError(`${path}.encoder`, "expected the encoder's name");
  return { settingsSha256, encoder: doc["encoder"], files };
}

/** Raw document of the shipped list; tests copy and alter it. */
export const rawMusicFiles: unknown = rawFiles;

export function loadMusicFiles(): MusicFilesDef {
  return compileMusicFiles(rawFiles);
}
