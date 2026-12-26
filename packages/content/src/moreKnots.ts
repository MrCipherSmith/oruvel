// Knots a mission's set takes on (keepersSet.ts, hillsSet.ts): each hangs last on the strand it names.
export interface Strands { readonly strands: readonly { readonly id: string; readonly knots: readonly unknown[] }[] }
export interface MoreKnots { readonly knots: readonly { readonly strand: string; readonly id: string; readonly nameKey: string; readonly condition: unknown }[] }

export const withKnots = (raw: Strands, more: MoreKnots): Strands => ({
  ...raw,
  strands: raw.strands.map((strand) => ({ ...strand, knots: [...strand.knots, ...more.knots.filter((knot) => knot.strand === strand.id).map(({ id, nameKey, condition }) => ({ id, nameKey, condition }))] })),
});
