/* EduBridge AI Firebase Cloud Messaging Service Worker (Spark Plan Compatible) */
importScripts("https://www.gstatic.com/firebasejs/11.0.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.0.0/firebase-messaging-compat.js");

let fcmInitialized = false;

function initSwFirebase(cfg) {
  if (fcmInitialized || !cfg || !cfg.apiKey || !cfg.projectId || !cfg.messagingSenderId || !cfg.appId) {
    return;
  }
  try {
    firebase.initializeApp(cfg);
    const messaging = firebase.messaging();
    messaging.onBackgroundMessage((payload) => {
      const title = payload?.notification?.title || "EduBridge AI Revision Reminder";
      const options = {
        body: payload?.notification?.body || "You have scheduled spaced-repetition revisions due today.",
        icon: "/favicon.ico",
        data: { url: payload?.data?.action_url || "/planner" },
      };
      self.registration.showNotification(title, options);
    });
    fcmInitialized = true;
  } catch (err) {
    // Graceful no-op if SW messaging fails on unsupported browser contexts
  }
}

self.addEventListener("message", (event) => {
  if (event?.data?.type === "FIREBASE_CONFIG") {
    initSwFirebase(event.data.config);
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || "/planner";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
