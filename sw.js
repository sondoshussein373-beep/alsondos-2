// Cache only this app's static assets and anonymous SSR shell.
const manifest = self.__WB_MANIFEST;
const hash = manifest.reduce((v, item) => {
  for (const c of item.url + (item.revision ?? "")) v = Math.imul(v ^ c.charCodeAt(0), 16777619);
  return v;
}, 2166136261).toString(36);
const PREFIX = "alsondos-";
const STATIC = PREFIX + "assets-v3-" + hash;
const SHELL = PREFIX + "shell-v3-" + hash;
const HOME = "/today";

async function warmHome(cache) {
  const response = await fetch(new Request(new URL(HOME, self.location.origin), {
    credentials: "omit", cache: "reload", redirect: "error",
  }));
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
    throw new Error("The published daily page must return HTML");
  }
  await cache.put(HOME, response);
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const assets = manifest.map(({ url }) => new URL(url, self.registration.scope).href);
    await (await caches.open(STATIC)).addAll([...new Set([...assets, new URL("/offline.html", self.location.origin).href])]);
    const shell = await caches.open(SHELL);
    await warmHome(shell);
    // Let existing tabs finish with the previous asset generation before activation.
  })());
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== STATIC && k !== SHELL)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function navigate(request, url) {
  try { return await fetch(request); }
  catch {
    if (url.pathname !== HOME || url.search) {
      // A real redirect keeps the URL and TanStack's cached SSR markup in agreement.
      return Response.redirect(new URL(HOME, self.location.origin), 302);
    }
    const cache = await caches.open(SHELL);
    return (await cache.match(HOME)) ||
      (await (await caches.open(STATIC)).match("/offline.html")) || Response.error();
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      /^\/(?:auth\/v1|rest\/v1|functions\/v1|_server|server|api)(?:\/|$)/.test(url.pathname)) return;
  if (request.mode === "navigate") {
    event.respondWith(navigate(request, url));
    return;
  }
  if (["script", "style", "image", "font", "manifest", "worker"].includes(request.destination)) {
    event.respondWith((async () => (await (await caches.open(STATIC)).match(request)) || fetch(request))());
  }
});

self.addEventListener("push", event => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (payload?.kind !== "task-due" || typeof payload.tag !== "string") return;
  event.waitUntil(self.registration.showNotification("حان وقت المهمة", {
    body: "افتح تطبيق السندس لمعرفة المهمة المستحقة.",
    icon: "/icons/icon-192.png", lang: "ar", dir: "rtl", tag: payload.tag.slice(0, 180),
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL(HOME, self.location.origin).href;
    const list = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    const existing = list.find(client => client.url === target);
    if (existing) return existing.focus();
    return self.clients.openWindow(target);
  })());
});
