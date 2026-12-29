const C = 'app-v21-mushi';
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(C)
      .then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg']))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  // JSモジュールはService Workerで横取りしない。
  // 取得が引っかかった時に全体が止まる経路を消し、ブラウザ標準の取得とキャッシュに任せる。
  if (e.request.method !== 'GET' || e.request.mode !== 'navigate') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(C).then((c) => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match('./index.html'))
  );
});
