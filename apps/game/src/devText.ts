// DEV-ONLY ENGLISH. Text of the M0 spike scaffolding (update card, save panel), looked up
// by key. None of it is player-facing: the real interface takes its words from the text
// catalogues in `packages/content/text` (both languages) and replaces these panels. Kept in
// one table so that no sentence is written inside the code that shows it.
export const DEV_TEXT = {
  "dev.update.ready": "A new version is ready.",
  "dev.update.apply": "Save, then reload",
  "dev.update.applying": "Saving, then reloading...",
  "dev.update.failed": "The save failed, so nothing was reloaded:",
  "dev.save.title": "Save spike (dev only, build {build})",
  "dev.save.city": "tick {tick}  hash {hash}  buildings {buildings}  walkers {walkers}  map {side}x{side}  compression {compression}",
  "dev.save.newCity": "New city",
  "dev.save.step": "Step 100 ticks",
  "dev.save.saveManual": "Save (manual slot)",
  "dev.save.autosave": "Autosave (ring of 3)",
  "dev.save.loadNewest": "Load newest autosave",
  "dev.save.persist": "Ask for persistent storage",
  "dev.save.estimate": "Storage estimate",
  "dev.save.refresh": "Refresh list",
  "dev.save.import": "Import a .rcsave file:",
  "dev.save.load": "Load",
  "dev.save.export": "Export",
  "dev.save.remove": "Delete",
  "dev.save.noSlots": "No saves yet.",
  "dev.save.slot": "{slotId}  #{seq}  {status}  {kind}  tick {tick}  {bytes} bytes stored ({encoding})",
  "dev.save.slotUnreadable": "{slotId}  #{seq}  {status}  metadata unreadable",
} as const;

export type DevTextKey = keyof typeof DEV_TEXT;

/** The dev text for a key, with `{name}` places filled from `values`. */
export function devText(key: DevTextKey, values: Readonly<Record<string, string | number>> = {}): string {
  return DEV_TEXT[key].replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
}
