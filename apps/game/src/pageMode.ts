// What the address asks for. The bare site root is the game; every dev entry has its own
// parameter, so that a tool or a developer has to name it.
//
//   (nothing)          the game: its title, then a town
//   ?game=1            the game view on a real simulation, without the shell (devGame.ts)
//   ?save=only         the dev save panel alone (savePanel.ts)
//   ?lost=evening      the last screen of a lost town with sample facts (lostPage.ts)
//   ?scene= or any of the spike page's own parameters (params.ts)
//                      the M0 render spike
//
// Parameters of the game itself:
//   lang=en|ru         the language for this visit (default: the player's own setting, which starts as Russian)
//   new=1              a new city without the title, whatever saves there are
//   mission=<id>       with new=1: the mission of that city (default: the first). For the checks: a
//                      player comes to a later mission by winning the one before it
//   seed=<n>           the seed of a new city
//   scroll=zoom|pan    what scrolling over the map does, for this visit (default: the player's
//                      own setting, which starts as "by the device")
//   debug=1            read-only facts on `window.__game`, and the state-hash check; without
//                      the title: the newest save, or a new city when there is none
//   title=1|0          the title all the same, or no title (see saves/startPlan.ts)
//   picture=still      the title's picture painted once, without WebGL (the browser checks ask
//                      for it: drawing it on and on would slow them); picture=living draws
//                      the moving one even where the browser has no graphics card
//   offer=1            with debug=1: the offer of the fast picture may come all the same (the
//                      browser checks draw in software and would meet it everywhere)
//   sw=0, dpr=<n>      as on the spike page

export type PageMode = "game" | "devGame" | "savePanel" | "lostTown" | "spike";

const SPIKE_PARAMS = ["scene", "run", "soak", "time", "paused", "cam", "size", "overlay", "lineup", "add", "kit", "save"] as const;

export function pageMode(search: string): PageMode {
  const params = new URLSearchParams(search);
  if (params.get("game") === "1") return "devGame";
  if (params.get("save") === "only") return "savePanel";
  if (params.has("lost")) return "lostTown";
  return SPIKE_PARAMS.some((name) => params.has(name)) ? "spike" : "game";
}

export interface GameParams {
  /** Null when the address does not say: the player's own setting holds. */
  readonly language: "ru" | "en" | null;
  readonly newCity: boolean;
  readonly seed: number;
  readonly debug: boolean;
  /** Null when the address does not say: the player's own setting holds. */
  readonly scroll: "zoom" | "pan" | null;
  /** How the title's picture is drawn; null leaves it to the device. */
  readonly picture: "still" | "living" | null;
  /** False with `&townspeople=0` beside `debug=1`: to measure what they cost. */
  readonly townspeople: boolean;
  /** Whether a picture that stays slow may lead to the offer of the fast one. */
  readonly offersFast: boolean;
  /** With `&missions=all` the title offers every mission, won or not: for whoever tries a later one out. Nothing is noted as won. */
  readonly allMissions: boolean;
}

/** The seed of a city when the address names none: the same valley weather for everyone. */
export const DEFAULT_SEED = 1;

export function readGameParams(search: string): GameParams {
  const params = new URLSearchParams(search);
  const picture = params.get("picture");
  const lang = params.get("lang")?.trim().toLowerCase();
  const seed = Number(params.get("seed") ?? DEFAULT_SEED);
  return {
    // In any case: an address typed by hand says "EN" as often as "en".
    language: lang === "en" || lang === "ru" ? lang : null,
    newCity: params.get("new") === "1",
    seed: Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff ? seed : DEFAULT_SEED,
    debug: params.get("debug") === "1",
    scroll: params.get("scroll") === "pan" ? "pan" : params.get("scroll") === "zoom" ? "zoom" : null,
    picture: picture === "still" || picture === "living" ? picture : null,
    townspeople: !(params.get("debug") === "1" && params.get("townspeople") === "0"),
    offersFast: params.get("debug") !== "1" || params.get("offer") === "1",
    allMissions: params.get("missions") === "all",
  };
}
