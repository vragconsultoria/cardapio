/* Aviso de pedido novo (painel Uai Delivery). O aviso chega sem conteúdo: só avisa e abre o painel. */
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener("push", function (e) {
  e.waitUntil(self.registration.showNotification("Uai Delivery · pedido novo!", {
    body: "🛵 Chegou pedido. Toque para abrir o painel.",
    icon: "icone-192.png",
    badge: "icone-192.png",
    tag: "pedido-novo",
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 150, 400, 150, 800]
  }));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (lista) {
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].url.indexOf("/uai-delivery/painel/") >= 0 && "focus" in lista[i]) return lista[i].focus();
    }
    return self.clients.openWindow("./");
  }));
});
