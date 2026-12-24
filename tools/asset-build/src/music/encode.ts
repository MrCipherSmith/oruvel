// `pnpm music:encode`: the masters under `assets/src/music` become the files the game ships,
// the way the voice's do (`../voice/encode.ts`). A command of its own, since it needs ffmpeg:
// its results are committed, and `pnpm music:check` proves that they still belong together.
//
// For every piece of `packages/content/data/music.json`:
//   1. the part from `startMs` to `endMs` is cut out, by samples;
//   2. its loudness is measured (EBU R 128) and one fixed gain brings it to `loudnessLufs`,
//      held back where the true peak would pass `truePeakMaxDb`. No compressor, no limiter,
//      no equaliser;
//   3. the written fades are laid on, or, for a loop, its first `wrapMs` is set once more
//      after its end;
//   4. it is encoded as stereo AAC-LC in an `.m4a` file without tags (FR-AUD-06, AST-X6),
//      decoded again and measured. The file's name carries its own hash, so that a changed
//      piece is a new address and a cache never holds an old one under it.

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { MusicDef, MusicEncodeDef, MusicFile, MusicPieceDef } from "@rc/content";

import { ffmpegVersion, measureLoudness, type Loudness } from "../voice/encode.js";
import { SHIPPED_ROOT, sha256 } from "../voice/lines.js";
import { MUSIC_FILES_JSON, musicSettingsHash, shippedMusicFiles } from "./check.js";

const FFMPEG = process.env["FFMPEG"] ?? "ffmpeg";
const NOTE =
  "Written by `pnpm music:encode` (tools/asset-build/src/music/encode.ts); not edited by hand. One entry for each shipped piece of the background music: " +
  "the file below the site's root with its length, size and hash, the hash of the master it was made from, and the loudness (hundredths of LUFS) and true " +
  "peak (hundredths of dB) measured on the decoded shipped file. settingsSha256 is the hash of the sections 'encode' and 'pieces' of music.json the files " +
  "were made with. `pnpm music:check` compares all of it with the tree and needs no encoder. Not part of ContentDb and not in dataVersion.";

/** The gain in dB, to two places: to the target, and never so far that the true peak passes its limit. */
export function musicGain(measured: Loudness, encode: MusicEncodeDef): number {
  return Math.round(Math.min(encode.loudnessLufs - measured.lufs, encode.truePeakMaxDb - measured.truePeakDb) * 100) / 100;
}

/** The filters that cut the part out, and those that finish it. Times in samples, so that a loop closes exactly. */
export function pieceFilters(piece: MusicPieceDef, sampleRate: number, gainDb: number): { cut: string; whole: string } {
  const at = (ms: number): number => Math.round((ms * sampleRate) / 1000);
  const cut = `aresample=${String(sampleRate)},atrim=start_sample=${String(at(piece.startMs))}:end_sample=${String(at(piece.endMs))},asetpts=N/SR/TB`;
  const seconds = (ms: number): string => (ms / 1000).toFixed(3);
  const level = `${cut},volume=${gainDb.toFixed(2)}dB`;
  if (piece.rounds > 1) return { cut, whole: `${level},asplit[a][b];[b]atrim=end_sample=${String(at(piece.wrapMs))},asetpts=N/SR/TB[head];[a][head]concat=n=2:v=0:a=1` };
  const fades = [
    ...(piece.fadeInMs > 0 ? [`afade=t=in:st=0:d=${seconds(piece.fadeInMs)}`] : []),
    ...(piece.fadeOutMs > 0 ? [`afade=t=out:st=${seconds(piece.endMs - piece.startMs - piece.fadeOutMs)}:d=${seconds(piece.fadeOutMs)}`] : []),
  ];
  return { cut, whole: [level, ...fades].join(",") };
}

export interface MusicEncodeReport {
  readonly lines: readonly string[];
  readonly problems: readonly string[];
}

export function encodeMusic(root: string, music: MusicDef): MusicEncodeReport {
  const version = ffmpegVersion();
  if (version === null) throw new Error("ffmpeg was not found; this step needs it (set FFMPEG to its path)");
  const { encode } = music;
  const scratch = mkdtempSync(join(tmpdir(), "music-encode-"));
  const lines: string[] = [];
  const problems: string[] = [];
  const files: MusicFile[] = [];
  mkdirSync(join(root, SHIPPED_ROOT, "music"), { recursive: true });
  try {
    for (const piece of music.pieces) {
      const master = join(root, piece.master);
      const before = measureLoudness(master, [pieceFilters(piece, encode.sampleRate, 0).cut]);
      const gain = musicGain(before, encode);
      const made = join(scratch, `${piece.id}.m4a`);
      execFileSync(FFMPEG, [
        "-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-i", master, "-filter_complex", `[0:a:0]${pieceFilters(piece, encode.sampleRate, gain).whole}[out]`,
        "-map", "[out]", "-map_metadata", "-1", "-c:a", "aac", "-profile:a", "aac_low", "-b:a", `${String(encode.bitrateKbps)}k`, "-ac", "2", "-ar", String(encode.sampleRate),
        "-fflags", "+bitexact", "-flags:a", "+bitexact", "-movflags", "+faststart", "-f", "ipod", made,
      ], { stdio: ["ignore", "ignore", "inherit"] });
      const after = measureLoudness(made);
      const bytes = new Uint8Array(readFileSync(made));
      const hash = sha256(bytes);
      const file = `music/${piece.id}.${hash.slice(0, 10)}.m4a`;
      copyFileSync(made, join(root, SHIPPED_ROOT, file));
      if (Math.abs(after.lufs - encode.loudnessLufs) > encode.loudnessToleranceLu) problems.push(`${file}: ${after.lufs.toFixed(1)} LUFS, too far from ${String(encode.loudnessLufs)}`);
      if (after.truePeakDb > encode.encodedTruePeakMaxDb) problems.push(`${file}: true peak ${after.truePeakDb.toFixed(1)} dB, above ${String(encode.encodedTruePeakMaxDb)}`);
      const ms = piece.endMs - piece.startMs + piece.wrapMs;
      files.push({
        piece: piece.id, file, ms, bytes: bytes.length, sha256: hash, masterSha256: sha256(new Uint8Array(readFileSync(master))),
        loudnessCentiLufs: Math.round(after.lufs * 100), truePeakCentiDb: Math.round(after.truePeakDb * 100),
      });
      lines.push(`${file}  ${(ms / 1000).toFixed(1)} s  ${before.lufs.toFixed(1)} LUFS ${before.truePeakDb.toFixed(1)} dB, gain ${gain.toFixed(2)} dB -> ${after.lufs.toFixed(1)} LUFS ${after.truePeakDb.toFixed(1)} dB  ${String(bytes.length)} bytes`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  const kept = new Set(files.map((file) => file.file));
  for (const file of shippedMusicFiles(root)) {
    if (kept.has(file)) continue;
    rmSync(join(root, SHIPPED_ROOT, file));
    lines.push(`removed ${file}: no piece owns it`);
  }
  const doc = { _note: NOTE, schema: 1, settingsSha256: musicSettingsHash(music), encoder: `ffmpeg ${version}, native AAC-LC encoder`, files };
  writeFileSync(join(root, MUSIC_FILES_JSON), `${JSON.stringify(doc, null, 2)}\n`);
  return { lines, problems };
}
