// BassTrain auch ohne Internet öffnen: erst Netz, sonst die letzte Kopie.
const NAME = 'basstrain-7';
const SHELL = ['./', 'index.html', 'style.css', 'core.js', 'stats.js', 'voice.js', 'app.js', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(NAME).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('basstrain-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const save = r => { if (r.ok) { const c = r.clone(); caches.open(NAME).then(x => x.put(e.request, c)); } return r; };
  if (/\/fig\//.test(u.pathname)) { e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(save))); return; }
  // Programm: schnell aus dem Netz, nach 4 Sekunden aus dem Speicher.
  e.respondWith(new Promise(ok => {
    let done = false; const local = () => caches.match(e.request, {ignoreSearch: true}).then(m => { if (m && !done) { done = true; ok(m); } return m; });
    const t = setTimeout(local, 4000);
    fetch(e.request, {cache: 'no-cache'}).then(r => { clearTimeout(t); save(r); if (!done) { done = true; ok(r); } }).catch(() => local().then(m => { if (!m && !done) { done = true; ok(Response.error()); } }));
  }));
});
