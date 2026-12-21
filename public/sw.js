self.addEventListener("push", (e) =>
  e.waitUntil(
    self.registration.showNotification("Bakım 360", {
      body: "Yeni bir bildiriminiz var.",
      icon: "/icon-192.png",
    }),
  ),
);
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow("/?tab=8"));
});
