const V = 'protanyx-v33', SHELL = ['/static/v/v.css', '/static/v/fonts/fonts.css', '/static/v/fonts/zenkaku-400.woff2', '/static/v/fonts/zenkaku-700.woff2', '/static/v/fonts/shippori-700.woff2', '/static/v/fonts/cormorant-600.woff2', '/plans.js', '/static/v/core.js', '/static/v/fx.js', '/static/v/fx-dream.js', '/static/v/sea.js', '/static/v/opening.js', '/static/v/app-fx.js', '/static/v/push.js', '/static/v/art.js', '/static/v/map.js', '/static/v/logo-128.png']
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())) })
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    // 画面本体：つながるときは最新を取り、つながらないときは前回の画面を出す
    e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r }).catch(() => caches.match(e.request).then(m => m || caches.match('/'))))
    return
  }
  if (u.pathname.startsWith('/static/') || u.pathname === '/plans.js') {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r }).catch(() => caches.match(e.request)))
  }
})
// プッシュ通知：本文つき（暗号化されたJSON）と、本文なしの両方に対応。iOSは、受け取ったら必ず通知を表示する必要がある
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {} } catch (_) { d = {} }
  const url = typeof d.url === 'string' && /^\/[^/\\]/.test(d.url) || d.url === '/' ? d.url : '/'
  const opt = { body: d.body || '新しいお知らせがあります。アプリを開いて確認してください。', icon: '/static/v/icon-192.png', badge: '/static/v/icon-192.png', data: { url } }
  if (d.tag) opt.tag = String(d.tag).slice(0, 40)
  e.waitUntil(self.registration.showNotification(String(d.title || 'ProtaNyx').slice(0, 60), opt))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || '/'
  const coach = url.indexOf('/coach') === 0
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    if (url.indexOf('/talk') === 0) {
      const t = l.find(c => new URL(c.url).pathname === '/talk')
      return t ? t.focus().then(c => c.navigate(url)).catch(() => self.clients.openWindow(url)) : self.clients.openWindow(url)
    }
    // 同じ側（クライアント画面／コーチ画面）の開いている画面があれば、それを前に出して画面を切り替える
    for (const c of l) {
      const inCoach = new URL(c.url).pathname.indexOf('/coach') === 0
      if (inCoach === coach && 'focus' in c) { c.postMessage({ type: 'go', url }); return c.focus() }
    }
    return self.clients.openWindow(url)
  }))
})
// 配信サービス側で登録が変わったとき：新しい登録をサーバーへ送る（ログイン中のブラウザ画面のCookieで認証される）
self.addEventListener('pushsubscriptionchange', e => {
  e.waitUntil((async () => {
    try {
      const old = e.oldSubscription, key = old && old.options && old.options.applicationServerKey
      if (!key) return
      const sub = e.newSubscription || await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
      for (const p of ['/api/c/push/subscribe', '/api/k/push/subscribe']) {
        const r = await fetch(p, { method: 'POST', credentials: 'same-origin', headers: { 'X-QC': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()) })
        if (r.ok) break
      }
    } catch (_) { /* 次に画面を開いたときに登録し直す */ }
  })())
})
