// Shows turn notifications. It does not cache pages, so it cannot serve an outdated one.

self.addEventListener("install", () => self.skipWaiting());

// The server sends no content: see apps/server/src/push.ts.
self.addEventListener("push", (event) => event.waitUntil(showTurn()));

// Sent by apps/web/src/push.ts when a player turns notifications on.
self.addEventListener("message", (event) => {
  if (event.data === "show-sample") event.waitUntil(showTurn());
});

/**
 * Chrome on Android hides notifications whose words look like spam until the player allows
 * them. The sample must have the same words as a real one, or it would not bring that up.
 */
function showTurn() {
  return self.registration.showNotification("It's your turn", {
    body: "The others are waiting for you in Gaggle.",
    icon: "/icon.png",
    // Replaces the last one, but still makes a sound.
    tag: "turn",
    renotify: true,
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openRoom());
});

async function openRoom() {
  // Saved by apps/web/src/push.ts.
  const saved = await caches.match("/last-room");
  const path = saved ? await saved.text() : "/";
  const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const page = pages.find(({ url }) => new URL(url).pathname === path);
  return page ? page.focus() : self.clients.openWindow(path);
}
