// The sign of a goal: what it counts, without words. A goal about one good shows that good's
// own picture from the game's kit; every other kind has a drawn sign of the same family as the
// dock's. The words stand beside it in the tip, in the note and for a screen reader.

import type { GoalKind } from "@rc/sim-core";
import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";

import type { GoalSample } from "../bridge";
import { CategoryGlyph, OneKnotGlyph, PersonGlyph, RingsGlyph, TiedCordGlyph } from "./glyphs";
import { PennantGlyph } from "./guidanceGlyphs";
import styles from "./GoalPills.module.css";
import { CrownGlyph } from "./townGlyphs";

/** The picture says nothing to a screen reader: the goal's button has the words. */
const NO_WORDS = "";

/** One sign per kind of goal the core knows; a new kind without a sign does not compile. */
export const GOAL_SIGNS: Readonly<Record<GoalKind | "strand", () => ComponentChildren>> = {
  population: PersonGlyph,
  // A jar, as on the dock's stores: any food, or a good without a picture.
  stock: () => <CategoryGlyph category="stores_trade" />,
  housing_tier: () => <CategoryGlyph category="homes" />,
  funds: RingsGlyph,
  promises_kept: TiedCordGlyph,
  // A goal about the crown (mission 2); the core names the kind once its rule stands.
  strand: CrownGlyph,
  // One knot of it by name.
  knot: OneKnotGlyph,
  // A great work, as on the dock's works.
  monument: () => <CategoryGlyph category="works" />,
};

export function GoalIcon({ goal }: { readonly goal: Pick<GoalSample, "kind" | "picture"> }) {
  const picture = goal.picture ?? null;
  // A picture that does not come (an offline start before it was kept) gives way to the sign.
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [picture]);
  const Sign = goal.kind === undefined ? PennantGlyph : GOAL_SIGNS[goal.kind];
  const drawn = picture === null || failed;
  return (
    <span class={styles.icon} data-icon={drawn ? (goal.kind ?? "other") : "picture"} aria-hidden="true">
      {drawn ? <Sign /> : <img class={styles.picture} src={picture} alt={NO_WORDS} draggable={false} onError={() => setFailed(true)} />}
    </span>
  );
}
