// A one-line card over the map with at most one button: a new version, a save that did not
// work, a stopped game. Plain elements, so that it also works when the interface does not.

export interface Notice {
  readonly text: string;
  readonly action?: { readonly label: string; readonly run: () => void; readonly disabled?: boolean };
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
  if (notice.action !== undefined) {
    const { label, run, disabled } = notice.action;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.disabled = disabled === true;
    button.addEventListener("click", run);
    card.append(button);
  }
}
