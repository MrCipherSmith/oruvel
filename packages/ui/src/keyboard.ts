// The interface by keyboard alone (FR-UI-07; D_hints_and_topics). A button, a link and a field are
// the browser's own, so Tab, Enter and Space work everywhere without this file. What it adds is where
// the focus goes when something opens or closes:
//
//  - a panel opened with a key pressed on a control takes the focus, and gives it back to that control
//    when it closes. One that replaces another (a page of the menu) goes back to where the first began;
//  - a panel opened from the map (a hotkey, a click) leaves the focus on the map, so that Space stays
//    the pause; Tab then goes into the panel first, and not to the far corner of the window;
//  - in a sheet that lies over everything Tab goes round;
//  - what had the focus and is gone hands it to its neighbours.
//
// With a mouse nothing here moves the focus. Escape and the hotkeys are the game's router's.

/** What opens and closes, the uppermost first. */
const PANELS = [
  '[aria-modal="true"]', '[role="alertdialog"]', '[data-testid="question-letter"]', '[data-testid="mission-letter"]', '[data-testid="herald-log"]', '[data-testid="council"]',
  '[data-testid="status-note"]', '[data-testid="goals-note"]', '[data-testid="build-tray"]', '[data-testid="inspector"]',
] as const;
const PANEL = PANELS.join(", ");
const FIELD = 'input:not([type="radio"], [type="checkbox"], [type="range"]), textarea';
const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Of a group of choices Tab stops at the chosen one alone; the arrows go through the rest. */
const passedOver = (one: HTMLElement, box: Element): boolean =>
  one instanceof HTMLInputElement && one.type === "radio" && !one.checked && [...box.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked')].some((other) => other.name === one.name);
const inside = (box: Element): HTMLElement[] =>
  [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((one) => one.getClientRects().length > 0 && one.closest("[inert]") === null && !passedOver(one, box));
/** The panel starts at its answer in force, where it has one (a page's tab, a choice), else at its first control that is no field: in a field the hotkeys are letters. */
const firstOf = (box: Element): HTMLElement | null => {
  const all = inside(box);
  return all.find((one) => one.getAttribute("aria-selected") === "true") ?? all.find((one) => !one.matches(FIELD)) ?? all[0] ?? null;
};

/** Longest a new panel takes to focus a control of its own choice (it does so after its first drawing). */
const SETTLE_MS = 60;

/** Watches the interface in `root`. Returns "stop". */
export function watchKeyboard(root: HTMLElement): () => void {
  const page = root.ownerDocument;
  /** The last press of any kind was a key. */
  let byKey = false;
  let last: HTMLElement | null = null;
  /** It was come to, or pressed, with a key. A button the mouse pressed has the focus as well, and is given none back. */
  let keyed = false;
  /** What had it before: a panel may take the focus itself, before the page is told that it opened. */
  let prior: HTMLElement | null = null;
  /** What the focused control stood in, the nearest first: it is asked when the control is gone. */
  let around: Element[] = [];
  /** What had the focus when a panel opened; null for the map. */
  const openers = new WeakMap<Element, HTMLElement | null>();
  let timer = 0;

  const onMap = (): boolean => !root.contains(page.activeElement);
  const topPanel = (): Element | null => {
    for (const selector of PANELS) {
      // Of two that lie over each other the later one in the page is on top.
      const open = [...root.querySelectorAll(selector)].filter((one) => one.getClientRects().length > 0).pop();
      if (open !== undefined) return open;
    }
    return null;
  };

  const settle = (opened: Element | null): void => {
    const active = page.activeElement;
    if (opened?.isConnected === true) {
      // A hotkey opened it from the map: the focus stays there, and Tab goes in.
      if (!opened.contains(active) && openers.get(opened) !== null) firstOf(opened)?.focus();
      return;
    }
    if (!onMap() || last === null || last.isConnected) return;
    const panel = around.find((one) => one.matches(PANEL)) ?? null;
    if (panel !== null && !panel.isConnected) {
      const back = openers.get(panel) ?? null;
      last = null;
      if (back?.isConnected === true && back.getClientRects().length > 0) back.focus();
      return;
    }
    const name = last.dataset["testid"];
    last = null;
    for (const box of around) {
      if (!box.isConnected) continue;
      if (box === root) return;
      const same = name === undefined ? null : box.querySelector<HTMLElement>(`[data-testid="${name}"]`);
      const next = same ?? firstOf(box);
      if (next === null) continue;
      next.focus();
      return;
    }
  };

  const changes = new MutationObserver((records) => {
    let opened: Element | null = null;
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        for (const panel of [...(node.matches(PANEL) ? [node] : []), ...node.querySelectorAll(PANEL)]) {
          if (!panel.isConnected || openers.has(panel)) continue;
          const from = around.find((one) => one.matches(PANEL)) ?? null;
          // In the place of another panel: back to where that one was opened from. Opened with the mouse, it goes
          // back to the map, even when Escape closes it: Space is the pause then, and not a press on the button.
          openers.set(panel, last !== null && !last.isConnected && from !== null && !from.isConnected ? (openers.get(from) ?? null) : !byKey ? null : panel.contains(last) ? prior : keyed ? last : null);
          opened = panel;
        }
      }
    }
    if (opened === null && (last === null || last.isConnected)) return;
    page.defaultView?.clearTimeout(timer);
    // What brought the change counts, not what is pressed until it has settled: Space right after a tap is the pause.
    if (!byKey) return;
    timer = page.defaultView?.setTimeout(() => settle(opened), SETTLE_MS) ?? 0;
  });

  const focused = (event: FocusEvent): void => {
    if (!(event.target instanceof HTMLElement) || !root.contains(event.target)) return;
    prior = keyed ? last : null;
    last = event.target;
    keyed = byKey;
    around = [];
    for (let box = last.parentElement; box !== null; box = box.parentElement) {
      around.push(box);
      if (box === root) break;
    }
  };
  const left = (event: FocusEvent): void => {
    const from = event.target;
    // Taken away with its control, the focus is not left: only a control that stays was left.
    queueMicrotask(() => {
      if (from === last && last?.isConnected === true && onMap()) last = null;
    });
  };
  const pressed = (): void => {
    byKey = false;
  };
  const key = (event: KeyboardEvent): void => {
    byKey = true;
    if (event.key !== "Tab" || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    const open = topPanel();
    if (open === null) return;
    const modal = open.matches('[aria-modal="true"]');
    const active = page.activeElement;
    if (!open.contains(active)) {
      if (!modal && !onMap()) return;
      const first = firstOf(open);
      if (first === null) return;
      event.preventDefault();
      first.focus();
      return;
    }
    if (!modal) return;
    const all = inside(open);
    const [first, end] = [all[0], all[all.length - 1]];
    if (first === undefined || end === undefined) return;
    if (event.shiftKey ? active !== first && all.includes(active as HTMLElement) : active !== end) return;
    event.preventDefault();
    (event.shiftKey ? end : first).focus();
  };
  // A key's effect is under way before the page hears of it: which kind of press it was is noted first.
  const noteKey = (event: KeyboardEvent): void => {
    byKey = true;
    if (event.target === last && (event.key === "Enter" || event.key === " ")) keyed = true;
  };

  changes.observe(root, { childList: true, subtree: true });
  page.addEventListener("focusin", focused);
  page.addEventListener("focusout", left);
  page.addEventListener("pointerdown", pressed, true);
  page.addEventListener("keydown", noteKey, true);
  page.addEventListener("keydown", key);
  return () => {
    changes.disconnect();
    page.defaultView?.clearTimeout(timer);
    page.removeEventListener("focusin", focused);
    page.removeEventListener("focusout", left);
    page.removeEventListener("pointerdown", pressed, true);
    page.removeEventListener("keydown", noteKey, true);
    page.removeEventListener("keydown", key);
  };
}
