// The input layer (M1-32): one router, one hotkey table, the view port it drives.
export { bindInput, focusKind, scrollableUnder } from "./domBinding";
export type { EventSource, InputBindingOptions, MapSurface } from "./domBinding";
export { CARD_CODES, GESTURE_MODIFIERS, HOTKEYS, findHotkey, hotkeyCap, hotkeyCaps, keyCap, liveContexts } from "./hotkeys";
export type { Hotkey, HotkeyAction, HotkeyContext, HotkeyMods, KeyChord, ShellAction } from "./hotkeys";
export { createInputRouter } from "./router";
export type {
  DraftState, GestureMods, InputRouter, KeyInput, PointerAnswer, PointerInput, PointerKind, RouterDeps, ShellPort, ToolInput, WheelInput,
} from "./router";
export { createShellPort } from "./shellPort";
export type { ShellPortDeps } from "./shellPort";
export { createTouchGestures } from "./touchGestures";
export type { TouchGestures, TouchOutput } from "./touchGestures";
export { createEdgeScroll } from "./edgeScroll";
export type { EdgeBox, EdgeScroll } from "./edgeScroll";
export { keyList } from "./keyList";
export { DEFAULT_INPUT_SETTINGS, INPUT_TUNABLES, PAN_PACES, SCROLL_GESTURES } from "./tunables";
export type { InputSettings, InputTunables, PanPace, ScrollGesture } from "./tunables";
export type { CameraPose, Tile, ViewPort } from "./viewPort";
export { keepTapKnown, readTapKnown } from "./tapHint";
export { watchNotices } from "./vacated";
export { createWheelReader, wheelSourceOf } from "./wheelKind";
export type { WheelFacts, WheelReader, WheelSource } from "./wheelKind";
export { createZoomAccumulator } from "./zoom";
export type { ZoomAccumulator } from "./zoom";
