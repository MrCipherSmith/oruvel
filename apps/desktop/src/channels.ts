// The messages between the page's side of the shell (preload.ts) and the program (main.ts).
export const CHANNELS = {
  list: "saves:list", read: "saves:read", write: "saves:write", remove: "saves:remove",
  words: "shell:words",
  /** Program to page: the window is about to close. */
  leave: "shell:leave",
  /** Page to program: true when the town is safe. */
  left: "shell:left",
} as const;
