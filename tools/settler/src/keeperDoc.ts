// Small changes to a town's save document, for scenes and scenarios that need a year of the Keepers which nobody would play by
// accident: a row's numbers and what lies in a building. The document is loaded again afterwards, and the core checks it as any save.
import type { SaveDoc } from "@rc/sim-core";

export function setNumber(saved: SaveDoc["systems"]["keepers"], name: string, value: number, row = 0): void {
  const at = saved.names.indexOf(name);
  if (at < 0) throw new Error(`no number ${name}`);
  (saved.rows[row]?.numbers as Int32Array)[at] = value;
}
/** Puts so many units of a good into a building and nothing else. */
export function setStock({ stores: { stock: cells } }: SaveDoc, slot: number, good: number, units: number): void {
  const rows = Array.from(cells.slots, (at, i) => [at, cells.columns[i] as number, cells.values[i] as number]).filter(([at]) => at !== slot);
  if (units > 0) rows.push([slot, good, units]);
  rows.sort((a, b) => (a[0] as number) - (b[0] as number) || (a[1] as number) - (b[1] as number));
  cells.slots = Int32Array.from(rows, (row) => row[0] as number);
  cells.columns = Uint8Array.from(rows, (row) => row[1] as number);
  cells.values = Uint16Array.from(rows, (row) => row[2] as number);
}
