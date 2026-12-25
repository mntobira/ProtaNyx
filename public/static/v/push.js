/* ProtaNyx 通知（プッシュ）のブラウザ側。クライアント画面とコーチ画面で共通。
   iPhoneは「ホーム画面に追加したアプリ」からだけ通知を受け取れる（iOS 16.4 以降）。許可の確認は、必ずボタンを押した直後に出す。 */
(function () {
  'use strict';
  const { h, raw } = Q;
  const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const base = role => (role === 'coach' ? '/k' : '/c');
  const unb64 = s => { const p = '='.repeat((4 - (s.length % 4)) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
  const b64u = buf => { let s = ''; new Uint8Array(buf).forEach(x => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const P = (Q.push = { ios, standalone, key: null });
  P.canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const getSub = () => navigator.serviceWorker.getRegistration().then(r => (r ? r.pushManager.getSubscription() : null)).catch(() => null);

  // いまの状態：ios-install / ios-old / unsupported / error / server-off / denied / off / on
  P.state = role => {
    if (ios() && !standalone()) return Promise.resolve({ s: 'ios-install' });
    if (!P.canPush()) return Promise.resolve({ s: ios() ? 'ios-old' : 'unsupported' });
    return Q.get(base(role) + '/push/status').then(st => {
      if (!st.ok) return { s: 'error' };
      P.key = st.key || null;
      if (!st.ready) return { s: 'server-off' };
      if (Notification.permission === 'denied') return { s: 'denied' };
      return getSub().then(sub => (Notification.permission === 'granted' && sub ? { s: 'on', devices: st.devices } : { s: 'off' }));
    });
  };

  // 通知をオンにする。ボタンを押した直後に呼ぶこと（許可の確認は、押した操作の中でしか出せない）
  P.enable = role => {
    if (!P.canPush()) return Promise.resolve({ ok: false, s: 'unsupported' });
    const ask = Notification.permission === 'default' ? Notification.requestPermission() : Promise.resolve(Notification.permission);
    return ask.then(async perm => {
      if (perm !== 'granted') return { ok: false, s: 'denied' };
      const k = P.key || (await Q.get(base(role) + '/push/key')).key;
      if (!k) return { ok: false, s: 'server-off' };
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      // 鍵が変わっていたら作り直す
      if (sub && sub.options && sub.options.applicationServerKey && b64u(sub.options.applicationServerKey) !== k) { await sub.unsubscribe(); sub = null; }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(k) });
      const r = await Q.post(base(role) + '/push/subscribe', sub.toJSON());
      return r.ok ? { ok: true } : { ok: false, s: 'server', j: r };
    }).catch(e => ({ ok: false, s: 'error', msg: String((e && e.message) || e) }));
  };
  P.disable = role => getSub().then(async sub => {
    if (sub) { await Q.post(base(role) + '/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
    return { ok: true };
  }).catch(() => ({ ok: false }));
  P.test = role => Q.post(base(role) + '/push/test');
  // ログアウト前：この端末の登録を、この人から外す（次にログインする人に、前の人の通知が届かないように）
  P.leave = role => (P.canPush() ? Promise.race([getSub().then(sub => (sub ? Q.post(base(role) + '/push/unsubscribe', { endpoint: sub.endpoint }) : null)), new Promise(r => setTimeout(r, 2500))]).catch(() => null) : Promise.resolve());
  // 起動時：許可済みなら、端末の登録をサーバーに合わせ直す（6時間に1回まで。配信サービス側で登録が変わっても追いつける）
  P.sync = role => {
    try {
      if (!P.canPush() || Notification.permission !== 'granted' || (ios() && !standalone())) return;
      const k = 'qpush-sync-' + role, last = +localStorage.getItem(k) || 0;
      if (Date.now() - last < 6 * 3600e3) return;
      getSub().then(sub => { if (sub) { localStorage.setItem(k, String(Date.now())); Q.post(base(role) + '/push/subscribe', sub.toJSON()); } });
    } catch (e) { /* 何もしない */ }
  };

  const X = () => raw('<button class="x" data-x aria-label="閉じる">' + Q.ic.x + '</button>');
  P.sheet = kind => {
    if (kind === 'denied') {
      return Q.sheet(() => h`<div class="sheet-h"><h3>通知がブロックされています</h3>${X()}</div>
        <p class="lead">いちど「許可しない」を選ぶと、端末の設定を変えるまで通知は使えません。次のとおりに直せます。</p>
        <ol class="steps"><li><b>iPhone</b>：設定アプリ → 通知 → ProtaNyx → 「通知を許可」をオン</li>
          <li><b>Android</b>：設定 → アプリ → ブラウザ（またはProtaNyx） → 通知 → オン</li>
          <li><b>パソコン</b>：アドレスバーの左の鍵のマーク → サイトの設定 → 通知 → 許可</li></ol>
        <p class="mute" style="margin-top:12px">直したら、このページを開き直して、もういちど「オンにする」を押してください。</p>`);
    }
    if (kind === 'other') {
      return Q.sheet(() => h`<div class="sheet-h"><h3>ホーム画面に追加</h3>${X()}</div>
        <ol class="steps"><li>ブラウザのメニュー（︙）を開きます。</li><li>「アプリをインストール」または「ホーム画面に追加」を選びます。</li><li>ホーム画面のアイコンから開きます。</li></ol>`);
    }
    return Q.sheet(() => h`<div class="sheet-h"><h3>iPhoneで通知を受け取る</h3>${X()}</div>
      <p class="lead">iPhoneでは、ホーム画面に追加したアプリだけが通知を受け取れます。はじめの1回だけ、次の4つを順に行ってください。</p>
      <ol class="steps">
        <li><b>共有ボタンを押す</b><br><span class="mute">ブラウザの共有ボタン（四角から上向きの矢印）を押します。Safariは画面の下、Chromeは画面の右上にあります。</span></li>
        <li><b>「ホーム画面に追加」を選ぶ</b><br><span class="mute">メニューを下へ動かすと見つかります。右上の「追加」を押します。</span></li>
        <li><b>ホーム画面のアイコンから開く</b><br><span class="mute">ブラウザではなく、ホーム画面にできた ProtaNyx のアイコンから開きます。</span></li>
        <li><b>もういちどログインして、通知をオンにする</b><br><span class="mute">ホーム画面のアプリは、ブラウザとログイン状態が別です。ログインしたら、ホームの案内か「設定」の「通知」から「オンにする」を押します。</span></li></ol>
      <p class="mute" style="margin-top:12px">共有メニューを開くと、この画面の下半分は隠れます。手順は、このボタンを押せばいつでも見直せます。</p>
      <p class="mute" style="margin-top:6px">iOS 16.4 以降が必要です。それより古いiPhoneでは、アプリ内のメッセージでお知らせします。</p>`);
  };

  // 設定行（クライアントの「設定」・コーチの「通知」で共通）。box は class="set-r" の入れ物
  const MSG = {
    on: '行動の30分前、セッションの前日と1時間前、ノートの期限、コーチからの返事をお知らせします。',
    off: '行動の30分前、セッションの前日と1時間前、ノートの期限、コーチからの返事をお知らせします。',
  };
  const COACH_MSG = 'クライアントからのメッセージと、提出された行動をお知らせします。';
  P.draw = (role, box) => {
    if (!box) return;
    const txt = role === 'coach' ? COACH_MSG : MSG.on, head = t => h`<b>通知</b>${t || ''}`;
    Q.mount(box, h`<div><b>通知</b><p class="mute">確認しています…</p></div>`);
    P.state(role).then(st => {
      if (!box.isConnected) return;
      const row = (tag, desc, btns) => Q.mount(box, h`<div>${head(tag)}<p class="mute">${desc}</p>${btns ? h`<div class="row wrap" style="gap:8px;margin-top:10px">${btns}</div>` : ''}</div>`);
      const btn = (a, label, cls) => h`<button class="btn sm${cls ? ' ' + cls : ''}" data-p="${a}">${label}</button>`;
      if (st.s === 'on') row(h` <span class="tag sun">オン</span>`, txt + (st.devices > 1 ? `（${st.devices}台の端末に届きます）` : ''), h`${btn('test', 'テスト送信')}${btn('off', 'オフにする', 'ghost')}`);
      else if (st.s === 'off') row('', txt, btn('on', 'オンにする', 'pri'));
      else if (st.s === 'denied') row(h` <span class="tag coral">ブロック中</span>`, '端末の設定で通知が許可されていません。', btn('help', '直しかたを見る'));
      else if (st.s === 'ios-install') row('', 'iPhoneでは、ホーム画面に追加したアプリから通知を受け取れます。', btn('guide', '手順を見る', 'pri'));
      else if (st.s === 'ios-old') row('', 'このiPhoneのiOSは通知に対応していません（iOS 16.4 以降が必要です）。いまはアプリ内のメッセージでお知らせします。');
      else if (st.s === 'server-off') row('', '通知の配信の設定が、まだ有効になっていません。いまはアプリ内のメッセージでお知らせします。');
      else if (st.s === 'unsupported') row('', 'この端末・ブラウザは通知に対応していません。');
      else row('', '状態を読み込めませんでした。', btn('again', 'もういちど読み込む'));
    });
    box.onclick = e => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      const a = b.dataset.p;
      if (a === 'guide') return P.sheet('ios');
      if (a === 'help') return P.sheet('denied');
      if (a === 'again') return P.draw(role, box);
      Q.busy(b, true);
      if (a === 'on') P.enable(role).then(r => { Q.busy(b, false); if (r.ok) Q.toast('通知をオンにしました。「テスト送信」で確かめられます'); else if (r.s === 'denied') { Q.toast('通知が許可されませんでした', 'error'); } else Q.toast('オンにできませんでした。しばらくしてからもう一度お試しください', 'error'); P.draw(role, box); });
      else if (a === 'off') P.disable(role).then(() => { Q.busy(b, false); Q.toast('通知をオフにしました'); P.draw(role, box); });
      else if (a === 'test') P.test(role).then(j => {
        Q.busy(b, false);
        if (j && j.ok && j.sent > 0) return Q.toast('テスト通知を送りました。数秒で届きます');
        if (j && j.status === 429) return Q.toast('続けて送りすぎです。少し待ってください', 'error');
        const d = j && j.devices && j.devices[0];
        Q.toast(d && d.removed ? 'この端末の登録が切れていました。いちどオフにして、もういちどオンにしてください' : '送れませんでした' + (d && d.status ? '（応答 ' + d.status + '）' : '') + '。管理者に連絡してください', 'error');
        P.draw(role, box);
      });
    };
  };

  // ホームの案内：通知をまだ決めていない人にだけ出す。閉じたら14日間は出さない。配信の準備ができていない間は出さない
  P.banner = (role, box, ready) => {
    if (!box || !ready) return;
    try { if (Date.now() - (+localStorage.getItem('qpush-dismiss-' + role) || 0) < 14 * 864e5) return; } catch (e) { /* 何もしない */ }
    P.state(role).then(st => {
      if (!box.isConnected || (st.s !== 'off' && st.s !== 'ios-install')) return;
      if (st.s === 'off' && Notification.permission !== 'default') return;
      const ins = st.s === 'ios-install';
      Q.mount(box, h`<div class="banner" style="margin-top:12px"><button type="button" class="bn-main" data-pb="${ins ? 'guide' : 'on'}"><span><b>${ins ? 'iPhoneで通知を受け取る' : '通知をオンにしませんか'}</b><br><span class="mute">${ins ? 'ホーム画面に追加すると、予定の30分前などにお知らせできます。' : '予定の30分前や、コーチからの返事をお知らせします。'}</span></span>${raw(Q.ic.arrow)}</button><button type="button" class="bn-x" data-pb="no" aria-label="この案内を閉じる">${raw(Q.ic.x)}</button></div>`);
      box.onclick = e => {
        const b = e.target.closest('[data-pb]'); if (!b) return;
        if (b.dataset.pb === 'no') { try { localStorage.setItem('qpush-dismiss-' + role, String(Date.now())); } catch (er) { /* 何もしない */ } box.innerHTML = ''; return; }
        if (b.dataset.pb === 'guide') return P.sheet('ios');
        Q.busy(b, true);
        P.enable(role).then(r => { Q.busy(b, false); if (r.ok) { box.innerHTML = ''; Q.toast('通知をオンにしました'); } else if (r.s === 'denied') { box.innerHTML = ''; Q.toast('通知が許可されませんでした。「設定」からいつでも変えられます', 'error'); } else Q.toast('オンにできませんでした', 'error'); });
      };
    });
  };

  // みんなのチャットの未読：入口に数を出し、増えたら画面内でも知らせる（端末の通知をオンにしていなくても気づけるように）
  let dmN = null, dmAt = 0;
  const paint = () => document.querySelectorAll('[data-dm]').forEach(a => {
    let b = a.querySelector('.badge');
    if (!dmN) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'badge'; a.appendChild(b); }
    if (b.textContent !== String(dmN)) b.textContent = String(dmN);
  });
  const dmPoll = () => {
    if (document.hidden || location.pathname.indexOf('/talk') === 0 || !document.querySelector('[data-dm]')) return;
    dmAt = Date.now();
    Q.get('/dm/unread').then(j => { if (!j || !j.ok) return; if (j.n > (dmN || 0)) Q.toast(j.from + 'さんからメッセージが届いています'); dmN = j.n; paint(); });
  };
  setInterval(() => { paint(); if (Date.now() - dmAt > 20000) dmPoll(); }, 1500);

  // 通知をタップしたとき、開いているアプリが画面を切り替える
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
    const d = e.data; if (!d || d.type !== 'go' || typeof d.url !== 'string') return;
    try { const u = new URL(d.url, location.origin); if (u.origin === location.origin && u.hash) location.hash = u.hash; } catch (err) { /* 何もしない */ }
  });
  // コーチ画面はこのファイルでサービスワーカーを登録する（クライアント画面は boot.js が登録）
  if (location.pathname.indexOf('/coach') === 0 && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) { try { navigator.serviceWorker.register('/sw.js'); } catch (e) { /* 何もしない */ } }
})();
