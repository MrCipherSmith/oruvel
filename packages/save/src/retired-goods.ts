// Goods that left the goods list (decision D_goods_own_chains, 24 December 2026) and what a
// save that still holds them loses.
//
// A save names its goods by id (`idTables.goods`), and the core maps them to today's list
// when it loads. An id the save only lists does no harm. An id the save USES (a stock cell
// of a store or of a larder) is refused by the core with `load.unknownContentId`, because
// the core cannot know what to do with the units. This file is the one place that knows:
// stock of a retired good is dropped, and the caller is told how many units of which good,
// so that it can say so. Nothing else of the document is touched and no rule runs here.
//
// What this does NOT cover, on purpose: a walker that was carrying a retired good at the
// moment of saving, a plot sown with one, and a mission goal counted in one. Neither
// retired good was ever a crop, had a producer or was named by a goal, so the only way such
// stock came into a save was the developer command that fills a store; a load carried at
// that moment stays refused, as before, with the id named in the failure text.
//
// A good is added to RETIRED_GOODS by the change that takes it out of the data, never
// removed from it, and an id that is not listed here stays an error: an unknown id in a
// save is damage or a newer build, not a retired good.
import type { ContentDb } from "@rc/content";
import type { SaveDoc } from "@rc/sim-core";

export const RETIRED_GOODS: readonly string[] = ["fowl", "jewellery"];

export interface DroppedStock {
  /** The id the save used. */
  readonly good: string;
  /** Units in all stores and larders together. */
  readonly units: number;
  /** How many buildings held some. */
  readonly places: number;
}

export interface WithoutRetiredGoods {
  /** The document to give to `loadSim`: the same object when nothing was dropped. */
  readonly doc: SaveDoc;
  /** One row per retired good that was held, in the order of the save's own goods table. */
  readonly dropped: readonly DroppedStock[];
}

/**
 * Takes the stock of retired goods out of a decoded save. A retired id that today's content
 * knows again is left alone. Never throws and never changes `doc`: a document whose stock
 * section is not what it should be is returned as it is, for `loadSim` to refuse.
 */
export function dropRetiredGoods(doc: SaveDoc, content: ContentDb): WithoutRetiredGoods {
  const unchanged: WithoutRetiredGoods = { doc, dropped: [] };
  const goods: unknown = doc.idTables?.goods;
  const stock = doc.stores?.stock;
  if (!Array.isArray(goods) || stock === undefined || stock === null) return unchanged;
  const { slots, columns, values } = stock;
  if (!(slots instanceof Int32Array) || !(columns instanceof Uint8Array) || !(values instanceof Uint16Array)) return unchanged;
  if (columns.length !== slots.length || values.length !== slots.length) return unchanged;

  const retired = new Uint8Array(goods.length);
  let any = false;
  for (let g = 0; g < goods.length; g++) {
    const id: unknown = goods[g];
    if (typeof id !== "string" || !RETIRED_GOODS.includes(id)) continue;
    let known = false;
    for (let k = 0; k < content.goods.length; k++) if (content.goods[k]?.id === id) known = true;
    if (known) continue;
    retired[g] = 1;
    any = true;
  }
  if (!any) return unchanged;

  const units = new Array<number>(goods.length).fill(0);
  const places = new Array<number>(goods.length).fill(0);
  let kept = 0;
  for (let i = 0; i < slots.length; i++) {
    const column = columns[i] as number;
    if (retired[column] === 1) {
      units[column] = (units[column] as number) + (values[i] as number);
      places[column] = (places[column] as number) + 1;
    } else {
      kept++;
    }
  }
  if (kept === slots.length) return unchanged;

  const next = { width: stock.width, slots: new Int32Array(kept), columns: new Uint8Array(kept), values: new Uint16Array(kept) };
  let at = 0;
  for (let i = 0; i < slots.length; i++) {
    if (retired[columns[i] as number] === 1) continue;
    next.slots[at] = slots[i] as number;
    next.columns[at] = columns[i] as number;
    next.values[at] = values[i] as number;
    at++;
  }
  const dropped: DroppedStock[] = [];
  for (let g = 0; g < goods.length; g++) {
    if ((places[g] as number) > 0) dropped.push({ good: goods[g] as string, units: units[g] as number, places: places[g] as number });
  }
  return { doc: { ...doc, stores: { ...doc.stores, stock: next } }, dropped };
}
