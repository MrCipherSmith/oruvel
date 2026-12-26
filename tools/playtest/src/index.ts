// Browser playtests: a page driven by real input only, with a log and screenshots.
export { attach, playtest, startSession, type Attached, type Session, type SessionOptions } from "./session.js";
export { NotReachable, Player, type ClickOptions, type Point, type Tile } from "./player.js";
export type { Facts, RunGoal, RunReport } from "./facts.js";
export type { ControlName, ToolName } from "./uiContract.js";
