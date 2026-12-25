// A count as this valley keeps it: a cord with a knot at the value (D_clay_and_knots). Every measure
// of the interface that says "so much of so much" is one of these: supplies, health, goals, hands.
// The figures always stand beside it in digits, so it says nothing to a screen reader.
//
// `tone`: "plain" is an undyed cord; "met" is dyed green, all that was asked is there; "lacks" is
// orange and its knot is loose, an open loop: the shape says it as well as the colour.

import styles from "./Cord.module.css";

export type CordTone = "plain" | "met" | "lacks";

/** `share` in percent, from 0 to 100. Nothing there: the cord is bare, no knot was tied yet. */
export function Cord({ share, tone = "plain", size = "long" }: { readonly share: number; readonly tone?: CordTone; readonly size?: "long" | "short" }) {
  return (
    <span class={styles.cord} data-size={size} aria-hidden="true">
      {share <= 0 ? null : <span class={styles.run} data-tone={tone} style={{ "--rc-share": String(Math.min(100, share) / 100) }} />}
    </span>
  );
}
