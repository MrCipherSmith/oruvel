// What a house shows about the bread and water in it (FR-HOUS-08), seen from the street
// (docs/style-guide.md, "Signs of want"), and about somebody who is ill there. Pure: from the simulation's facts to the things that stand
// in the yard and at the gate.

import type { TroubleLookDef } from "@rc/content";

export interface HomeFacts {
  readonly residents: number;
  readonly arriving: number;
  /** Index of the housing tier. */
  readonly tier: number;
  readonly burns: boolean;
  /** Food in the larder; water from a source in reach. */
  readonly fed: boolean;
  readonly watered: boolean;
  /** It was given up a few days ago (`TroubleMemory.closed`). */
  readonly closed: boolean;
  /** Somebody in it is ill (mission 2; D_m2_risks). */
  readonly sick?: boolean;
}

export interface HomeLook {
  readonly hearth: "lit" | "cold" | null;
  readonly jars: "full" | "dry" | null;
  /** Poles across the gate: nobody lives here any more. */
  readonly barred: boolean;
  /** A bed in the shade of a cloth stands in the yard: somebody is ill. */
  readonly bed: boolean;
  /** Dust on roof and yard, percent. */
  readonly dust: number;
}

const NOTHING: HomeLook = { hearth: null, jars: null, barred: false, bed: false, dust: 0 };

/** Whether nobody lives in a house that still stands: it was given up a while ago, or is of a higher tier than a bare lot. */
export function standsEmpty(facts: Pick<HomeFacts, "residents" | "arriving" | "tier" | "closed">): boolean {
  return facts.residents === 0 && (facts.tier > 0 || (facts.closed && facts.arriving === 0));
}

export function homeLook(facts: HomeFacts, look: TroubleLookDef): HomeLook {
  if (facts.burns) return NOTHING;
  if (facts.residents === 0) return standsEmpty(facts) ? { hearth: "cold", jars: null, barred: true, bed: false, dust: look.home.dustEmpty } : NOTHING;
  return {
    hearth: facts.fed ? "lit" : "cold",
    jars: facts.watered ? "full" : "dry",
    barred: false,
    bed: facts.sick === true,
    // Nobody sweeps with an empty stomach; without water as well the family will soon go (housing.abandonMonths).
    dust: facts.fed ? 0 : facts.watered ? look.home.dustHungry : look.home.dustWanting,
  };
}
