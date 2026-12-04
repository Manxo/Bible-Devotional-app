// Cache the static app shell and complete bundled Bible files for offline use.
const CACHE_NAME = "daily-moriah-v26";
const APP_FILES = [
  "./", "./index.html", "./styles.css", "./app.js?v=21", "./admin.html", "./admin.css", "./admin.js",
  "./supabase-config.js", "./supabase-client.js", "./manifest.json", "./data/bible.json", "./data/asv.json",
  "./data/bsb.json", "./data/msb.json", "./data/kjv.json", "./data/net.json", "./data/easy.json",
  "./data/isv.json", "./data/asvbt.json", "./data/bbe.json", "./data/mlv.json", "./data/great.json",
  "./data/mkjv.json", "./data/logos.json", "./data/kjvlite.json", "./data/net2.json", "./data/net2006.json",
  "./icons/icon-180.png", "./icons/icon-192.png", "./icons/icon-512.png"
];
// Resolve every cached file relative to this app's GitHub Pages project folder.
const APP_BASE = new URL("./", self.registration.scope);

// Install the app shell and all offline Bible versions together.
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME)
    .then(cache => cache.addAll(APP_FILES.map(file => new Request(new URL(file, APP_BASE), { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

// Remove older Daily Moriah caches and activate the current app files.
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith("daily-moriah-") && key !== CACHE_NAME).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

// Use cached static files offline; fetch uncached same-origin assets when online.
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET" || !url.href.startsWith(APP_BASE.href)) return;
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()));
    return response;
  })));
});
