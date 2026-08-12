const STATIC_CACHE = "ayati-static-v2";
const OFFLINE_URL = "/offline";
const SENSITIVE_PATHS = ["/api/", "/patient/inquiry/", "/caregiver", "/clinic-admin", "/ayati-admin"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll([
    OFFLINE_URL,
    "/icons/ayati-192.png",
    "/icons/ayati-512.png"
  ])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== STATIC_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isSensitive(pathname) {
  return SENSITIVE_PATHS.some((prefix) => pathname.startsWith(prefix));
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isSensitive(url.pathname)) {
    if (url.pathname.startsWith("/api/")) {
      event.respondWith(
        fetch(new Request(request, { cache: "no-store" })).catch(() => new Response(
          JSON.stringify({ error: "Network unavailable." }),
          { headers: { "Content-Type": "application/json" }, status: 503 }
        ))
      );
      return;
    }

    event.respondWith(
      fetch(new Request(request, { cache: "no-store" })).catch(() =>
        request.mode === "navigate" ? caches.match(OFFLINE_URL) : Response.error()
      )
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) caches.open(STATIC_CACHE).then((cache) => cache.put(request, response.clone()));
        return response;
      }))
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
  }
});
