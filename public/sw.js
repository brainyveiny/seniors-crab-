// Network-only navigation with a generic offline screen. Never cache student
// documents, API results, auth cookies, submissions, lesson media or RSC data.
const offline = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Seniors – Offline</title><main><h1>You're offline</h1><p>Reconnect to access your school securely, then reload this page.</p><a href="">Try again</a></main></html>`;
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate" ||
      new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(() => new Response(offline, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  })));
});
