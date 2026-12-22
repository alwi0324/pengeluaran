// Service worker SakuTrack: membuat aplikasi bisa dibuka offline.
// File aplikasi sendiri (index.html, app.js, ...) selalu diambil dari internet lebih dulu,
// jadi hasil deploy terbaru langsung terlihat; salinan tersimpan hanya dipakai saat offline.
// Library dari CDN memakai salinan tersimpan (lebih cepat). Naikkan CACHE jika ingin membersihkan.
const CACHE = "sakutrack-v4";
const SHELL = ["./", "index.html", "app.js", "style.css", "manifest.json", "icon-192.png", "icon-512.png"];
const HOST_CDN = ["cdn.tailwindcss.com", "cdn.jsdelivr.net", "cdnjs.cloudflare.com", "www.gstatic.com"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: "reload" })).catch(() => null))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // File aplikasi sendiri: internet dulu (selalu terbaru), cadangan dari cache saat offline
  if (url.host === self.location.host) {
    event.respondWith(
      fetch(req, { cache: "no-cache" })
        .then((res) => {
          if (res && res.ok) {
            const salinan = res.clone();
            caches.open(CACHE).then((c) => c.put(req, salinan));
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE);
          return (await cache.match(req)) || (req.mode === "navigate" ? (await cache.match("index.html")) || (await cache.match("./")) : Response.error());
        }),
    );
    return;
  }

  // Library CDN: pakai salinan tersimpan, perbarui diam-diam
  if (HOST_CDN.includes(url.host)) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const tersimpan = await cache.match(req);
        const jaringan = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
            return res;
          })
          .catch(() => null);
        if (tersimpan) {
          event.waitUntil(jaringan);
          return tersimpan;
        }
        return (await jaringan) || Response.error();
      }),
    );
  }
  // Lalu lintas Firestore tidak disentuh (ditangani cache bawaan Firebase)
});
