// Network-first navigation handler so online visits always receive fresh HTML
// and security headers (e.g. COOP for Razorpay popups), while offline visits
// fall back to the cached app shell for offline QR passes.
const HTML_CACHE = "passentry-html-shell";
const SHELL_URL = "/index.html";

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.mode !== "navigate") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/api") return;
  if (url.pathname.startsWith("/uploads/")) return;

  event.respondWith(
    (async () => {
      try {
        const fresh = await fetch(request, { cache: "no-store" });
        if (fresh && fresh.ok) {
          const cache = await caches.open(HTML_CACHE);
          cache.put(SHELL_URL, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch {
        const shellCache = await caches.open(HTML_CACHE);
        const cached =
          (await shellCache.match(SHELL_URL)) ||
          (await caches.match(SHELL_URL, { ignoreSearch: true }));
        if (cached) return cached;
        throw new TypeError("Offline and no cached app shell available.");
      }
    })(),
  );
});
