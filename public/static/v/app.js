/* ProtaNyx クライアントアプリ: 基盤 / ログイン / 登録 / オンボーディング（機能の文言は平易に世界観は地図の絵だけ） */
(function () {
  'use strict';
  const { h, raw, $, $$ } = Q, root = $('#root');
  const App = (window.App = { S: null, views: {}, acts: {}, tab: 'home', arg: '' });
  const PANELS = [['goals', '目標', 'flag', '最終的な姿から今週の目標まで'], ['note', '週のノート', 'book', '1週間の振り返り（KPT）'], ['together', '仲間', 'people', '同じように目標に取り組む人'], ['report', '月次レポート', 'chart', '曜日別・時間帯別の分析'], ['log', '記録', 'doc', '提出内容とコメントの履歴'], ['chat', 'コーチに相談', 'chat', 'メッセージと通知'], ['set', '設定', 'me', 'カレンダー・通知・公開']];
  App.PANELS = PANELS;
  App.X = raw('<button class="x" data-x aria-label="閉じる">' + Q.ic.x + '</button>');
  App.empty = (kind, text, extra) => h`<div class="empty">${raw(Q.art.empty(kind))}<p>${text}</p>${extra || ''}</div>`;
  App.head = (eyebrow, title, sub) => h`<div class="pgh">${eyebrow ? h`<p class="eyebrow">${eyebrow}</p>` : ''}<h1 class="h1">${title}</h1>${sub ? h`<p class="mute" style="margin-top:6px">${sub}</p>` : ''}</div>`;

  /* 地図（共通）。opt: { crop:true → ホームの切り抜き, week, interactive } */
  App.mapOf = (nodes, goal, acts, opt) => {
    opt = opt || {}; const sz = Q.map.size();
    return Q.map.render({ goal, nodes, acts, W: sz.W, H: sz.H, week: opt.week, interactive: opt.interactive, view: opt.crop && sz.W < 700 ? 'ship' : null });
  };

  App.dock = (tab, cur, unread) => h`<div class="dock"><nav aria-label="メイン">
        <a class="dk${tab === 'home' ? ' on' : ''}" href="#/home"${tab === 'home' ? raw(' aria-current="page"') : ''}>${raw(Q.ic.map)}<span>ホーム</span></a>
        <button class="dk plus" data-do="addAction">${raw(Q.ic.plus)}<span>行動を決める</span></button>
        <a class="dk${tab === 'goals' ? ' on' : ''}" href="#/goals">${raw(Q.ic.flag)}<span>目標</span></a>
        <button class="dk${cur && tab !== 'goals' ? ' on' : ''}" data-do="menu">${raw(Q.ic.inbox)}<span>メニュー</span>${unread ? h`<i class="dot"></i>` : ''}</button></nav></div>`;
  /* 左のサイドバー（PC）。ホームを含む全ページで同じ */
  App.side = tab => {
    const S = App.S, chat = S.chat && S.chat.mode !== 'none', unread = chat && S.chat.unread;
    const panels = PANELS.filter(p => p[0] !== 'chat' || chat);
    return h`<aside class="side"><a class="brand" href="#/home">${raw(Q.art.logo())}<span>ProtaNyx<br><small>${S.user.handle || ''}</small></span></a>
        <nav aria-label="メイン"><a class="dk${tab === 'home' ? ' on' : ''}" href="#/home"${tab === 'home' ? raw(' aria-current="page"') : ''}>${raw(Q.ic.map)}<span>ホーム</span></a><p class="grp">メニュー</p>${panels.map(p => h`<a class="dk${p[0] === tab ? ' on' : ''}" href="#/${p[0]}"${p[0] === tab ? raw(' aria-current="page"') : ''}>${raw(Q.ic[p[2]])}<span>${p[1]}</span>${p[0] === 'chat' && unread ? h`<span class="badge">${S.chat.unread}</span>` : ''}</a>`)}</nav>
        <div class="foot">${S.user.name}さん<br>${S.plan.label}プラン</div></aside>`;
  };
  App.shell = (tab, inner) => {
    const S = App.S, chat = S.chat && S.chat.mode !== 'none', unread = chat && S.chat.unread;
    const cur = PANELS.find(p => p[0] === tab);
    return h`<div class="app">
      ${App.side(tab)}
      <div>
        <header class="top"><a class="topback" href="#/home">${raw(Q.ic.back)}<span>ホームに戻る</span></a>
          <span class="top-t">${cur ? cur[1] : ''}</span>
          <button class="menubtn" data-do="menu">${raw(Q.ic.inbox)}<span>メニュー</span>${unread ? h`<i class="dot"></i>` : ''}</button></header>
        <main class="page view" id="view" tabindex="-1">${inner}</main>
      </div>
      ${App.dock(tab, cur, unread)}</div>`;
  };
  App.acts.menu = () => {
    const S = App.S, chat = S.chat && S.chat.mode !== 'none';
    Q.sheet(() => h`<div class="sheet-h"><h3>メニュー</h3>${App.X}</div><div class="tiles">${PANELS.filter(p => p[0] !== 'chat' || chat).map(p => h`<button class="tile" data-do="go" data-to="#/${p[0]}">${raw(Q.ic[p[2]])}<b>${p[1]}</b><small>${p[3]}</small>${p[0] === 'chat' && chat && S.chat.unread ? h`<i class="dot"></i>` : ''}</button>`)}</div>
      <button class="btn block" style="margin-top:14px" data-do="go" data-to="#/home">${raw(Q.ic.map)} ホームへ戻る</button>`);
  };
  App.acts.go = el => { Q.closeSheets(); const t = el.dataset.to; if (location.hash === t) App.render(); else location.hash = t; };

  App.refresh = () => Q.get('/c/home').then(j => { if (j.ok) App.S = j; return j; });
  App.reload = () => App.refresh().then(() => App.render(true));
  App.render = keep => {
    const S = App.S; if (!S) return; document.body.classList.remove('hm');
    const m = (location.hash || '#/home').replace(/^#\//, '').split('/'); let name = m[0] || 'home'; App.arg = m[1] || '';
    if (S.locked) return App.locked();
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
        <p class="lead">月1回のコーチング対話がこのプランの内容です。アプリの機能を使いたくなったら、コーチにプラン変更をご相談ください。</p>
        <div class="card"><p class="eyebrow">次回のセッション</p><p style="margin-top:8px;font-size:17px;font-weight:700">${S.session && S.session.at ? Q.at(S.session.at) : '決まり次第、コーチからご連絡します'}</p>
        ${S.session && S.session.meet ? h`<a class="btn pri sm" style="margin-top:12px" href="${S.session.meet}" target="_blank" rel="noopener noreferrer">オンラインで参加</a>` : ''}</div></div>
      <button class="btn block" data-do="logout">${raw(Q.ic.out)} ログアウト</button></div>`);
  };

  document.addEventListener('click', e => { const el = e.target.closest('[data-do]'); if (!el) return; const f = App.acts[el.dataset.do]; if (f) { e.preventDefault(); f(el, e); } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches && e.target.matches('.node[data-do]')) { const f = App.acts[e.target.dataset.do]; if (f) { e.preventDefault(); f(e.target, e); } } });
  App.acts.logout = () => Q.post('/auth/logout').then(() => { App.S = null; location.hash = ''; App.welcome('login'); });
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
      <p class="err" id="w-err"></p><button class="btn pri block" type="submit">ログイン</button></form>`;
    else form = h`<form id="w-f" class="stack" novalidate>
      <label class="f"><span>招待コード（コーチから届きます）</span><input class="in code" name="code" maxlength="12" autocapitalize="characters" autocomplete="off" required style="font-size:18px"></label>
      <label class="f"><span>お名前</span><input class="in" name="name" maxlength="40" autocomplete="name" required></label>
      <label class="f"><span>メールアドレス</span><input class="in" name="email" type="email" inputmode="email" autocomplete="username" required></label>
      <label class="f"><span>パスワード（8文字以上）</span><input class="in" name="pw" type="password" autocomplete="new-password" minlength="8" required></label>
      <p class="err" id="w-err"></p><button class="btn pri block" type="submit">登録する</button></form>`;
    Q.fetchConfig().then(demo => {
      const box = $('#w-demo'); if (!box || !demo) return;
      Q.mount(box, h`<div class="demo"><p class="mute"><b>デモ用アカウント</b>（開発環境のみ表示）</p><div class="chips">${[['premium@quest.demo', 'プレミアム'], ['standard@quest.demo', 'スタンダード'], ['light@quest.demo', 'ライト'], ['solo@quest.demo', '単体']].map(d => h`<button class="chip" type="button" data-do="demo" data-e="${d[0]}">${d[1]}</button>`)}</div></div>`);
    });
    const wide = innerWidth >= 900, map = demoMap(wide);
    const steps = h`<ol class="wsteps" aria-label="使い方の流れ"><li><b>1</b><span>なりたい姿を決める</span></li><li><b>2</b><span>テーマの島に分ける</span></li><li><b>3</b><span>毎週の行動にする</span></li></ol>`;
    const trial = h`<section class="trial" aria-label="ログインせずに試す"><p class="trial-k"><i></i>ログインせずに試す</p>
      <div class="trial-g"><button class="tcard" type="button" data-do="tryClient"><span class="tc-i">${raw(Q.ic.map)}</span><b>ユーザー画面を体験</b><small>初期状態から、行動を決めて提出するまで</small><em>${raw(Q.ic.arrow)}</em></button>
      <button class="tcard b" type="button" data-do="tryCoach"><span class="tc-i">${raw(Q.ic.chat)}</span><b>コーチ画面を体験</b><small>提出の確認・承認とクライアント管理</small><em>${raw(Q.ic.arrow)}</em></button></div>
      <p class="mute">サンプルのデータです。操作は保存されません。</p></section>`;
    Q.mount(root, h`<div class="welcome-wrap"><div class="art-side" aria-hidden="false">${wide ? h`<div class="mapcard art">${raw(map)}</div><div class="art-over"><p class="art-k">ProtaNyx</p><p class="art-t">目標を<br>一枚の<span>航海図</span>に。</p>${steps}</div>` : ''}</div>
      <div class="full welcome">${wide ? '' : h`<div class="welcome-hero"><div class="mapcard art">${raw(map)}</div></div>`}
        <div class="brand">${raw(Q.art.logo())}<span>ProtaNyx<br><small>コーチングアプリ</small></span></div>
        <div class="body"><div><h1 class="h1">目標から、<br><span class="hl">今週の一歩</span>まで。</h1>
          <p class="lead">最終的な姿を段階に分け、毎週の行動にします。行動の記録は1枚の航海図にまとまります。</p></div>
          ${seg}${form}
          <p class="mute" style="text-align:center">体験を希望する方は <button class="link" data-do="apply">こちらから申込み</button></p>${trial}<div id="w-demo"></div></div></div></div>`);
    const f = $('#w-f'), err = $('#w-err');
    f.addEventListener('submit', e => {
      e.preventDefault(); const b = $('button[type=submit]', f); err.textContent = '';
      const v = n => (f.elements[n] ? f.elements[n].value.trim() : '');
      if (mode === 'login') {
        if (!v('email') || !f.elements.pw.value) { err.textContent = 'メールとパスワードを入れてください'; return; }
        Q.busy(b, true); Q.post('/auth/login', { email: v('email'), password: f.elements.pw.value }).then(j => enter(j, b, err, { invalid: 'メールかパスワードが違います', too_many: '試行が続きました。10分ほど待ってください' }));
      } else {
        if (!v('code') || !v('name') || !v('email') || f.elements.pw.value.length < 8) { err.textContent = 'すべて入力してください（パスワードは8文字以上）'; return; }
        Q.busy(b, true); Q.post('/auth/register', { code: v('code'), name: v('name'), email: v('email'), password: f.elements.pw.value }).then(j => enter(j, b, err, { code: '招待コードが違うか、すでに使われています', exists: 'このメールは登録済みです。ログインしてください', email: 'メールの形式をご確認ください', password: 'パスワードは8文字以上です', name: 'お名前を入れてください', too_many: '試行が続きました。しばらく待ってください' }));
      }
    });
  };
  function enter(j, b, err, map) {
    if (!j.ok) { Q.busy(b, false); err.textContent = Q.errMsg(j, map); return; }
    if (j.user.role === 'coach') { location.href = '/coach'; return; }
    App.start();
  }
  App.acts.tryClient = () => Q.demo.start('client');
  App.acts.tryCoach = () => Q.demo.start('coach');
  App.acts.wmode = el => App.welcome(el.dataset.m);
  App.acts.demo = el => { const f = $('#w-f'); if (mode !== 'login') return; f.elements.email.value = el.dataset.e; f.elements.pw.value = 'quest-demo-2026'; f.requestSubmit(); };
  Q.fetchConfig = () => (Q._cfg = Q._cfg || Q.get('/config').then(j => !!(j && j.demo)));

  App.acts.apply = () => {
    Q.sheet(() => h`<div class="sheet-h"><h3>体験の申し込み</h3>${App.X}</div>
      <p class="lead" style="margin-bottom:14px">お名前とメールを送ると、コーチから招待コードをご連絡します。</p>
      <form id="ap-f" class="stack" novalidate>
        <label class="f"><span>お名前</span><input class="in" name="name" maxlength="60" autofocus></label>
        <label class="f"><span>メールアドレス</span><input class="in" name="email" type="email" inputmode="email"></label>
        <div><span class="f-label">気になるプラン</span><div class="chips" id="ap-plan">${[['undecided', 'まだ未定'], ['light', 'ライト ¥1,980'], ['standard', 'スタンダード ¥4,980'], ['premium', 'プレミアム ¥5,980'], ['solo', '単体 ¥5,000']].map((p, i) => h`<button type="button" class="chip${i ? '' : ' on'}" data-p="${p[0]}">${p[1]}</button>`)}</div></div>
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

  /* ============ 初回設定 ============ */
  const OB = { step: 0, due: '', goal: '', domain: '', blocker: '', branches: [], domains: [], max: 3, hier: { mid: '', year: '', month: '', week: '' }, taste: [], ans: {}, ti: 0 };
  const OBN = 7, TASTE_N = 8;
  const obMap = () => {
    const nodes = [{ id: 0, kind: 'goal', title: OB.goal, stars: 0 }].concat(OB.branches.map((b, i) => ({ id: i + 1, kind: 'branch', title: b.title || '（未入力）', stars: 0 })));
    const sz = Q.map.size();
    return h`<div class="ob-map"><div class="mapcard">${raw(Q.map.render({ goal: OB.goal || '最終的な姿', nodes, acts: [], W: sz.W, H: sz.H, interactive: false, view: sz.W < 700 ? [0, 60, 400, 340] : null }))}</div></div>`;
  };
  const HL = [['mid', '中長期の姿', '2〜3年後に目指す姿', '例）自分の事業が安定して続いている'], ['year', '今年の姿', '今年の終わりの姿', '例）定期的に通うお客様が30人いる'], ['month', '今月の姿', '今月の終わりの姿', '例）新規のお客様に4人会えている'], ['week', '今週の目標', '今週、進めること', '例）お客様への連絡とサービス説明の投稿']];
  const tasteCard = () => {
    const t = OB.taste[OB.ti]; if (!t) return '';
    return h`<div class="tcard-wrap"><p class="tcount"><b>${OB.ti + 1}</b> / ${OB.taste.length}</p><div class="tbar" role="progressbar" aria-valuemin="0" aria-valuemax="${OB.taste.length}" aria-valuenow="${OB.ti + 1}"><i style="width:${Math.round((OB.ti + 1) / OB.taste.length * 100)}%"></i></div>
      <div class="tcard" id="tcard"><p class="tq">${t.q}</p><div class="topts"><button class="topt a" data-do="obTaste" data-v="a"><span>${t.a[0]}</span></button><button class="topt b" data-do="obTaste" data-v="b"><span>${t.a[1]}</span></button></div>
      <p class="thint">いずれかを選んでください</p></div></div>`;
  };
  App.onboard = () => {
    const S = App.S, n = OB.step; let body;
    const prog = h`<div class="ob-prog">${Array.from({ length: OBN }, (_, i) => h`<i class="${i <= n ? 'on' : ''}"></i>`)}</div>`;
    if (n === 0) body = h`${obMap()}<h1 class="h1">${S.user.name}さん、<br>初期設定を行います。</h1>
      <p class="lead">目標と進め方の好みを登録します。所要時間は約5分です。登録内容は航海図とコーチのセッション準備に反映されます。</p>
      <p class="mute">提出した内容はコメント案の作成のためAIに送信されます。承認と返信はコーチが行います。</p>
      <div class="ob-foot"><button class="btn pri" data-do="obNext">設定を始める ${raw(Q.ic.arrow)}</button></div>`;
    if (n === 1) body = h`<p class="eyebrow">手順 1 / 5</p><h1 class="h1">最終的な姿を入力</h1><p class="lead">最終的に目指したい姿を一文で入力してください。</p>
      <label class="f"><span>最終的な姿</span><textarea class="in" id="ob-goal" maxlength="60" rows="3" placeholder="例）自分の事業で多くのお客様に価値を届けている">${OB.goal}</textarea></label><label class="f"><span>いつまでに（任意）</span><input class="in" type="date" id="ob-due" value="${OB.due}"></label><p class="err" id="ob-err"></p>
      <div class="ob-foot"><button class="btn" data-do="obBack">戻る</button><button class="btn pri" data-do="obNext">次へ</button></div>`;
    if (n === 2) body = h`<p class="eyebrow">手順 2 / 5</p><h1 class="h1">分野を選択</h1><p class="lead">近いものを1つ選んでください。テーマ案の作成に使います。</p>
      <div class="chips">${OB.domains.map(d => h`<button type="button" class="chip${OB.domain === d.key ? ' on' : ''}" data-do="obDomain" data-k="${d.key}">${d.label}</button>`)}</div>
      <label class="f"><span>現在、停滞していること（任意）</span><input class="in" id="ob-blocker" maxlength="24" value="${OB.blocker}" placeholder="例）営業の連絡"></label><p class="err" id="ob-err"></p>
      <div class="ob-foot"><button class="btn" data-do="obBack">戻る</button><button class="btn pri" data-do="obNext">テーマ案を作成</button></div>`;
    if (n === 3) body = h`<p class="eyebrow">手順 3 / 5</p><h1 class="h1">テーマの確認</h1><p class="lead">「${OB.goal}」に向けたテーマ（島）です。名称は変更できます。</p>
      <div id="ob-br">${OB.branches.map((b, i) => h`<div class="br-edit"><span class="br-n">${i + 1}</span><input class="in" maxlength="24" value="${b.title}" data-i="${i}" aria-label="テーマ${i + 1}の名称"></div>`)}</div>
      <p class="mute">テーマ（島）の数はプランにより最大${OB.max}件です。あとから変更できます。</p><p class="err" id="ob-err"></p>
      <div class="ob-foot"><button class="btn" data-do="obBack">戻る</button><button class="btn pri" data-do="obNext">次へ</button></div>`;
    if (n === 4) body = h`<p class="eyebrow">手順 4 / 5</p><h1 class="h1">目標の段階</h1><p class="lead">最終的な姿から今週の目標まで、順に具体的にします。空欄はあとから追加できます。各項目は1つ上の項目に紐づきます。</p>
      <div class="ladder-f"><div class="lf-row top"><span class="lf-k">最終的な姿</span><p>${OB.goal}</p></div>${HL.map(l => h`<label class="lf-row"><span class="lf-k">${l[1]}<small>${l[2]}</small></span><input class="in" data-h="${l[0]}" maxlength="80" value="${OB.hier[l[0]]}" placeholder="${l[3]}"></label>`)}</div>
      <p class="err" id="ob-err"></p><div class="ob-foot"><button class="btn" data-do="obBack">戻る</button><button class="btn pri" data-do="obNext">次へ</button></div>`;
    if (n === 5) body = h`<p class="eyebrow">手順 5 / 5</p><h1 class="h1">進め方の確認</h1><p class="lead">8問に1問ずつ答えます。途中でスキップできます。回答はコーチのセッション準備に反映されます。</p>
      <div id="tbox">${tasteCard()}</div><div class="ob-foot"><button class="btn" data-do="obBack">戻る</button><button class="btn ghost" data-do="obSkip">スキップ</button></div>`;
    if (n === 6) body = h`${obMap()}<h1 class="h1">設定が完了しました</h1><p class="lead">航海図ができました。続けて、今週の行動を1件決めます。</p>
      <div class="ob-foot"><button class="btn pri" data-do="obDone">行動を決める ${raw(Q.ic.arrow)}</button></div>`;
    Q.mount(root, h`<div class="ob">${prog}<div class="ob-body">${body}</div></div>`);
    const g = $('#ob-goal'); if (g && !('ontouchstart' in window)) g.focus(); scrollTo(0, 0);
    if (n === 5) bindSwipe();
  };
  const obErr = m => { const e = $('#ob-err'); if (e) e.textContent = m; };
  App.acts.obBack = () => { OB.step = Math.max(0, OB.step - 1); App.onboard(); };
  App.acts.obDomain = el => { OB.domain = el.dataset.k; $$('[data-do=obDomain]').forEach(b => b.classList.toggle('on', b === el)); };
  function bindSwipe() {
    const c = $('#tcard'); if (!c) return; let x0 = null;
    c.addEventListener('pointerdown', e => { if (e.target.closest('button') && e.pointerType === 'mouse') return; x0 = e.clientX; c.setPointerCapture && c.setPointerCapture(e.pointerId); c.style.transition = 'none'; });
    c.addEventListener('pointermove', e => { if (x0 == null) return; const dx = e.clientX - x0; c.style.transform = `translateX(${dx}px) rotate(${dx / 30}deg)`; c.classList.toggle('lean-a', dx < -30); c.classList.toggle('lean-b', dx > 30); });
    const end = e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; c.style.transition = ''; if (Math.abs(dx) > 70) pick(dx < 0 ? 'a' : 'b', dx < 0 ? -1 : 1); else { c.style.transform = ''; c.classList.remove('lean-a', 'lean-b'); } };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  }
  function pick(v, dir) {
    const t = OB.taste[OB.ti]; if (!t) return; OB.ans[t.id] = v;
    const c = $('#tcard'); if (c) { c.style.transform = `translateX(${(dir || (v === 'a' ? -1 : 1)) * 420}px) rotate(${(dir || (v === 'a' ? -1 : 1)) * 14}deg)`; c.style.opacity = '0'; }
    setTimeout(() => { OB.ti++; if (OB.ti >= OB.taste.length) return finishOb(); Q.mount($('#tbox'), tasteCard()); bindSwipe(); }, 180);
  }
  App.acts.obTaste = el => pick(el.dataset.v, 0);
  App.acts.obSkip = () => { OB.ans = {}; finishOb(); };
  function finishOb() {
    const box = $('#tbox'); if (box) Q.mount(box, h`<div class="skel"></div>`);
    Q.post('/c/onboard', { goal: OB.goal, domain: OB.domain, blocker: OB.blocker, branches: OB.branches, taste: OB.ans, hier: OB.hier, vision_due: OB.due || undefined }).then(j => { if (!j.ok) { Q.toast(Q.errMsg(j), 'error'); OB.step = 4; return App.onboard(); } Q.burst(); OB.step = 6; App.onboard(); });
  }
  App.acts.obNext = el => {
    const n = OB.step;
    if (n === 0) { Q.busy(el, true); return Promise.all([Q.get('/c/tree/domains'), Q.get('/c/taste')]).then(([j, t]) => { Q.busy(el, false); if (!j.ok || !t.ok) return Q.toast(Q.errMsg(j.ok ? t : j), 'error'); OB.domains = j.domains; OB.max = j.max; OB.taste = t.questions; OB.step = 1; App.onboard(); }); }
    if (n === 1) { OB.goal = $('#ob-goal').value.trim(); if (OB.goal.length < 2) return obErr('最終的な姿を一文で入力してください'); OB.due = ($('#ob-due') || {}).value || ''; if (OB.due && OB.due < App.S.today) return obErr('期限は今日より後の日付にしてください'); OB.step = 2; return App.onboard(); }
    if (n === 2) {
      if (!OB.domain) return obErr('分野を1つ選択してください'); OB.blocker = $('#ob-blocker').value.trim(); Q.busy(el, true);
      return Q.post('/c/tree/suggest', { domain: OB.domain, blocker: OB.blocker }).then(j => { Q.busy(el, false); if (!j.ok) return Q.toast(Q.errMsg(j), 'error'); OB.branches = j.branches; OB.max = j.max; OB.step = 3; App.onboard(); });
    }
    if (n === 3) {
      $$('#ob-br input').forEach(i => { OB.branches[+i.dataset.i].title = i.value.trim(); });
      OB.branches = OB.branches.filter(b => b.title); if (OB.branches.length < 2) return obErr('テーマは2件以上必要です');
      OB.step = 4; return App.onboard();
    }
    if (n === 4) { $$('[data-h]').forEach(i => { OB.hier[i.dataset.h] = i.value.trim(); }); OB.ti = 0; OB.ans = {}; OB.step = 5; return App.onboard(); }
  };
  App.acts.obDone = () => App.refresh().then(() => { location.hash = '#/home'; App.render(); setTimeout(() => App.acts.addAction(null), 450); });
})();
