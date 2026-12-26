// The check every fixture must pass (SAV-M4): it opens through the migration chain, the
// core accepts it, and 1,000 ticks run without an invariant error.
import { loadContentOfSave } from "@rc/content";
import type { ContentDb } from "@rc/content";
import { loadSim } from "@rc/sim-core";
import type { Sim } from "@rc/sim-core";
import type { Compression } from "../compression";
import { openForTools } from "../dev-mark";
import type { EnvelopeHeader } from "../envelope";
import { describeError, fail, ok } from "../result";
import type { SaveResult } from "../result";

export const FIXTURE_TICKS = 1000;
const DEBUG_CHECK_EVERY = 50;

export interface FixtureReport {
  readonly header: EnvelopeHeader;
  readonly migratedFrom: number | null;
  /** The city after the run. */
  readonly sim: Sim;
  /** Orders that were waiting in the save and were refused when they were applied. */
  readonly rejected: number;
}

/** The data the city in a file is played with: that of its mission, or data set 1 for a city without one. */
export async function contentOfFile(fileBytes: Uint8Array, compression: Compression | null): Promise<SaveResult<ContentDb>> {
  const opened = await openForTools(fileBytes, { compression });
  return opened.ok ? ok(await loadContentOfSave(opened.value.header.missionId)) : opened;
}

export async function checkFixture(fileBytes: Uint8Array, content: ContentDb, compression: Compression | null): Promise<SaveResult<FixtureReport>> {
  const opened = await openForTools(fileBytes, { compression });
  if (!opened.ok) return opened;
  const { doc, header, migratedFrom } = opened.value;
  let rejected = 0;
  try {
    const sim = loadSim(content, doc);
    for (let i = 0; i < FIXTURE_TICKS; i++) {
      rejected += sim.step().rejected.length;
      if (i % DEBUG_CHECK_EVERY !== 0 && i !== FIXTURE_TICKS - 1) continue;
      const problems = sim.debugCheck();
      if (problems.length > 0) return fail("save.corrupt.badDocument", `tick ${String(sim.view.tick)}: ${problems.join("; ")}`);
    }
    return ok({ header, migratedFrom, sim, rejected });
  } catch (error) {
    return fail("save.corrupt.badDocument", describeError(error));
  }
}
