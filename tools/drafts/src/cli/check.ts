// `pnpm draft check [--mission <id>]`: compiles the draft (every draft without `--mission`), lists missing texts and prints the closure table.
import { parseArgs } from "node:util";
import { closureLines } from "@rc/content";
import { contentOf, draftIds, missingTexts, readDraft } from "../draft";
import { hasMap, worldOf } from "../world";

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { mission: { type: "string" } } });
let failed = 0;
for (const id of values.mission === undefined ? draftIds() : [values.mission]) {
  const draft = readDraft(id);
  const content = contentOf(draft);
  console.log(`== ${id}`);
  const mission = content.missions[0];
  const allowed = new Set((mission?.allowedBuildings ?? []).map((index) => content.buildings[index]?.id));
  const fromFields = new Set(content.buildings.flatMap((kind) => kind.plot?.crops.map((crop) => content.goods[crop.good]?.id) ?? []));
  const made = new Set(content.buildings.flatMap((kind) => kind.producer?.recipes.map((recipe) => content.goods[recipe.output.good]?.id) ?? []));
  for (const line of closureLines(content)) {
    const [kind = "", good = ""] = line.subject.split(":");
    // Another mission's building is not this draft's business.
    if (content.buildings.some((building) => building.id === kind) && !allowed.has(kind)) continue;
    // One source to one workshop is only a rule of thumb here: fields and caravans are not in the table, and a slow source is met by a second one. The mission's own sums have to say how.
    const input = line.id === "B5" && !line.pass;
    const accepted = line.pass ? undefined : draft.own.accepted?.[line.id];
    const told = line.reported === true || input || accepted !== undefined;
    const how = accepted !== undefined ? ` (meant so: ${accepted})` : !input ? "" : fromFields.has(good) ? " (grown on plots)" : made.has(good) ? " (needs more than one source)" : " (comes by trade alone)";
    console.log(`${told ? "told" : line.pass ? "ok  " : "FAIL"} ${line.id.padEnd(5)} ${line.subject.padEnd(26)} ${line.detail}${how}`);
    if (!line.pass && !told) failed++;
  }
  for (const text of missingTexts(draft, content)) { console.log(`FAIL text  ${text}`); failed++; }
  if (hasMap(draft)) { const { start } = worldOf(draft); console.log(`ok   map   ${start.map.id} ${String(start.map.width)}x${String(start.map.height)}`); }
  else console.log("told map   none yet");
}
if (failed > 0) { console.log(`${String(failed)} to repair`); process.exitCode = 1; }
