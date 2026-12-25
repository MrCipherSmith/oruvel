// A card over the map: a new version, a save that did not work, a stopped game. One text, a
// quieter line under it where there is more to say, and its buttons. Plain elements, so that
// it also works when the interface does not.

export interface NoticeAction {
  readonly label: string;
  readonly run: () => void;
  readonly disabled?: boolean;
  /** For the browser checks. */
  readonly id?: string;
}

export interface Notice {
  readonly text: string;
  readonly detail?: string;
  readonly actions?: readonly NoticeAction[];
}

/** Shows the notice in `card`, or hides the card with null. */
export function showNotice(card: HTMLElement, notice: Notice | null): void {
  card.hidden = notice === null;
  if (notice === null) {
    card.replaceChildren();
    return;
  }
  const text = document.createElement("span");
  text.textContent = notice.text;
  card.replaceChildren(text);
  if (notice.detail !== undefined) {
    const detail = document.createElement("small");
    detail.textContent = notice.detail;
    card.append(detail);
  }
  if (notice.actions === undefined || notice.actions.length === 0) return;
  const row = document.createElement("div");
  for (const { label, run, disabled, id } of notice.actions) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.disabled = disabled === true;
    if (id !== undefined) button.dataset["testid"] = id;
    button.addEventListener("click", run);
    row.append(button);
  }
  card.append(row);
}
