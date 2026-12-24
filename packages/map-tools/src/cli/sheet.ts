// The contact sheet of a batch of map candidates: every preview with its rank, seed, score
// and verdict, best first, so that the person who picks the map sees them side by side.
import { slotIndex, slotSrgb } from "@rc/asset-kit";
import type { PreviewImage } from "../preview";
import type { ScoreSheet } from "../score";
import { drawText, textHeight, textWidth } from "./font";

export interface SheetEntry {
  readonly sheet: ScoreSheet;
  readonly preview: PreviewImage;
}

const MARGIN = 12;
const TEXT_SIZE = 2;
const LINE_GAP = 4;
const LABEL_LINES = 4;

export function renderContactSheet(title: string, entries: readonly SheetEntry[], columns: number): PreviewImage {
  const cellWidth = entries.reduce((most, e) => Math.max(most, e.preview.width), 0);
  const cellPicture = entries.reduce((most, e) => Math.max(most, e.preview.height), 0);
  const line = textHeight(TEXT_SIZE) + LINE_GAP;
  const cellHeight = cellPicture + LABEL_LINES * line + LINE_GAP;
  const rows = Math.ceil(entries.length / columns);
  const header = textHeight(TEXT_SIZE + 1) + 2 * MARGIN;
  const width = MARGIN + columns * (cellWidth + MARGIN);
  const height = header + rows * (cellHeight + MARGIN);
  const rgba = new Uint8Array(width * height * 4);
  const paper = slotSrgb(slotIndex("lime_wash"));
  const ink = slotSrgb(slotIndex("opening_dark"));
  const good = slotSrgb(slotIndex("palm_green_dark"));
  const bad = slotSrgb(slotIndex("accent_madder"));
  for (let o = 0; o < rgba.length; o += 4) {
    rgba[o] = paper[0];
    rgba[o + 1] = paper[1];
    rgba[o + 2] = paper[2];
    rgba[o + 3] = 255;
  }
  drawText(rgba, width, height, MARGIN, MARGIN, title, TEXT_SIZE + 1, ink);
  entries.forEach((entry, n) => {
    const left = MARGIN + (n % columns) * (cellWidth + MARGIN);
    const top = header + Math.floor(n / columns) * (cellHeight + MARGIN);
    const { preview, sheet } = entry;
    for (let y = 0; y < preview.height; y++) {
      const from = y * preview.width * 4;
      rgba.set(preview.rgba.subarray(from, from + preview.width * 4), ((top + y) * width + left) * 4);
    }
    const m = sheet.measures;
    const p = sheet.parts;
    const lines: { text: string; colour: readonly [number, number, number] }[] = [
      { text: `#${String(n + 1)} SEED ${String(sheet.seed)}  SCORE ${String(sheet.total)}  ${sheet.valid ? "VALID" : "FAILED"}`, colour: sheet.valid ? good : bad },
      { text: `PLAIN ${String(m.floodplainTiles)}  LAND ${String(m.largestBuildable)}  HASH ${sheet.hash}`, colour: ink },
      { text: `BANDS ${m.bandTiles.join(" ")}`, colour: ink },
      sheet.valid
        ? { text: `PLAIN ${String(p.plain)} GENTLE ${String(p.gentle)} OPEN ${String(p.open)} BEND ${String(p.meander)} START ${String(p.start)}`, colour: ink }
        : { text: sheet.problems.map((problem) => problem.code.replace("map.", "")).join(" "), colour: bad },
    ];
    // A label never runs into the next cell: what does not fit is cut.
    const room = Math.floor(cellWidth / textWidth("0", TEXT_SIZE));
    lines.forEach((entryLine, row) => {
      drawText(rgba, width, height, left, top + cellPicture + LINE_GAP + row * line, entryLine.text.slice(0, room), TEXT_SIZE, entryLine.colour);
    });
  });
  return { width, height, rgba };
}
