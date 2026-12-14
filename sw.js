const SHELL_CACHE = 'retro-shell-v2';
const DATA_CACHE = 'retro-data-v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg'];
const isShell = u => { const p = new URL(u).pathname; return p.endsWith('/') || /\/(index\.html|sw\.js|manifest\.webmanifest|icon\.svg)$/.test(p); };

self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL_CACHE && k !== DATA_CACHE).map(k => caches.delete(k)))).then(() => clients.claim())
));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (isShell(e.request.url)) {
    // Site: tenta a rede primeiro (sempre a versão nova) e cai no cache se estiver offline
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(SHELL_CACHE).then(x => x.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request).then(h => h || caches.match('index.html'))));
    return;
  }
  // Emulador e cores: cache primeiro (pesados, não mudam)
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok || res.type === 'opaque') { const c = res.clone(); caches.open(DATA_CACHE).then(x => x.put(e.request, c)); }
    return res;
  })));
});
