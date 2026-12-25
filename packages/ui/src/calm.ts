// Whether the player wants less movement in the picture (FR-A11Y-05). The shell marks the root
// element with `data-rc-calm` ("yes" or "no") as the setting says; without a mark the player's
// system decides. The style sheets hang on the same mark.

const MARK = "data-rc-calm";
const LESS_MOVEMENT = "(prefers-reduced-motion: reduce)";

export function calmPicture(): boolean {
  const mark = document.documentElement.getAttribute(MARK);
  return mark === "yes" || (mark !== "no" && window.matchMedia(LESS_MOVEMENT).matches);
}

/** Calls `listener` whenever the answer may have changed. Returns "stop". */
export function watchCalm(listener: () => void): () => void {
  const query = window.matchMedia(LESS_MOVEMENT);
  query.addEventListener("change", listener);
  const observer = typeof MutationObserver === "undefined" ? null : new MutationObserver(listener);
  observer?.observe(document.documentElement, { attributes: true, attributeFilter: [MARK] });
  return () => {
    query.removeEventListener("change", listener);
    observer?.disconnect();
  };
}
