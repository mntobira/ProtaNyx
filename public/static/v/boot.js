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
    // ログイン中の人にも、開幕を1日1回（通知などから特定の画面を開いた時は、流さない）
    if (Q.fx && Q.fx.opening && !Q.reduced && !location.hash) {
      const day = new Date().toDateString(); let seen = true;
      try { seen = localStorage.getItem('qop') === day; localStorage.setItem('qop', day); } catch (e) {}
      if (!seen) Q.fx.opening();
      try { sessionStorage.setItem('qtitle', '1'); } catch (e) {}
    }
    App.start();
    if (Q.push) Q.push.sync('client');
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) { try { navigator.serviceWorker.register('/sw.js'); } catch (e) {} }
})();
