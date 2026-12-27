import type { APIRoute } from "astro";
import { renderError } from "../error-pages";

// 离线页直接封装进 worker，不缓存文章，也不依赖第二次网络请求。
export const GET: APIRoute = async () => new Response(`
const offline = ${JSON.stringify(await renderError("offline"))};
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
    const req = event.request;
    if (req.method !== "GET" || req.mode !== "navigate" || !req.url.startsWith(self.registration.scope)) return;
    event.respondWith(fetch(req).catch(() => new Response(offline, {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
    })));
});
`, { headers: { "Content-Type": "text/javascript; charset=utf-8" } });
