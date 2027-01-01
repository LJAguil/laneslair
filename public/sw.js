/* Push only. No fetch listener, caches, session storage or offline responses. */
// An already-installed Home Screen app can keep its previous worker open.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
const ruleId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function validLine(value, limit) {
  return typeof value === "string" && value.length <= limit && !/[\p{Cc}\u2028-\u202e\u2066-\u2069]/u.test(value);
}
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data?.json() ?? {}; } catch { /* Always display a visible, safe fallback. */ }
  const kind = data.kind === "habit" ? "habit" : data.kind === "task" ? "task" : "test";
  const linked = kind !== "test" && typeof data.ruleId === "string" && ruleId.test(data.ruleId);
  const preview = data.preview;
  const detailed = linked && validLine(preview?.name, 192) && preview.name.trim() && validLine(preview.detail, 160);
  const title = detailed ? (kind === "task" ? "Task Reminder" : "Habit Reminder") : "Lane’s Lair";
  const body = detailed ? [preview.name, preview.detail].filter(Boolean).join("\n")
    : kind === "test" ? "Notifications are ready on this device." : "You have a reminder waiting in your Lair.";
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: typeof data.tag === "string" ? data.tag.slice(0, 100) : "lair-reminder",
    data: { url: kind === "habit" ? "/habits" : kind === "task" ? "/tasks" : "/settings#notifications",
      ...(linked ? { ruleId: data.ruleId } : {}) },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.url;
  const safePath = ["/tasks", "/habits", "/settings#notifications", "/journey", "/journey?view=ideas", "/journey?view=recap&previous=1"].includes(path) ? path : "/";
  const url = new URL(safePath, self.location.origin);
  const id = event.notification.data?.ruleId;
  if ((safePath === "/tasks" || safePath === "/habits") && typeof id === "string" && ruleId.test(id)) {
    url.hash = "reminder-" + id;
  }
  const target = url.href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin !== self.location.origin || !client.navigate) continue;
      try {
        const navigated = await client.navigate(target);
        return (navigated ?? client).focus();
      } catch { /* Fall back to opening a new app window. */ }
    }
    return self.clients.openWindow(target);
  })());
});
