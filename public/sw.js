// service worker ของ browser push (ลงทะเบียนใน src/lib/push-client.ts): แสดงการแจ้งเตือน และเปิดหน้าที่เกี่ยวข้องเมื่อกด
// payload มาจาก sendPush ใน src/lib/notifications.ts: { title, body, href }

// ตัวใหม่ใช้งานทันทีและคุมหน้าที่เปิดอยู่เลย (ไม่มี cache ให้พัง): กดการแจ้งเตือนแล้วเปลี่ยนหน้าในแท็บเดิมได้ตั้งแต่ครั้งแรก
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || "MST GRS", {
      body: data.body || "",
      icon: "/app-icon-192.png",
      badge: "/app-icon-192.png",
      lang: "th",
      data: { href: data.href || "/" },
    }),
  );
});

// เปิดหน้าในเว็บเดียวกันเท่านั้น (href เป็น path ภายใน): มีแท็บของเว็บเปิดอยู่แล้วใช้แท็บนั้น ไม่มีค่อยเปิดใหม่
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.href || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === url.origin);
      if (open) {
        try {
          await open.focus();
          return await open.navigate(url.href);
        } catch {
          // แท็บที่ service worker ไม่ได้คุม navigate ไม่ได้: เปิดแท็บใหม่แทน
        }
      }
      return self.clients.openWindow(url.href);
    })(),
  );
});
