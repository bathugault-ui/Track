/* .wave : notifications sur le téléphone (Web Push). Aucune mise en cache : l'app reste toujours à jour. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || ".wave";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "Du nouveau sur vos projets.",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: data.url || "/dashboard" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/dashboard";
  event.waitUntil(
    (async () => {
      const target = new URL(url, self.location.origin);
      // Seulement vers notre propre site
      if (target.origin !== self.location.origin) return;
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of wins) {
        if (new URL(w.url).origin === target.origin && "navigate" in w) {
          await w.focus();
          return w.navigate(target.href);
        }
      }
      return self.clients.openWindow(target.href);
    })()
  );
});
