// Keeps the palette table of docs/style-guide.md in step with the palette file. The guide shows
// the colours for readers; the palette file stays the only source (AST-M4).

import { resolve } from "node:path";
import { PALETTE } from "@rc/asset-kit";
import { REPO_ROOT } from "./paths.js";

export const STYLE_GUIDE = resolve(REPO_ROOT, "docs/style-guide.md");

const BEGIN = "<!-- palette-table:begin (generated: pnpm --filter @rc/asset-build palette-table) -->";
const END = "<!-- palette-table:end -->";

export function paletteTableMarkdown(): string {
  const rows = PALETTE.map((slot, i) => `| ${i} | \`${slot.name}\` | \`${slot.hex}\` | ${slot.group} | ${slot.use} |`);
  return ["| # | Slot | sRGB | Group | Use |", "|---|---|---|---|---|", ...rows].join("\n");
}

/** The guide's text with the table between the markers replaced by the current palette. */
export function withPaletteTable(markdown: string): string {
  const start = markdown.indexOf(BEGIN);
  const end = markdown.indexOf(END);
  if (start === -1 || end === -1 || end < start) throw new Error("docs/style-guide.md: palette table markers not found");
  return `${markdown.slice(0, start + BEGIN.length)}\n${paletteTableMarkdown()}\n${markdown.slice(end)}`;
}
