// Models that got lost on the way are asked for again while the town is played (D_models_try_again), so
// that no building stays a plain box until the page is opened anew.

/** Seconds until the next try; the last one repeats. */
const AFTER_S = [3, 10, 30, 60] as const;

export interface LackingModels {
  readonly missing: readonly string[];
  readonly problems: readonly string[];
  fetchLacking(): Promise<boolean>;
}

/** `later` calls back after so many seconds. Returns a function that tries at once: for a page that is seen again or back on the network. */
export function askForModelsAgain(kit: LackingModels, arrived: () => void, later: (call: () => void, seconds: number) => void): () => void {
  let tries = 0;
  let busy = false;
  const lacks = (): boolean => kit.missing.length + kit.problems.length > 0;
  const ask = async (): Promise<void> => {
    if (busy || !lacks()) return;
    busy = true;
    const came = await kit.fetchLacking().catch(() => false);
    busy = false;
    if (came) arrived();
  };
  const next = (): void => {
    if (!lacks()) return;
    later(() => void ask().then(next), AFTER_S[Math.min(tries++, AFTER_S.length - 1)] as number);
  };
  next();
  return () => void ask();
}
