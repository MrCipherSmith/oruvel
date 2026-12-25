// The way out of an older build that a browser keeps showing (D_new_version_by_itself).
//
// Such a page asks for the files of mission 2 of its own build. The site no longer has them;
// under their names it serves this instead (`mission2-<hash>.js` beside this file). It drops
// the kept copy of the game and loads the page anew, which begins the mission in the new
// build. The towns are kept elsewhere, in the browser's database, and are not touched.
try {
  sessionStorage.setItem("silt-and-sun.start", JSON.stringify({ kind: "new", mission: "m02_clay_and_reed" }));
} catch {
  // Without it the page opens with its title.
}
for (const kept of (await navigator.serviceWorker?.getRegistrations()) ?? []) await kept.unregister();
for (const name of await caches.keys()) if (name.includes("-precache-")) await caches.delete(name);
location.reload();
// The old page must not go on with an empty mission meanwhile.
await new Promise(() => undefined);
