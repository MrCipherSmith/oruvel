// The tool state machine (M1-35, logic side): gestures into previews and commands.
export { lPath, lotGrid, pathPairs, rectOf, roadPath } from "./geometry";
export type {
  BuildingFacts, ClearedKind, ClearedThing, ConfirmRequest, DemolishCount, Placement, PreviewPiece, ReasonCode, RoadFacts, TileRect, ToolCommands,
  ToolKind, ToolPreview, ToolSink, ToolState, ToolWorld,
} from "./ports";
export { createClearingUndo } from "./clearingUndo";
export type { ClearingUndo, ClearingUndoOptions, RewindSim } from "./clearingUndo";
export { createSimToolCommands, createSimTools, createSimToolWorld, hiddenUnder, hintOf } from "./simPorts";
export type { SimTools, SimToolsOptions, ToolBridge, ToolLoop } from "./simPorts";
export { SHELL_REASONS, createToolController } from "./toolMachine";
export type { ToolCommandResult, ToolController, ToolControllerDeps } from "./toolMachine";
export { TOOL_TUNABLES } from "./tunables";
export type { ToolTunables } from "./tunables";
export { createHippoPenPlace } from "./hippoPen";
export type { HippoPenPlace } from "./hippoPen";
