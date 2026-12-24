// One map on one sheet: the top-down preview with its entry and exit named on the picture,
// a legend of every colour and mark, tile counts and a scale bar. For the record of a
// frozen map (docs/) and for anyone who has to read a preview without the code beside it.
import { slotIndex, slotSrgb } from "@rc/asset-kit";
import type { MapData, MapPoint } from "../model";
import { previewLegend, renderPreview } from "../preview";
import type { PreviewImage, PreviewLegendEntry } from "../preview";
import { drawText, textHeight, textWidth } from "./font";

type Rgb = readonly [number, number, number];

const MARGIN = 16;
const TITLE_SIZE = 3;
const TEXT_SIZE = 2;
const SWATCH = 16;
const ROW = 24;
const BAR_TILES = 10;

/** Draws the sheet. `hash` is the map's content hash; `scale` is pixels per tile (4 or more). */
export function renderMapSheet(map: MapData, hash: string, scale: number): PreviewImage {
  const picture = renderPreview(map, scale);
  const legend = previewLegend(map);
  const paper = slotSrgb(slotIndex("lime_wash"));
  const ink = slotSrgb(slotIndex("opening_dark"));
  const title = `MAP ${map.id}  SEED ${String(map.seed)}  HASH ${hash}`;
  const made = map.generator === null ? "MADE BY HAND" : `GENERATOR ${String(map.generator.version)}`;
  const subtitle = `${String(map.width)}X${String(map.height)} TILES  ${String(scale)} PX PER TILE  NORTH IS UP  ${made}`;
  const labels = legend.map((entry) => (entry.tiles < 0 ? entry.label : `${entry.label}  ${String(entry.tiles)}`));
  const legendWidth = SWATCH + 8 + Math.max(textWidth(`${String(BAR_TILES)} TILES`, TEXT_SIZE), ...labels.map((label) => textWidth(label, TEXT_SIZE)));
  const header = MARGIN + textHeight(TITLE_SIZE) + 8 + textHeight(TEXT_SIZE) + MARGIN;
  const legendHeight = textHeight(TEXT_SIZE) + 12 + legend.length * ROW + 16 + 8 + textHeight(TEXT_SIZE);
  const width = Math.max(MARGIN + picture.width + MARGIN + legendWidth + MARGIN, MARGIN + textWidth(subtitle, TEXT_SIZE) + MARGIN);
  const height = header + Math.max(picture.height, legendHeight) + MARGIN;
  const rgba = new Uint8Array(width * height * 4);

  const fill = (x: number, y: number, w: number, h: number, c: Rgb): void => {
    for (let py = Math.max(0, y); py < Math.min(height, y + h); py++) {
      for (let px = Math.max(0, x); px < Math.min(width, x + w); px++) {
        const o = (py * width + px) * 4;
        rgba[o] = c[0];
        rgba[o + 1] = c[1];
        rgba[o + 2] = c[2];
        rgba[o + 3] = 255;
      }
    }
  };
  const text = (x: number, y: number, value: string, size: number, c: Rgb): void => {
    drawText(rgba, width, height, x, y, value, size, c);
  };

  fill(0, 0, width, height, paper);
  text(MARGIN, MARGIN, title, TITLE_SIZE, ink);
  text(MARGIN, MARGIN + textHeight(TITLE_SIZE) + 8, subtitle, TEXT_SIZE, ink);

  // The picture in a one-pixel frame.
  const left = MARGIN;
  const top = header;
  fill(left - 1, top - 1, picture.width + 2, picture.height + 2, ink);
  for (let y = 0; y < picture.height; y++) {
    const from = y * picture.width * 4;
    rgba.set(picture.rgba.subarray(from, from + picture.width * 4), ((top + y) * width + left) * 4);
  }

  // Entry and exit by name, on a plate beside their marks and always inside the picture.
  const plate = (at: MapPoint, name: string): void => {
    const w = textWidth(name, TEXT_SIZE) + 6;
    const h = textHeight(TEXT_SIZE) + 8;
    let x = (at.x + 2) * scale + 6;
    if (x + w > picture.width - 2) x = (at.x - 1) * scale - 6 - w;
    const y = Math.max(2, Math.min(picture.height - h - 2, at.y * scale + (scale >> 1) - (h >> 1)));
    fill(left + x - 1, top + y - 1, w + 2, h + 2, ink);
    fill(left + x, top + y, w, h, paper);
    text(left + x + 4, top + y + 4, name, TEXT_SIZE, ink);
  };
  plate(map.entry, "ENTRY");
  plate(map.exit, "EXIT");

  // The legend: a swatch drawn the way the picture draws the thing, twice the size of a tile at scale 8.
  const lx = MARGIN + picture.width + MARGIN;
  let ly = header;
  text(lx, ly, "LEGEND  (TILES)", TEXT_SIZE, ink);
  ly += textHeight(TEXT_SIZE) + 12;
  const swatch = (entry: PreviewLegendEntry, x: number, y: number): void => {
    fill(x - 1, y - 1, SWATCH + 2, SWATCH + 2, ink);
    const on = entry.on ?? entry.colour;
    switch (entry.mark) {
      case "spot":
        fill(x, y, SWATCH, SWATCH, on);
        fill(x + 2, y + 2, SWATCH - 4, SWATCH - 4, entry.colour);
        break;
      case "dot":
        fill(x, y, SWATCH, SWATCH, on);
        fill(x + 6, y + 6, SWATCH - 12, SWATCH - 12, entry.colour);
        break;
      case "frame":
        fill(x, y, SWATCH, SWATCH, entry.colour);
        fill(x + 3, y + 3, SWATCH - 6, SWATCH - 6, on);
        break;
      case "entry":
        fill(x, y, SWATCH, SWATCH, entry.colour);
        fill(x + 5, y + 5, SWATCH - 10, SWATCH - 10, on);
        break;
      default:
        fill(x, y, SWATCH, SWATCH, entry.colour);
    }
  };
  legend.forEach((entry, n) => {
    swatch(entry, lx, ly);
    text(lx + SWATCH + 8, ly + ((SWATCH - textHeight(TEXT_SIZE)) >> 1), labels[n] ?? "", TEXT_SIZE, ink);
    ly += ROW;
  });

  // Scale bar.
  ly += 16;
  const bar = BAR_TILES * scale;
  fill(lx, ly + 3, bar, 2, ink);
  fill(lx, ly, 2, 8, ink);
  fill(lx + bar - 2, ly, 2, 8, ink);
  text(lx + bar + 8, ly - 1, `${String(BAR_TILES)} TILES`, TEXT_SIZE, ink);
  return { width, height, rgba };
}
