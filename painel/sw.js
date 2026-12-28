/* Aviso de pedido novo (painel das lojas da central). O aviso chega sem conteúdo: só avisa e abre o painel. */
var LOJA = (/[?&]l=([a-z0-9-]+)/.exec(self.location.search) || [])[1] || ""; // loja deste celular
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener("push", function (e) {
  e.waitUntil(self.registration.showNotification("Pedido novo!", {
    body: "Chegou um pedido na loja. Toque para abrir o painel.",
    icon: "../assets/logo-vrag.png",
    badge: "../assets/logo-vrag.png",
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
      if (lista[i].url.indexOf("/cardapio/painel/") >= 0 && "focus" in lista[i]) return lista[i].focus();
    }
    return self.clients.openWindow("./" + (LOJA ? "?l=" + LOJA : ""));
  }));
});
