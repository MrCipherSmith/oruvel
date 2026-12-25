// What the view remembers of troubles that are over, or that began a moment ago. The state of the
// simulation says which building burns and for how many days yet, and which one is rubble; when
// a fire began, where it leapt from, when a building burnt down, was put out or was given
// up is only said once, by an event. The memory keeps those until they stop mattering.
//
// It is picture only and is not saved: after a load ruins are cold, a building that was put out
// is clean and a house that was given up is a free lot. Pure, no engine type.

import type { TroubleLookDef } from "@rc/content";

export interface Leap { readonly from: number; readonly to: number; readonly tick: number }
export interface PutOut { readonly tick: number; /** Soot when the warden came, 0 to 1. */ readonly soot: number }

export interface TroubleEvent { readonly kind: string }

export class TroubleMemory {
  /** Building id to tick. */
  readonly started = new Map<number, number>();
  readonly burnt = new Map<number, number>();
  /** Buildings that fell in from wear: dust and no smoke. */
  readonly fallen = new Map<number, number>();
  readonly closed = new Map<number, number>();
  readonly putOut = new Map<number, PutOut>();
  leaps: readonly Leap[] = [];

  constructor(private readonly look: TroubleLookDef, private readonly ticksPerDay: number) {}

  /** Takes what a step reported; `sootOf` is how sooty a building was drawn last. */
  note(events: readonly TroubleEvent[], tick: number, sootOf: (id: number) => number): void {
    for (const event of events) {
      const fields = event as unknown as Readonly<Record<string, unknown>>;
      const id = typeof fields["id"] === "number" ? fields["id"] : -1;
      switch (event.kind) {
        case "fireStarted": {
          const from = typeof fields["spreadFrom"] === "number" ? fields["spreadFrom"] : -1;
          this.started.set(id, tick);
          this.putOut.delete(id);
          if (from >= 0) this.leaps = [...this.leaps, { from, to: id, tick }];
          break;
        }
        case "fireOut":
          this.putOut.set(id, { tick, soot: sootOf(id) });
          this.started.delete(id);
          break;
        case "buildingBurnt":
          this.burnt.set(id, tick);
          this.started.delete(typeof fields["previous"] === "number" ? fields["previous"] : id);
          break;
        case "buildingCollapsed":
          this.fallen.set(id, tick);
          break;
        case "houseAbandoned":
          this.closed.set(id, tick);
          break;
        case "buildingRebuilt":
          this.burnt.delete(id);
          this.fallen.delete(id);
          break;
        case "buildingRemoved":
          this.burnt.delete(id);
          this.fallen.delete(id);
          this.closed.delete(id);
          this.putOut.delete(id);
          break;
        default:
          break;
      }
    }
  }

  /** Lets go of what is over: called once a day. */
  forget(tick: number): void {
    const { look, ticksPerDay } = this;
    const drop = (map: Map<number, unknown>, tickOf: (id: number) => number, ticks: number): void => {
      for (const id of [...map.keys()]) if (tick - tickOf(id) >= ticks) map.delete(id);
    };
    drop(this.burnt, (id) => this.burnt.get(id) ?? 0, Math.max(look.rubble.smokeDays * ticksPerDay, look.fall.ticks) + look.smoke.lifeTicks);
    drop(this.fallen, (id) => this.fallen.get(id) ?? 0, look.fall.ticks);
    drop(this.putOut, (id) => this.putOut.get(id)?.tick ?? 0, Math.max(look.putOut.sootDays * ticksPerDay, look.putOut.steamTicks) + look.smoke.lifeTicks);
    drop(this.closed, (id) => this.closed.get(id) ?? 0, look.home.closedDays * ticksPerDay);
    // The first day of a fire: the still form shows the leap for as long.
    this.leaps = this.leaps.filter((leap) => tick - leap.tick < Math.max(look.leap.ticks * 2, ticksPerDay));
  }

  clear(): void {
    for (const map of [this.started, this.burnt, this.fallen, this.closed, this.putOut]) map.clear();
    this.leaps = [];
  }
}
