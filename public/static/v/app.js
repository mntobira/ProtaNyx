/* ProtaNyx クライアントアプリ: 基盤 / ログイン / 登録 / オンボーディング（機能の文言は平易に世界観は地図の絵だけ） */
(function () {
  'use strict';
  const { h, raw, $, $$ } = Q, root = $('#root');
  const App = (window.App = { S: null, views: {}, acts: {}, tab: 'home', arg: '' });
  const PANELS = [['goals', '目標', 'flag', '最終的な姿から今週の目標まで'], ['note', '週のノート', 'book', '1週間の振り返り（KPT）'], ['together', '仲間', 'people', '同じように目標に取り組む人'], ['report', '月次レポート', 'chart', '曜日別・時間帯別の分析'], ['log', '記録', 'doc', '提出内容とコメントの履歴'], ['chat', 'コーチに相談', 'chat', 'メッセージと通知'], ['set', '設定', 'me', 'カレンダー・通知・公開']];
  App.PANELS = PANELS;
  App.X = raw('<button class="x" data-x aria-label="閉じる">' + Q.ic.x + '</button>');
  App.empty = (kind, text, extra) => {
    if (text === '読み込めませんでした。') { text = '読み込めませんでした。電波を確かめて、もう一度ためしてください。'; extra = extra || h`<button class="btn sm" style="margin-top:12px" data-do="reloadPage">もう一度読み込む</button>`; }
    return h`<div class="empty">${raw(Q.art.empty(kind))}<p>${text}</p>${extra || ''}</div>`;
  };
  App.head = (eyebrow, title, sub) => h`<div class="pgh">${eyebrow ? h`<p class="eyebrow">${eyebrow}</p>` : ''}<h1 class="h1">${title}</h1>${sub ? h`<p class="mute" style="margin-top:6px">${sub}</p>` : ''}</div>`;

  /* 地図（共通）。opt: { crop:true → ホームの切り抜き, week, interactive } */
  App.mapOf = (nodes, goal, acts, opt) => {
    opt = opt || {}; const sz = Q.map.size();
    return Q.map.render({ goal, nodes, acts, W: sz.W, H: sz.H, week: opt.week, interactive: opt.interactive, view: opt.crop && sz.W < 700 ? 'ship' : null });
  };

  /* 下のメニューは4つだけ。チャットが入口で、目標などは「メニュー」にまとめる */
  App.dock = (tab, cur, unread) => { const S = App.S, chat = S && S.chat && S.chat.mode !== 'none', n = chat && S.chat.unread; return h`<div class="dock"><nav aria-label="メイン">
        ${chat ? h`<a class="dk${tab === 'chat' ? ' on' : ''}" href="#/chat"${tab === 'chat' ? raw(' aria-current="page"') : ''}>${raw(Q.ic.chat || Q.ic.inbox)}<span>チャット</span>${n ? h`<i class="dot" aria-label="未読${n}件"></i>` : ''}</a>` : ''}
        <a class="dk${tab === 'home' ? ' on' : ''}" href="#/home"${tab === 'home' ? raw(' aria-current="page"') : ''}>${raw(Q.ic.map)}<span>航海図</span></a>
        <button class="dk plus" data-do="addAction">${raw(Q.ic.plus)}<span>行動を決める</span></button>
        <button class="dk${cur && tab !== 'chat' ? ' on' : ''}" data-do="menu">${raw(Q.ic.inbox)}<span>メニュー</span></button></nav></div>`; };
  /* 左のサイドバー（PC）。ホームを含む全ページで同じ */
  App.side = tab => {
    const S = App.S, chat = S.chat && S.chat.mode !== 'none', unread = chat && S.chat.unread;
    const item = (key, label, icon) => h`<a class="dk${key === tab ? ' on' : ''}" href="#/${key}"${key === tab ? raw(' aria-current="page"') : ''}>${raw(Q.ic[icon])}<span>${label}</span>${key === 'chat' && unread ? h`<span class="badge">${S.chat.unread}</span>` : ''}</a>`;
    return h`<aside class="side"><a class="brand" href="#/chat">${raw(Q.art.logo())}<span>ProtaNyx<br><small>${S.user.handle || ''}</small></span></a>
        <nav aria-label="メイン">${chat ? item('chat', 'チャット', 'chat') : ''}${item('home', '航海図', 'map')}<p class="grp">メニュー</p>${PANELS.filter(p => p[0] !== 'chat').map(p => item(p[0], p[1], p[2]))}</nav>
        <div class="foot">${S.user.name}さん<br>${S.plan.label}プラン</div></aside>`;
  };
  App.shell = (tab, inner) => {
    const S = App.S, chat = S.chat && S.chat.mode !== 'none', unread = chat && S.chat.unread;
    const cur = PANELS.find(p => p[0] === tab);
    return h`<div class="app">
      ${App.side(tab)}
      <div>
        <header class="top">${!chat ? h`<a class="topback" href="#/home">${raw(Q.ic.back)}<span>航海図へ</span></a>` : tab === 'chat' ? h`<span class="topback" aria-hidden="true"></span>` : h`<a class="topback" href="#/chat">${raw(Q.ic.back)}<span>チャットへ</span></a>`}
          <span class="top-t">${cur ? cur[1] : ''}</span>
          <button class="menubtn" data-do="menu">${raw(Q.ic.inbox)}<span>メニュー</span>${unread ? h`<i class="dot"></i>` : ''}</button></header>
        <main class="page view" id="view" tabindex="-1">${inner}</main>
      </div>
      ${App.dock(tab, cur, unread)}</div>`;
  };
  App.acts.menu = () => {
    Q.sheet(() => h`<div class="sheet-h"><h3>メニュー</h3>${App.X}</div><div class="tiles">${PANELS.filter(p => p[0] !== 'chat').map(p => h`<button class="tile" data-do="go" data-to="#/${p[0]}">${raw(Q.ic[p[2]])}<b>${p[1]}</b><small>${p[3]}</small>${p[0] === 'chat' && chat && S.chat.unread ? h`<i class="dot"></i>` : ''}</button>`)}</div>
      <button class="btn block" style="margin-top:14px" data-do="go" data-to="#/home">${raw(Q.ic.map)} 航海図を見る</button>`);
  };
  App.acts.go = el => { Q.closeSheets(); const t = el.dataset.to; if (location.hash === t) App.render(); else location.hash = t; };

  App.refresh = () => Q.get('/c/home').then(j => { if (j.ok) App.S = j; return j; });
  App.reload = () => App.refresh().then(() => App.render(true));
  App.render = keep => {
    const S = App.S; if (!S) return; document.body.classList.remove('hm');
    const m = (location.hash || '#/chat').replace(/^#\//, '').split('/'); let name = m[0] || 'chat'; App.arg = m[1] || '';
    if (S.locked) return name === 'chat' ? App.lockedChat() : App.locked();
    if (!S.user.onboarded) return App.onboard();
    if (name === 'map') name = 'home'; if (name === 'me') name = 'set';
    if (name === 'chat' && S.chat.mode === 'none') name = 'home';
    const v = App.views[name] || App.views.home; App.tab = name; document.body.classList.toggle('hm', name === 'home');
    const y = scrollY; v(App.arg); if (keep === true) scrollTo(0, y); else scrollTo(0, 0);
  };
  App.locked = () => {
    const S = App.S; document.body.classList.remove('hm');
    Q.mount(root, h`<div class="full"><div class="brand">${raw(Q.art.logo())}<span>ProtaNyx</span></div>
      <div style="flex:1;display:grid;align-content:center;gap:16px">${App.empty('lock', '')}
        <h1 class="h1">${S.user.name}さんのプランは<br>対話が中心です。</h1>
        <p class="lead">このプランは、コーチとの対話が中心です。チャットはいつでも使えます。アプリの機能を使いたくなったら、コーチにプラン変更を相談してください。</p>
        <div class="card"><p class="eyebrow">次回のセッション</p><p style="margin-top:8px;font-size:17px;font-weight:700">${S.session && S.session.at ? Q.at(S.session.at) : '決まり次第、コーチからご連絡します'}</p>
        ${S.session && S.session.meet ? h`<a class="btn pri sm" style="margin-top:12px" href="${S.session.meet}" target="_blank" rel="noopener noreferrer">オンラインで参加</a>` : ''}</div>
        <a class="btn pri block" href="#/chat">${raw(Q.ic.chat)} コーチに相談する${S.chat && S.chat.unread ? h` <span class="badge">${S.chat.unread}</span>` : ''}</a></div>
      <button class="btn block" data-do="logout">${raw(Q.ic.out)} ログアウト</button></div>`);
  };

  document.addEventListener('click', e => { const el = e.target.closest('[data-do]'); if (!el) return; const f = App.acts[el.dataset.do]; if (f) { e.preventDefault(); f(el, e); } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('.node[data-do]')) { const f = App.acts[e.target.dataset.do]; if (f) { e.preventDefault(); f(e.target, e); } } });
  App.acts.logout = () => Q.push.leave('client').then(() => Q.post('/auth/logout')).then(() => { App.S = null; location.hash = ''; App.welcome('login'); });
  App.acts.closeSheet = () => Q.closeSheets();
  App.acts.reloadPage = () => location.reload();
  window.addEventListener('hashchange', () => { if (App.S) App.render(); });
  Q.authLost = () => { if (App.S) { App.S = null; Q.closeSheets(); App.welcome('login'); Q.toast('ログインの有効期限が切れました', 'error'); } };

  /* ============ ログイン / 登録 / 申込 ============ */
  const DEMO_NODES = [{ id: 0, kind: 'goal', title: '', stars: 7 }, { id: 1, kind: 'branch', title: '発信', stars: 4 }, { id: 2, kind: 'branch', title: '人との関係', stars: 3 }, { id: 3, kind: 'branch', title: '仕組みづくり', stars: 0 }];
  const demoMap = wide => {
    const W = wide ? Math.round(innerWidth * (1.25 / 2.25)) : 400, H = wide ? innerHeight : 380;
    return Q.map.render({ goal: 'なりたい姿をここに描く', nodes: DEMO_NODES, acts: [{ node_id: 1, status: 'planned' }, { node_id: 2, status: 'submitted' }, { node_id: 3, status: 'planned' }], W, H, bare: true, safeB: wide ? 300 : 0, interactive: false });
  };
  let mode = 'login';
  App.welcome = m => {
    mode = m || mode; document.body.classList.remove('hm');
    const seg = h`<div class="seg" role="tablist"><button role="tab" class="${mode === 'login' ? 'on' : ''}" data-do="wmode" data-m="login">ログイン</button><button role="tab" class="${mode === 'join' ? 'on' : ''}" data-do="wmode" data-m="join">招待コードで登録</button></div>`;
    let form;
    if (mode === 'login') form = h`<form id="w-f" class="stack" novalidate>
      <label class="f"><span>メールアドレス</span><input class="in" name="email" type="email" inputmode="email" autocomplete="username" required></label>
      <label class="f"><span>パスワード</span><input class="in" name="pw" type="password" autocomplete="current-password" required></label>
      <p class="err" id="w-err"></p><button class="btn pri block" type="submit">ログイン</button></form><div id="w-g" class="w-g" hidden><p class="or"><span>または</span></p><button class="btn gbtn block" type="button" data-do="gsign"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.9-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg><span>Googleでログイン</span></button><p class="mute" style="text-align:center">契約中のGoogleアカウントだけ入れます。</p></div>`;
    else form = h`<form id="w-f" class="stack" novalidate>
      <label class="f"><span>招待コード（コーチから届きます）</span><input class="in code" name="code" maxlength="12" autocapitalize="characters" autocomplete="off" required style="font-size:18px"></label>
      <label class="f"><span>お名前</span><input class="in" name="name" maxlength="40" autocomplete="name" required></label>
      <label class="f"><span>メールアドレス</span><input class="in" name="email" type="email" inputmode="email" autocomplete="username" required></label>
      <label class="f"><span>パスワード（8文字以上）</span><input class="in" name="pw" type="password" autocomplete="new-password" minlength="8" required></label>
      <p class="err" id="w-err"></p><button class="btn pri block" type="submit">登録する</button></form>`;
    if (mode === 'login') Q.cfg().then(j => { if (j && j.firebase) { const w = $('#w-g'), f = $('#w-f'); if (w && f) { f.parentNode.insertBefore(w, f); w.classList.add('top'); w.hidden = false; } } });
    Q.fetchConfig().then(demo => {
      const box = $('#w-demo'); if (!box || !demo) return;
      Q.mount(box, h`<details class="demo"><summary>体験用アカウントで入る</summary><p class="mute">パスワードは自動で入ります。</p><div class="chips">${[['premium@quest.demo', 'プレミアム'], ['standard@quest.demo', 'スタンダード'], ['light@quest.demo', 'ライト'], ['solo@quest.demo', '単体']].map(d => h`<button class="chip" type="button" data-do="demo" data-e="${d[0]}">${d[1]}</button>`)}</div></details>`);
    });
    const wide = innerWidth >= 900, map = demoMap(wide);
    const steps = h`<ol class="wsteps" aria-label="使い方の流れ"><li><b>1</b><span>なりたい姿を決める</span></li><li><b>2</b><span>テーマの島に分ける</span></li><li><b>3</b><span>毎週の行動にする</span></li></ol>`;
    const trial = h`<section class="trial" aria-label="ログインせずに試す"><p class="trial-k"><i></i>ログインせずに試す</p>
      <div class="trial-g"><button class="tcard" type="button" data-do="tryClient"><span class="tc-i">${raw(Q.ic.map)}</span><b>ユーザー画面を体験</b><small>行動を決めるところまで</small><em>${raw(Q.ic.arrow)}</em></button>
      <button class="tcard b" type="button" data-do="tryCoach"><span class="tc-i">${raw(Q.ic.chat)}</span><b>コーチ画面を体験</b><small>確認・承認と管理</small><em>${raw(Q.ic.arrow)}</em></button></div>
      <p class="mute">サンプルです。保存されません。</p></section>`;
    Q.mount(root, h`<div class="welcome-wrap"><div class="art-side" aria-hidden="false">${wide ? h`<div class="mapcard art">${raw(map)}</div><div class="art-over"><p class="art-k">ProtaNyx</p><p class="art-t">目標を<br>一枚の<span>航海図</span>に。</p>${steps}</div>` : ''}</div>
      <div class="full welcome">${wide ? '' : h`<div class="welcome-hero"><div class="mapcard art">${raw(map)}</div></div>`}
        <div class="brand">${raw(Q.art.logo())}<span>ProtaNyx<br><small>コーチングアプリ</small></span></div>
        <div class="body"><div><h1 class="h1">目標から、<br><span class="hl">今週の一歩</span>まで。</h1>
          <p class="lead">なりたい姿を、毎週の小さな一歩にします。</p></div>
          ${seg}${form}
          <p class="mute" style="text-align:center">体験を希望する方は <button class="link" data-do="apply">こちらから申し込む</button></p>${trial}<div id="w-demo"></div></div></div></div>`);
    const f = $('#w-f'), err = $('#w-err');
    f.addEventListener('submit', e => {
      e.preventDefault(); const b = $('button[type=submit]', f); err.textContent = '';
      const v = n => (f.elements[n] ? f.elements[n].value.trim() : '');
      if (mode === 'login') {
        if (!v('email') || !f.elements.pw.value) { err.textContent = 'メールとパスワードを入れてください'; return; }
        Q.busy(b, true); Q.post('/auth/login', { email: v('email'), password: f.elements.pw.value }).then(j => enter(j, b, err, { invalid: 'メールかパスワードが違います', contract: '契約が確認できません。コーチに連絡してください', coach_google: 'コーチは「Googleでログイン」から入ってください', too_many: '何度か続けて失敗しました。10分ほど待ってください' }));
      } else {
        if (!v('code') || !v('name') || !v('email') || f.elements.pw.value.length < 8) { err.textContent = 'すべて入れてください（パスワードは8文字以上）'; return; }
        Q.busy(b, true); Q.post('/auth/register', { code: v('code'), name: v('name'), email: v('email'), password: f.elements.pw.value }).then(j => enter(j, b, err, { code: '招待コードが違うか、すでに使われています', exists: 'このメールは登録済みです。ログインしてください', email: 'メールの形式をご確認ください', password: 'パスワードは8文字以上です', name: 'お名前を入れてください', too_many: '試行が続きました。しばらく待ってください' }));
      }
    });
  };
  /* Googleログイン（Firebase Authentication）：ボタンを押したときだけ公式SDK（自前配信の fb.js）を読み込む。検証と契約の確認はサーバー */
  const GERR = { signup_off: '新しい人の登録が Firebase で止められています。Firebase の「Authentication → 設定 → ユーザー アクション」で「作成（登録）を有効にする」をオンにしてください', contract: 'このGoogleアカウントでは、契約が確認できません。コーチに連絡してください', invalid: 'Googleの確認に失敗しました。もう一度お試しください', too_many: '試行が続きました。しばらく待ってください', unavailable: 'いま確認できません。しばらくして試してください', blocked: 'ポップアップがブロックされました。許可してもう一度お試しください', network: '通信できませんでした。電波のよい所でもう一度お試しください', domain: 'このアドレスでは、Googleログインがまだ許可されていません。コーチに連絡してください', db_not_configured: 'データの保存先がまだ設定されていないため、ログインできません。管理する人にお知らせください', db_setup: 'サーバーを準備しています。少し待ってからもう一度お試しください', server: 'サーバーでエラーが起きました。少し待ってからもう一度お試しください', disabled: 'Googleログインの設定がまだありません。管理する人にお知らせください' };
  const FBERR = { 'auth/popup-blocked': 'blocked', 'auth/network-request-failed': 'network', 'auth/unauthorized-domain': 'domain', 'auth/operation-not-allowed': 'domain', 'auth/admin-restricted-operation': 'signup_off', 'auth/invalid-api-key': 'domain', 'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'domain' };
  const loadFb = () => window.QFB ? Promise.resolve() : new Promise((ok, ng) => { const sc = document.createElement('script'); sc.src = '/static/v/fb.js'; sc.onload = ok; sc.onerror = ng; document.head.appendChild(sc); });
  App.acts.gsign = el => {
    const err = $('#w-err'); if (err) err.textContent = ''; const say = k => { const e = $('#w-err'); if (e) e.textContent = GERR[k] || 'Googleでログインできませんでした（コード：' + String(k || '不明').slice(0, 60) + '）'; };
    Q.busy(el, true);
    Q.cfg().then(j => { if (!j || !j.firebase) throw 0; return loadFb().then(() => QFB.login(j.firebase)); }).then(r => {
      if (r.error) { Q.busy(el, false); if (r.error !== 'auth/popup-closed-by-user' && r.error !== 'auth/cancelled-popup-request') say(FBERR[r.error] || r.error); return; }
      return Q.post('/auth/google', { credential: r.token }).then(j => { if (j.ok) return enter(j, null, err || { textContent: '' }, {}); Q.busy(el, false); say(j.error); });
    }).catch(() => { Q.busy(el, false); say('network'); });
  };
  function enter(j, b, err, map) {
    if (!j.ok) { if (b) Q.busy(b, false); err.textContent = Q.errMsg(j, map); return; }
    if (j.user.role === 'coach') { location.href = '/coach'; return; }
    App.start();
  }
  App.acts.tryClient = () => Q.demo.start('client');
  App.acts.tryCoach = () => Q.demo.start('coach');
  App.acts.wmode = el => App.welcome(el.dataset.m);
  App.acts.demo = el => { const f = $('#w-f'); if (mode !== 'login') return; f.elements.email.value = el.dataset.e; f.elements.pw.value = 'quest-demo-2026'; f.requestSubmit(); };
  Q.cfg = () => (Q._cf = Q._cf || Q.get('/config'));
  Q.fetchConfig = () => Q.cfg().then(j => !!(j && j.demo));

  App.acts.apply = () => {
    Q.sheet(() => h`<div class="sheet-h"><h3>体験の申し込み</h3>${App.X}</div>
      <p class="lead" style="margin-bottom:14px">お名前とメールを送ってください。コーチから招待コードをご連絡します。</p>
      <form id="ap-f" class="stack" novalidate>
        <label class="f"><span>お名前</span><input class="in" name="name" maxlength="60" autofocus></label>
        <label class="f"><span>メールアドレス</span><input class="in" name="email" type="email" inputmode="email"></label>
        <div><span class="f-label">気になるプラン</span><div class="chips" id="ap-plan">${[['undecided', 'まだ未定']].concat(Object.entries(window.QPLANS).map(([k, v]) => [k, v.short + ' ¥' + v.price.toLocaleString('ja-JP')])).map((p, i) => h`<button type="button" class="chip${i ? '' : ' on'}" data-p="${p[0]}">${p[1]}</button>`)}</div></div>
        <label class="f"><span>ひとこと（任意）</span><textarea class="in" name="memo" maxlength="600" rows="3" placeholder="いま叶えたいこと、気になることなど"></textarea></label>
        <p class="err" id="ap-err"></p><button class="btn pri block" type="submit">送信する</button></form>`);
    let plan = 'undecided'; const f = $('#ap-f');
    $('#ap-plan').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; plan = b.dataset.p; $$('.chip', $('#ap-plan')).forEach(c => c.classList.toggle('on', c === b)); });
    f.addEventListener('submit', e => {
      e.preventDefault(); const er = $('#ap-err'), btn = $('button[type=submit]', f);
      if (!f.elements.name.value.trim() || !f.elements.email.value.trim()) { er.textContent = 'お名前とメールを入れてください'; return; }
      Q.busy(btn, true);
      Q.post('/apply', { name: f.elements.name.value.trim(), email: f.elements.email.value.trim(), plan, memo: f.elements.memo.value.trim() }).then(j => {
        if (!j.ok) { Q.busy(btn, false); er.textContent = Q.errMsg(j, { invalid: 'メールの形式をご確認ください', too_many: '送信が続きました。しばらく待ってください' }); return; }
        Q.mount($('.sheet'), h`<div class="sheet-h"><h3>受け付けました。</h3>${App.X}</div>${App.empty('star', 'コーチから、メールで連絡します。')}<button class="btn pri block" data-do="closeSheet">閉じる</button>`);
        $('.sheet [data-x]').onclick = Q.closeSheets;
      });
    });
  };

  /* ============ 最初のクエスト（初回設定）：行き先 → 島 → 5分の一歩 の3つだけ ============ */
  const OB = { step: 0, goal: '', domain: '', domains: [], hints: [], title: '', at: '', node: null, asking: false };
  const OBN = 5;
  const obMap = () => {
    const nodes = [{ id: 0, kind: 'goal', title: OB.goal, stars: 0 }].concat((OB.branchesView || []).map((b, i) => ({ id: i + 1, kind: 'branch', title: b.title, stars: 0 })));
    const sz = Q.map.size();
    return h`<div class="ob-map"><div class="mapcard">${raw(Q.map.render({ goal: OB.goal || '最終的な姿', nodes, acts: [], W: sz.W, H: sz.H, interactive: false, view: sz.W < 700 ? [0, 60, 400, 340] : null }))}</div></div>`;
  };
  const quest = n => h`<p class="qk"><span class="qb">最初のクエスト</span><b>${n} / 3</b></p>`;
  App.onboard = () => {
    const S = App.S, n = OB.step; let body;
    const prog = h`<div class="ob-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${OBN - 1}" aria-valuenow="${n}">${Array.from({ length: OBN }, (_, i) => h`<i class="${i <= n ? 'on' : ''}"></i>`)}</div>`;
    if (n === 0) body = h`<h1 class="h1">${S.user.name}さん、<br>最初のクエストです。</h1>
      <p class="lead">3つだけ決めれば、出航できます。3分ほどで終わります。</p>
      <ol class="qlist"><li><b>1</b><span>どこへ行きたいか<small>一言でOK</small></span></li><li><b>2</b><span>どの方向か<small>1つ選ぶだけ</small></span></li><li><b>3</b><span>最初の一歩<small>5分でできること</small></span></li></ol>
      <p class="mute">細かい目標の段階分けや、進め方のアンケートは、あとでかまいません。</p>
      <div class="ob-foot"><button class="btn pri" data-do="obNext">はじめる ${raw(Q.ic.arrow)}</button></div>${Q.demo && Q.demo.on ? '' : h`<p class="ob-later"><a class="link" href="/talk">先に、みんなのチャット・具体化AIを使う</a></p>`}`;
    if (n === 1) body = h`${quest(1)}<h1 class="h1">どこへ行きたい？</h1><p class="lead">なりたい姿を、一言で。仮でも大丈夫です。あとで書き直せます。</p>
      <label class="f"><span class="sr">なりたい姿</span><textarea class="in" id="ob-goal" maxlength="60" rows="2" placeholder="例）英語で海外の友だちと話せるようになる">${OB.goal}</textarea></label>
      <div class="ad-st"><small>思いつかないとき</small><div class="chips" id="ob-ex">${['英語で海外の友だちと話せる', '毎日を気持ちよく過ごせる', '仕事で新しい挑戦をする'].map(x => h`<button type="button" class="chip hint" data-t="${x}">${x}</button>`)}</div></div>
      <p class="err" id="ob-err" role="alert"></p>
      <div class="ob-foot"><button class="btn" data-do="obBack">戻る</button><button class="btn pri" data-do="obNext">次へ</button></div>`;
    if (n === 2) body = h`${quest(2)}<h1 class="h1">どの方向？</h1><p class="lead">近いものを1つ選んでください。島（テーマ）を自動でつくります。</p>
      <div class="chips" id="ob-dm">${OB.domains.map(d => h`<button type="button" class="chip${OB.domain === d.key ? ' on' : ''}" data-do="obDomain" data-k="${d.key}">${d.label}</button>`)}</div>
      <p class="err" id="ob-err" role="alert"></p>
      <div class="ob-foot"><button class="btn" data-do="obBack">戻る</button><button class="btn pri" data-do="obNext">島をつくる</button></div>`;
    if (n === 3 && !OB.asking) body = h`${quest(3)}<h1 class="h1">最初の一歩</h1><p class="lead">忙しい日でもできる、5分で終わることを選びます。小さいほど続きます。</p>
      <label class="f"><span class="sr">何をする</span><textarea class="in" id="ob-title" maxlength="80" rows="2" placeholder="例）${Q.fx.exNow()}">${OB.title}</textarea></label>
      <div class="ad-st"><small>迷ったら、これでも</small><div class="chips" id="ob-ex">${OB.hints.map(x => h`<button type="button" class="chip hint" data-t="${x}">${x}</button>`)}</div></div>
      <div><span class="f-label">いつやる？</span><div class="chips" id="ob-when">${Q.fx.quick(S).slice(0, 4).map(q => h`<button type="button" class="chip${OB.at === q[1] ? ' on' : ''}" data-at="${q[1]}">${q[0]}</button>`)}</div></div>
      <p class="err" id="ob-err" role="alert"></p>
      <div class="ob-foot"><button class="btn pri" data-do="obNext">これにする</button></div>
      <p class="ob-later"><button class="link" data-do="obSkip">今は決めずに、ホームへ行く</button></p>`;
    if (n === 3 && OB.asking) body = h`${quest(3)}<h1 class="h1">5分でできる？</h1>
      <div class="card sun"><p style="font-size:16px;font-weight:700">${OB.title}</p><p class="mute" style="margin-top:6px">${Q.at(OB.at)}</p></div>
      <p class="lead">忙しい日でもできる大きさだと、休まずに続きます。</p>
      <p class="err" id="ob-err" role="alert"></p>
      <div class="stack"><button class="btn pri block" data-do="obGo">大丈夫なので、進む</button><button class="btn block" data-do="obRedo">決め直す</button></div>`;
    if (n === 4) body = h`${obMap()}<h1 class="h1">クエスト達成</h1><p class="lead">航海図ができて、最初の一歩が決まりました。${OB.title ? '時間になったらお知らせします。' : 'ホームから、いつでも行動を決められます。'}</p>
      <p class="mute">次のクエスト：進め方のアンケート（1分）と、目標の段階分け。ホームに出ます。</p>
      <div class="ob-foot"><button class="btn pri" data-do="obDone">ホームへ ${raw(Q.ic.arrow)}</button></div>`;
    Q.mount(root, h`<div class="ob">${prog}<div class="ob-body">${body}</div></div>`);
    const g = $('#ob-goal'); if (g && !('ontouchstart' in window)) g.focus(); scrollTo(0, 0);
    const ex = $('#ob-ex'); if (ex) ex.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; const t = $('#ob-goal') || $('#ob-title'); t.value = b.dataset.t; });
    const wh = $('#ob-when'); if (wh) { if (!OB.at) { const f = wh.querySelector('.chip'); if (f) { OB.at = f.dataset.at; f.classList.add('on'); } } wh.addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; OB.at = b.dataset.at; $$('.chip', wh).forEach(c => c.classList.toggle('on', c === b)); }); }
  };
  const obErr = m => { const e = $('#ob-err'); if (e) e.textContent = m; };
  App.acts.obBack = () => { OB.step = Math.max(0, OB.step - 1); OB.asking = false; App.onboard(); };
  App.acts.obDomain = el => { OB.domain = el.dataset.k; $$('[data-do=obDomain]').forEach(b => b.classList.toggle('on', b === el)); };
  App.acts.obRedo = () => { OB.asking = false; App.onboard(); };
  App.acts.obSkip = () => { OB.title = ''; OB.step = 4; App.onboard(); };
  App.acts.obNext = el => {
    const n = OB.step;
    if (n === 0) { Q.busy(el, true); return Q.get('/c/tree/domains').then(j => { Q.busy(el, false); if (!j.ok) return Q.toast(Q.errMsg(j), 'error'); OB.domains = j.domains; OB.step = 1; App.onboard(); }); }
    if (n === 1) { OB.goal = $('#ob-goal').value.trim(); if (OB.goal.length < 2) return obErr('なりたい姿を一言で書いてください'); OB.step = 2; return App.onboard(); }
    if (n === 2) {
      if (!OB.domain) return obErr('1つ選んでください'); Q.busy(el, true);
      return Q.post('/c/tree/suggest', { domain: OB.domain }).then(j => {
        if (!j.ok) { Q.busy(el, false); return Q.toast(Q.errMsg(j), 'error'); }
        OB.branchesView = j.branches;
        return Q.post('/c/onboard', { goal: OB.goal, domain: OB.domain, branches: j.branches }).then(r => {
          if (!r.ok) { Q.busy(el, false); return Q.toast(Q.errMsg(r), 'error'); }
          return App.refresh().then(() => {
            const nd = App.S.nodes.filter(x => x.kind === 'branch')[0]; OB.node = nd ? nd.id : null;
            return (nd ? Q.get('/c/hints/' + nd.id) : Promise.resolve({ ok: true, hints: [] })).then(hj => {
              OB.hints = ((hj.ok && hj.hints) || []).slice(0, 1).concat(Q.fx.STARTERS.slice(0, 2)); Q.burst(); OB.step = 3; App.onboard();
            });
          });
        });
      });
    }
    if (n === 3) { OB.title = $('#ob-title').value.trim(); if (OB.title.length < 4) return obErr('何をするかを書いてください（4文字以上）'); if (!OB.at) return obErr('いつやるかを選んでください'); OB.asking = true; return App.onboard(); }
  };
  App.acts.obGo = el => {
    Q.busy(el, true);
    Q.post('/c/actions', { title: OB.title, minutes: 5, place: '自宅', scheduled_at: OB.at, node_id: OB.node, goal_id: null, pass: OB.pass }).then(j => {
      Q.busy(el, false);
      const sg = j.judge && j.judge.suggestions && j.judge.suggestions[0];
      if (sg) { OB.title = sg.title; OB.pass = sg.pass; OB.asking = false; App.onboard(); return obErr('抽象的だったので、具体的な内容に書き換えました。よければ「これにする」を押してください'); }
      if (!j.ok) { OB.asking = false; App.onboard(); return obErr(Q.errMsg(j, { vague: '「〜を書く」「〜を送る」のように、終わったと分かる書き方にしてください', when: '2週間以内の未来の日時を選んでください' })); }
      Q.burst(); OB.step = 4; App.onboard();
    });
  };
  App.acts.obDone = () => App.refresh().then(() => { location.hash = '#/home'; App.render(); });
})();
