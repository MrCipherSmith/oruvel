// The build dock and its tray (PRD 9.1, bottom centre; M1-35). The dock is a row of nine
// category buttons and, set apart, the demolish tool. A category with unlocked entries
// opens the tray: one card per entry with its name, cost, one line of purpose and, marked
// with a sign as well as a colour, the placement requirements that do not hold (UI-S2).
// A category with one entry opens no tray: its button takes that entry in hand (D_one_press_tools).
// At most one button looks chosen (`dockSelection`): the open tray's, or the tool's.
// What is listed, what it costs and what is unmet all come through the bridge.

import { pressCard, toggleCategory, toggleTool } from "../actions";
import type { BuildCategorySample, BuildEntrySample, ToolChoice } from "../bridge";
import * as store from "../store";
import { t, tp } from "../text/runtime";
import { CategoryGlyph, DemolishGlyph, WarnGlyph } from "./glyphs";
// The shared plate styles come first, so that a panel's own rules win over the bare button's.
import plate from "./plate.module.css";
import styles from "./BuildDock.module.css";

const DEMOLISH: ToolChoice = { kind: "demolish", id: "" };

const sameChoice = (a: ToolChoice | undefined, b: ToolChoice): boolean => a !== undefined && a.kind === b.kind && a.id === b.id;

const categoryKey = (id: string): string => `ui.dock.category.${id}`;

/** A name with its key cap, for the hover text: the cap is shown, never needed to be read aloud twice. */
const withKey = (name: string, hotkey: string | null): string => (hotkey === null ? name : t("ui.dock.withKey", { name, key: hotkey }));

function KeyCap({ hotkey }: { readonly hotkey: string | null }) {
  return hotkey === null ? null : (
    <kbd class={styles.keycap} aria-hidden="true">
      {hotkey}
    </kbd>
  );
}

const priceOf = (entry: BuildEntrySample): string => {
  if (entry.choice.kind === "fun") return t("ui.tray.cost.free");
  const rings = tp("ui.status.rings", entry.cost);
  return entry.costPer === "tile" ? t("ui.tray.cost.perTile", { cost: rings }) : rings;
};

function CategoryButton({ category }: { readonly category: BuildCategorySample }) {
  const open = store.openCategory.value === category.id;
  const empty = category.entries.length === 0;
  const name = t(categoryKey(category.id));
  const selected = store.dockSelection.value === category.id;
  // One thing to build: no tray opens, so the hover text says what its card would.
  const only = category.entries.length === 1 ? category.entries[0] : undefined;
  const tip = withKey(name, category.hotkey);
  return (
    <button
      type="button"
      class={`${plate.button} ${styles.category}`}
      data-testid={`dock-category-${category.id}`}
      data-selected={selected ? "yes" : "no"}
      {...(only === undefined ? { "aria-expanded": open } : { "aria-pressed": selected })}
      aria-disabled={empty}
      aria-label={name}
      // The open tray says the name itself: a hover text beside it would read as a second message.
      title={empty ? t("ui.dock.category.empty", { name }) : open ? undefined : only === undefined ? tip : `${tip}\n${t(only.nameKey)}: ${priceOf(only)}. ${t(only.purposeKey)}`}
      onClick={() => toggleCategory(category.id)}
    >
      <CategoryGlyph category={category.id} />
      <span class={styles.word} aria-hidden="true">{t(`ui.dock.word.${category.id}`)}</span>
      <KeyCap hotkey={category.hotkey} />
    </button>
  );
}

export function BuildDock() {
  const build = store.build.value;
  if (build === null) return null;
  const demolishing = store.dockSelection.value === "demolish";
  return (
    <nav class={`${plate.plate} ${styles.dock}`} aria-label={t("ui.dock.label")} data-testid="build-dock">
      {build.categories.map((category) => (
        <CategoryButton key={category.id} category={category} />
      ))}
      <span class={styles.divider} aria-hidden="true" />
      <button
        type="button"
        class={`${plate.button} ${styles.category}`}
        data-testid="dock-demolish"
        data-selected={demolishing ? "yes" : "no"}
        aria-pressed={demolishing}
        aria-label={t("ui.dock.demolish")}
        title={t("ui.dock.demolish")}
        onClick={() => toggleTool(DEMOLISH)}
      >
        <DemolishGlyph />
        <span class={styles.word} aria-hidden="true">{t("ui.dock.demolish")}</span>
      </button>
    </nav>
  );
}

function Card({ entry }: { readonly entry: BuildEntrySample }) {
  const held = sameChoice(store.tool.value?.choice, entry.choice);
  return (
    <li class={styles.cell}>
      <button
        type="button"
        class={`${plate.button} ${styles.card}`}
        data-testid={`build-card-${entry.choice.id}`}
        data-unmet={entry.unmet.length > 0 ? "yes" : "no"}
        aria-pressed={held}
        onClick={() => pressCard(entry.choice)}
      >
        <span class={styles.cardHead}>
          <span class={styles.name}>{t(entry.nameKey)}</span>
          <KeyCap hotkey={entry.hotkey} />
        </span>
        <span class={styles.cost} data-value="cost">
          {priceOf(entry)}
        </span>
        {entry.maxSide === undefined ? null : <span class={styles.purpose} data-value="size">{t("ui.tray.size.most", { max: entry.maxSide })}</span>}
        <span class={styles.purpose}>{t(entry.purposeKey)}</span>
        {entry.note === undefined ? null : <span class={styles.purpose} data-value="note">{t(entry.note.key, entry.note.params)}</span>}
        {entry.unmet.map((requirement) => (
          <span key={requirement.key} class={styles.unmet} data-unmet-key={requirement.key}>
            <WarnGlyph label={t("ui.tray.unmet.label")} />
            <span>{t(requirement.key, requirement.params)}</span>
          </span>
        ))}
      </button>
    </li>
  );
}

/** The cards of the open category; nothing when no category is open. */
export function BuildTray() {
  const open = store.openCategory.value;
  const category = store.build.value?.categories.find((found) => found.id === open);
  if (category === undefined || category.entries.length === 0) return null;
  const name = t(categoryKey(category.id));
  return (
    <section class={`${plate.plate} ${styles.tray}`} aria-label={t("ui.tray.label", { category: name })} data-testid="build-tray" data-category={category.id}>
      <h2 class={styles.trayTitle}>{name}</h2>
      <ul class={styles.cards}>
        {category.entries.map((entry) => (
          <Card key={`${entry.choice.kind}/${entry.choice.id}`} entry={entry} />
        ))}
      </ul>
    </section>
  );
}
