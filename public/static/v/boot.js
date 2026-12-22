(function () {
  'use strict';
  const root = Q.$('#root');
  App.start = () => App.refresh().then(j => {
    if (j.ok) return App.render();
    if (j.status === 401) return App.welcome('login');
    if (j.status === 403 && j.error === 'forbidden') { location.href = '/coach'; return; }
    Q.mount(root, Q.h`<div class="page">${App.empty('lock', '読み込めませんでした。', Q.h`<button class="btn" style="margin-top:12px" data-do="reloadPage">再読み込み</button>`)}</div>`);
  });
  Q.get('/me').then(m => {
    if (!m.ok) return App.welcome('login');
    if (m.user.role === 'coach') { location.href = '/coach'; return; }
    App.start();
    if (Q.push) Q.push.sync('client');
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) { try { navigator.serviceWorker.register('/sw.js'); } catch (e) {} }
})();
