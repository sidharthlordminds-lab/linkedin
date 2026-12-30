// Network only: never store authenticated pages, API responses, or credentials.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  if (new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).catch(() => new Response(`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CIT is unavailable</title><body style="margin:0;background:#201d1a;color:#f8f2e8;font-family:system-ui;display:grid;place-items:center;min-height:100vh">
<main style="max-width:28rem;padding:2rem"><h1>CIT is unavailable</h1><p>Start the CIT services on your computer, then try again. If CIT is hosted elsewhere, check your connection.</p>
<a href="/" style="color:#ff896a">Try again</a></main></body></html>`, {
    status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  })));
});
