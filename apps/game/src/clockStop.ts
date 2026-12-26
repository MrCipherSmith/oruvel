/** Stops the clock while a page is read that lies over the whole game, and lets it go on as it went. A clock that stood already stays so. */
export function clockStop(time: { readonly paused: boolean; setPaused(paused: boolean): void }): (open: boolean) => void {
  let stopped = false;
  return (open) => {
    if (open) {
      stopped = !time.paused;
      if (stopped) time.setPaused(true);
      return;
    }
    if (stopped) time.setPaused(false);
    stopped = false;
  };
}
