// Service worker SakuTrack: membuat aplikasi bisa dibuka offline.
// Naikkan angka versi saat Anda mengubah app.js / index.html / style.css agar HP mengambil versi baru.
const CACHE = "sakutrack-v1";
const SHELL = ["./", "index.html", "app.js", "style.css", "manifest.json", "icon-192.png", "icon-512.png"];
const HOST_DIIZINKAN = [
  self.location.host,
  "cdn.tailwindcss.com",
  "cdn.jsdelivr.net",
  "cdnjs.cloudflare.com",
  "www.gstatic.com",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.all(SHELL.map((u) => cache.add(u).catch(() => null))))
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
  // Lalu lintas data Firestore tidak disentuh (ditangani cache bawaan Firebase)
  if (!HOST_DIIZINKAN.includes(url.host)) return;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const tersimpan = await cache.match(req, { ignoreSearch: false });
      const jaringan = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);

      if (tersimpan) {
        event.waitUntil(jaringan); // perbarui diam-diam di latar belakang
        return tersimpan;
      }
      const res = await jaringan;
      if (res) return res;
      if (req.mode === "navigate") return (await cache.match("index.html")) || (await cache.match("./"));
      return Response.error();
    }),
  );
});
