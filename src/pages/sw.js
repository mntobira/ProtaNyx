const V = 'protanyx-v8', SHELL = ['/static/v/v.css', '/static/v/core.js', '/static/v/art.js', '/static/v/map.js', '/static/v/logo-128.png']
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())) })
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return
  if (u.pathname.startsWith('/static/')) {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r }).catch(() => caches.match(e.request)))
  }
})
// プッシュ通知（ペイロードなしの配信に対応。本文は固定文言）
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {} } catch (_) { d = {} }
  e.waitUntil(self.registration.showNotification(d.title || 'ProtaNyx', { body: d.body || '新しいお知らせがあります。アプリを開いて確認してください。', icon: '/static/v/icon-192.png', badge: '/static/v/icon-192.png', tag: 'quest', data: { url: d.url || '/' } }))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || '/'
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { for (const c of l) if ('focus' in c) return c.focus(); return self.clients.openWindow(url) }))
})
