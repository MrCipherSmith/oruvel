// Part of the service worker (`importScripts` in vite.config.ts; D_new_version_by_itself).
//
// A new version waits until the page takes it. A page of a build before that decision takes it
// only when its player presses a card in a running town, and on a phone that card may never
// come. Such a page has not left the mark below: for it the new version does not wait, and the
// next load of the page is the new game. Nothing is reloaded under a running town.
self.addEventListener("install", (event) => {
  event.waitUntil(caches.has("takes-versions").then((marked) => (marked ? undefined : self.skipWaiting())));
});
