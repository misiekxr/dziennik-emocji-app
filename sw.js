/* Dziennik emocji - service worker wersji webowej.
 * Trzyma kopie aplikacji w pamieci telefonu, wiec dziala bez internetu (wpisy i tak sa w localStorage).
 * Aktualizacja: kazde otwarcie z internetem pobiera index.html z serwera (patrz fetch), wiec nowa wersja
 * jest od razu. Strona dodatkowo porownuje build.txt z serwera ze swoim <meta name="build"> po powrocie
 * do aplikacji i przeladowuje sie, gdy zejdzie do tla. VERSION zmienia web/publish.ps1. */
const VERSION = "8f97134f1837";
const CACHE = "dziennik-" + VERSION;
const FILES = ["./", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"];

self.addEventListener("install", e => {
  // cache: "reload" = z serwera, z pominieciem pamieci podrecznej HTTP
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("dziennik-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin || req.cache === "no-store") return;
  if (req.mode !== "navigate") {                           // ikony, manifest: z zapisanej kopii
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req)));
    return;
  }
  // otwarcie aplikacji: najpierw serwer (zawsze najnowsza wersja); bez internetu albo gdy serwer
  // nie odpowie w 4 s - zapisana kopia. Odpowiedz z serwera odswieza kopie na nastepny raz bez sieci.
  let saved = null;
  const net = fetch(req).then(r => {
    if (r.ok) { const copy = r.clone(); saved = caches.open(CACHE).then(c => c.put("./", copy)); }
    return r;
  });
  e.waitUntil(net.then(() => saved, () => {}).catch(() => {}));
  e.respondWith((async () => {
    try {
      const first = await Promise.race([net, new Promise(res => setTimeout(res, 4000, null))]);
      if (first && first.ok) return first;
    } catch (err) { /* brak internetu */ }
    return (await caches.match("./", { cacheName: CACHE })) || net;
  })());
});

self.addEventListener("message", e => {
  if (e.data === "version" && e.source) e.source.postMessage({ version: VERSION });
});
