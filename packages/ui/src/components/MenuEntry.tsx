// One entry of the game's menu: a glyph, its words, a line under them, the cap of its key.

import { useEffect, useRef } from "preact/hooks";

import { FrontGlyph, type FrontGlyphName } from "./frontGlyphs";
import styles from "./GameMenu.module.css";
import plate from "./plate.module.css";

interface EntryProps {
  readonly id: string;
  readonly glyph: FrontGlyphName;
  readonly label: string;
  /** The key cap of the entry's hotkey. */
  readonly cap?: string | null;
  /** A line under the label: why the entry is off, or what it would do. */
  readonly note?: string;
  readonly disabled?: boolean;
  readonly first?: boolean;
  readonly onSelect: () => void;
}

export function Entry({ id, glyph, label, cap, note, disabled, first, onSelect }: EntryProps) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (first === true) ref.current?.focus();
  }, [first]);
  return (
    <li>
      <button ref={ref} type="button" class={`${plate.button} ${styles.entry}`} data-testid={id} disabled={disabled === true} onClick={onSelect}>
        <span class={styles.entryGlyph}>
          <FrontGlyph name={glyph} />
        </span>
        <span class={styles.entryText}>
          <span class={styles.entryLabel}>{label}</span>
          {note === undefined ? null : <span class={styles.entryNote}>{note}</span>}
        </span>
        {cap === undefined || cap === null ? null : <kbd class={`${plate.key} ${styles.cap}`}>{cap}</kbd>}
      </button>
    </li>
  );
}
