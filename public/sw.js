importScripts("/controller/controller.sw.js");

// Replace any older root-scope worker and take control without requiring
// users to close every tab first.
addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

addEventListener("fetch", (event) => {
  if ($scramjetController.shouldRoute(event)) {
    event.respondWith($scramjetController.route(event));
  }
});
