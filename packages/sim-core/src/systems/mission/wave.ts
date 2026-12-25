// Families who come together, once in a mission (docs/planning/campaign-mechanics.md 6.2, "Ten
// families"; decision D_m2_streets_and_crown).
//
// "wave.families" runs on the first tick of a month. When a month ended with `waveAtResidents`
// people in the town it announces them: so many families, on the first day of the month that
// begins `waveLeadMonths` months later. On that day they set out, over the month's ceiling and
// whatever the mood, but only as many as find a free place; for the others there is no room and
// they do not come later. They walk in as any family does, one a day, before the month's own.
//
// NEVER WITHOUT THE NOTICE. The day is kept in the state and lies at least a month ahead; nothing
// but an announcement sets it. No trouble is announced to: while the town hungers or thirsts
// families stay away as always (systems/mission/trouble.ts), so the notice waits for a better
// month, and families who were announced find no welcome and turn back.
import type { MissionDef } from "@rc/content";
import { SimLoadError } from "../../kernel/errors";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { emptyCensus, takeCensus } from "../city/census";
import { dayOfTick } from "../city/rules";
import { foundersWait, placesForFamilies } from "../housing/migration";
import { MISSION_LOST, MISSION_MOVED_ON } from "./mission";
import { newcomersStayAway } from "./trouble";

export const WAVE_WAITING = 0;
export const WAVE_ANNOUNCED = 1;
export const WAVE_OVER = 2;

export interface WaveStart { families: number; atResidents: number; leadMonths: number }

/** The wave of a mission as the state keeps it; no families where it has none or is not held to a purse. */
export function readFamilyWave(mission: MissionDef): WaveStart {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly familyWave?: unknown };
  const given = spec.familyWave as Record<string, unknown> | null | undefined;
  if (given === undefined || given === null || typeof spec.startFunds !== "number") return { families: 0, atResidents: 0, leadMonths: 0 };
  const whole = (name: string): number => {
    const value = given[name];
    if (typeof value !== "number" || (value | 0) !== value || value < 1) throw new SimLoadError("load.badShape", "mission familyWave");
    return value;
  };
  return { families: whole("families"), atResidents: whole("atResidents"), leadMonths: whole("leadMonths") };
}

const census = emptyCensus();

function turnWave(ctx: SimContext): void {
  const { state, content } = ctx;
  // The month's families are counted anew from here on: those of the wave first, the others in "migration.send".
  // Founders who found no lot yet go on waiting.
  if (foundersWait(ctx)) return;
  state.migrantsDue = 0;
  if (state.waveFamilies === 0 || state.waveStage === WAVE_OVER || state.tick === state.startTick) return;
  if (state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return;
  const today = dayOfTick(content, state.tick);
  const town = takeCensus(ctx, census);
  const away = newcomersStayAway(ctx, town);
  if (state.waveStage === WAVE_ANNOUNCED) {
    if (today < state.waveDay) return;
    const places = away ? 0 : placesForFamilies(ctx);
    const families = places < state.waveFamilies ? places : state.waveFamilies;
    state.migrantsDue = families;
    state.waveStage = WAVE_OVER;
    state.waveDay = 0;
    ctx.events.push({ kind: "familyWaveCame", families, announced: state.waveFamilies });
    return;
  }
  if (town.residents < state.waveAtResidents || away) return;
  state.waveStage = WAVE_ANNOUNCED;
  state.waveDay = today + state.waveLeadMonths * content.calendar.daysPerMonth;
  ctx.events.push({ kind: "familyWaveAnnounced", families: state.waveFamilies, day: state.waveDay });
}

export const waveFamiliesSystem: SystemDef<SimContext> = { id: "wave.families", cadence: "monthly", staggered: false, run: turnWave };
