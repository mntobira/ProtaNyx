/* ProtaNyx クライアントアプリ: 目標 / 設定・連携 / 公開設定 / 通知 */
(function () {
  'use strict';
  const { h, raw, $, $$ } = Q, root = $('#root'), App = window.App, X = () => App.X;
  const skel = id => h`<div id="${id}"><div class="skel"></div></div>`;

  /* ---------- 目標（最終 → 中長期 → 今年 → 今月 → 今週 → 行動。各階層に複数の項目） ---------- */
  const LV = ['mid', 'year', 'month', 'week'], RANK = { mid: 1, year: 2, month: 3, week: 4 };
  const ymd = s => (s ? s.replace(/-/g, '/') : '');
  const plabel = (k, H) => k === 'mid' ? '期間は決めない' : k === 'year' ? H.year + '年' : k === 'month' ? +H.month.slice(5) + '月' : Q.md(H.week) + ' 〜 ' + Q.md(Q.addDays(H.week, 6));
  const prog = p => h`<span class="pg" title="承認された行動 / 登録した行動"><i><u style="width:${p.t ? Math.round(p.o / p.t * 100) : 0}%"></u></i><em>承認 ${p.o} / ${p.t}件</em></span>`;
  // 期限の前後チェック（送る前に知らせる。サーバーでも同じ確認をする）
  const dueWarn = (H, level, due, parent, vdue) => {
    const today = App.S.today, vd = vdue === undefined ? H.vision.due : vdue;
    if (level === 'vision') {
      if (!due) return '';
      if (due < today) return '期限は今日より後の日付にしてください。';
      const m = H.items.filter(i => i.level === 'mid' && i.due && i.due >= due)[0];
      return m ? '最終的な姿の期限は中長期の期限（' + ymd(m.due) + '）より後の日にしてください。' : '';
    }
    const p = parent ? H.items.find(x => x.id === +parent) : null, pd = p ? p.due_eff : level === 'mid' ? vd : '';
    if (due && due < today) return '期限は今日より後の日付にしてください。';
    if (!due || !pd) return '';
    if (level === 'mid' && !p && due >= pd) return '中長期の期限は最終的な姿の期限（' + ymd(pd) + '）より前の日にしてください。';
    if (due > pd) return '期限が' + (p ? '上位の目標' : '最終的な姿') + 'の期限（' + ymd(pd) + '）より後です。' + ymd(pd) + ' までの日にしてください。';
    return '';
  };
  const lvName = (H, k) => (H.levels.find(l => l.key === k) || {}).label || '';

  App.views.goals = () => {
    Q.mount(root, App.shell('goals', h`${App.head('', '目標', '最終的な姿から今週の行動までのつながりを、見たり直したりできます。')}${skel('gl-box')}`));
    drawGoals();
  };
  const drawGoals = () => Q.get('/c/hierarchy').then(j => {
    const b = $('#gl-box'); if (!b) return; if (!j.ok) return Q.mount(b, App.empty('note', '読み込めませんでした。'));
    App.H = j; const v = j.vision;
    Q.mount(b, h`<section class="card gl-vision"><p class="gl-k">最終的な姿</p><h2 class="gl-vt">${v.title || '未設定'}</h2>
        <p class="mute">${v.due ? '期限 ' + ymd(v.due) : '期限は未設定です'}</p>${prog(v.progress)}
        <button class="btn sm" data-do="visionEdit">${raw(Q.ic.edit)} 最終的な姿を編集</button></section>
      ${LV.map(k => {
        const list = j.items.filter(i => i.level === k), full = list.length >= j.maxPerLevel;
        return h`<section class="gl-lv" aria-label="${lvName(j, k)}"><div class="gl-lh"><h2>${lvName(j, k)}</h2><small>${plabel(k, j)}</small></div>
          ${list.length ? list.map(i => {
            const p = i.parent_id ? j.items.find(x => x.id === i.parent_id) : null;
            return h`<article class="gl-it"><button class="gl-main" data-do="isle" data-id="${i.id}"><b>${i.title}</b>
              <span class="mute">${p ? '上位：' + p.title : k === 'mid' ? '上位：最終的な姿' : '上位：未設定'}　期限 ${ymd(i.due_eff) || '未設定'}</span>${prog(i.progress)}</button>
              <button class="btn sm ghost" data-do="goalEdit" data-id="${i.id}">編集</button></article>`;
          }) : h`<p class="mute gl-none">まだ項目がありません。</p>`}
          <button class="btn sm" data-do="goalEdit" data-level="${k}" ${full ? 'disabled' : ''}>${raw(Q.ic.plus)} ${lvName(j, k)}を追加${full ? '（上限）' : ''}</button></section>`;
      })}
      <section class="gl-lv"><div class="gl-lh"><h2>今週の行動</h2><small>${j.actions.length}件</small></div>
        ${j.actions.length ? j.actions.map(a => { const g = a.goal_id ? j.items.find(x => x.id === a.goal_id) : null; return h`<p class="gl-act"><span class="tag ${a.status === 'approved' ? 'sun' : ''}">${({ approved: '承認', submitted: '確認待ち', planned: '予定', returned: '差し戻し' })[a.status]}</span> ${a.title}<small class="mute"> ${g ? '／' + g.title : '／目標の紐づけなし'}</small></p>`; }) : h`<p class="mute gl-none">今週の行動は未登録です。</p>`}
        <button class="btn pri sm" data-do="addAction">${raw(Q.ic.plus)} 行動を決める</button></section>`);
  });

  App.acts.visionEdit = () => {
    Q.closeSheets(); const v = App.H.vision;
    Q.sheet(() => h`<div class="sheet-h"><h3>最終的な姿</h3>${X()}</div>
      <form id="vs-f" class="stack" novalidate><label class="f"><span>最終的な姿（60字まで）</span><textarea class="in" name="title" rows="2" maxlength="60">${v.title}</textarea></label>
      <label class="f"><span>期限</span><input class="in date" type="date" name="due" value="${v.due || ''}"></label>
      <p class="err" id="vs-err" role="alert"></p><button class="btn pri block" type="submit">保存</button></form>`);
    const f = $('#vs-f'), err = $('#vs-err');
    f.addEventListener('submit', e => {
      e.preventDefault(); const w = dueWarn(App.H, 'vision', f.elements.due.value); if (w) return (err.textContent = w);
      err.textContent = ''; const b = $('button[type=submit]', f); Q.busy(b, true);
      Q.put('/c/vision', { title: f.elements.title.value, due: f.elements.due.value || null }).then(r => {
        Q.busy(b, false); if (!r.ok) return (err.textContent = r.message || Q.errMsg(r));
        Q.closeSheets(); Q.toast('保存しました'); App.refresh().then(() => App.render(true));
      });
    });
  };

  App.acts.goalEdit = el => {
    const H = App.H, id = el.dataset.id ? +el.dataset.id : null, it = id ? H.items.find(x => x.id === id) : null, level = it ? it.level : el.dataset.level;
    Q.closeSheets();
    // 上位に選べるのは自分より上の階層の項目
    const ups = H.items.filter(x => RANK[x.level] < RANK[level] && x.id !== id);
    const def = it ? it.parent_id : (ups.filter(x => RANK[x.level] === Math.max(0, ...ups.map(y => RANK[y.level]))).length === 1 ? ups.filter(x => RANK[x.level] === Math.max(...ups.map(y => RANK[y.level])))[0].id : null);
    Q.sheet(() => h`<div class="sheet-h"><h3>${lvName(H, level)}${it ? 'を編集' : 'を追加'}</h3>${X()}</div>
      <form id="gi-f" class="stack" novalidate><label class="f"><span>内容（80字まで）</span><textarea class="in" name="title" rows="2" maxlength="80">${it ? it.title : ''}</textarea></label>
      <label class="f"><span>期限<small class="mute">（空欄なら ${level === 'mid' ? '最終的な姿の期限まで' : '期間の終わりまで'}）</small></span><input class="in date" type="date" name="due" value="${it && it.due ? it.due : ''}"></label>
      ${level === 'mid' ? h`<p class="mute">上位は最終的な姿です。</p>` : h`<label class="f"><span>上位の目標</span><select class="in" name="parent"><option value="">選ばない</option>${ups.map(x => h`<option value="${x.id}"${x.id === def ? raw(' selected') : ''}>${lvName(H, x.level)}：${x.title}</option>`)}</select></label>`}
      <p class="err" id="gi-err" role="alert"></p><button class="btn pri block" type="submit">保存</button>
      ${it ? h`<button class="btn block ghost" type="button" data-del>${raw(Q.ic.x)} この項目を削除</button>` : ''}</form>`);
    const f = $('#gi-f'), err = $('#gi-err');
    f.addEventListener('submit', e => {
      e.preventDefault(); const w = dueWarn(H, level, f.elements.due.value, f.elements.parent ? f.elements.parent.value : null); if (w) return (err.textContent = w);
      err.textContent = ''; const b = $('button[type=submit]', f); Q.busy(b, true);
      const o = { title: f.elements.title.value, due: f.elements.due.value || null }; if (f.elements.parent) o.parent_id = f.elements.parent.value || null;
      (it ? Q.put('/c/goals/' + id, o) : Q.post('/c/goals', Object.assign({ level }, o))).then(r => {
        Q.busy(b, false); if (!r.ok) return (err.textContent = r.message || Q.errMsg(r));
        Q.closeSheets(); Q.toast('保存しました'); App.refresh().then(() => App.render(true));
      });
    });
    const d = $('[data-del]', f);
    if (d) d.addEventListener('click', () => {
      if (!confirm('この項目を削除します。紐づく行動は残り、紐づけだけが外れます。よろしいですか？')) return;
      Q.del('/c/goals/' + id).then(r => { if (!r.ok) return (err.textContent = r.message || Q.errMsg(r)); Q.closeSheets(); Q.toast('削除しました'); App.refresh().then(() => App.render(true)); });
    });
  };

  /* 島（目標）をタップ：上位・下位・行動・提出内容・コーチのコメント */
  const STL = { approved: '承認', submitted: '確認待ち', planned: '予定', returned: '差し戻し' };
  // 最終的な姿の島（id=v）：中長期の目標の一覧と全体の進み具合
  const visionSheet = () => {
    const H = App.H, v = H.vision, mids = H.items.filter(i => i.level === 'mid');
    Q.sheet(() => h`<div class="sheet-h"><h3>最終的な姿</h3>${X()}</div><p class="gl-k">最終的な姿</p><h2 class="gl-vt">${v.title || '未設定'}</h2>
      <p class="mute">${v.due ? '期限 ' + ymd(v.due) : '期限は未設定です'}</p>${prog(v.progress)}
      ${mids.length ? h`<p class="f-label" style="margin-top:14px">下位の目標（中長期）</p>${mids.map(c => h`<button class="gl-sub" data-do="isle" data-id="${c.id}"><span class="tag">中長期</span> ${c.title}</button>`)}` : h`<p class="mute" style="margin-top:14px">中長期の目標はまだありません。</p>`}
      <button class="btn pri block" style="margin-top:16px" data-do="addAction">${raw(Q.ic.plus)} 行動を決める</button>
      <button class="btn block" style="margin-top:8px" data-do="visionEdit">最終的な姿を編集</button>`);
  };
  App.acts.isle = el => {
    if (el.dataset.id === 'v') { if (App.H) return visionSheet(); return Q.get('/c/hierarchy').then(j => { if (j.ok) { App.H = j; visionSheet(); } }); }
    const id = +el.dataset.id; if (!id) return;
    Q.sheet(() => h`<div class="sheet-h"><h3>目標の詳細</h3>${X()}</div><div id="is-box"><div class="skel"></div></div>`);
    Q.get('/c/goals/' + id + '/detail').then(j => {
      const b = $('#is-box'); if (!b) return; if (!j.ok) return Q.mount(b, h`<p class="err">読み込めませんでした</p>`);
      const it = j.item, H = App.H, nm = k => (H && H.levels.find(l => l.key === k) || {}).label || '';
      const done = j.actions.filter(a => a.status === 'approved').length;
      Q.mount(b, h`<p class="gl-k">${nm(it.level)}</p><h2 class="gl-vt">${it.title}</h2>
        <p class="mute">${j.parent ? '上位：' + j.parent.title : '上位：最終的な姿'}${it.due ? '　期限 ' + ymd(it.due) : ''}</p>
        <p class="mute" style="margin-top:6px">承認 ${done} / ${j.actions.length}件</p>
        ${j.children.length ? h`<p class="f-label" style="margin-top:14px">下位の目標</p>${j.children.map(c => h`<button class="gl-sub" data-do="isle" data-id="${c.id}"><span class="tag">${nm(c.level)}</span> ${c.title}</button>`)}` : ''}
        <p class="f-label" style="margin-top:14px">行動と提出内容</p>
        ${j.actions.length ? j.actions.map(a => h`<article class="ev"><div class="ev-h"><b>${a.title}</b><span class="tag ${a.status === 'approved' ? 'sun' : a.status === 'returned' ? 'coral' : ''}">${STL[a.status]}</span></div>
          <p class="mute">${Q.at(a.scheduled_at)}・${a.minutes}分</p>
          ${a.sub_text ? h`<p class="ev-t"><span class="tag">提出</span>${a.sub_text}</p>` : ''}
          ${a.sub_url && /^https?:\/\//i.test(a.sub_url) ? h`<p class="ev-t"><span class="tag">URL</span><a class="link" href="${a.sub_url}" target="_blank" rel="noopener noreferrer">${a.sub_url}</a></p>` : ''}
          ${a.review_comment && a.status !== 'submitted' ? h`<p class="ev-t fb"><span class="tag sun">コーチ</span>${a.review_comment}</p>` : ''}</article>`) : h`<p class="mute">この目標に紐づく行動はまだありません。</p>`}
        <button class="btn pri block" style="margin-top:16px" data-do="addAction" data-goal="${it.id}">${raw(Q.ic.plus)} この目標の行動を決める</button>
        <button class="btn block" style="margin-top:8px" data-do="goalEdit" data-id="${it.id}">内容・期限・上位を編集</button>`);
    });
  };

  /* ---------- 進捗の公開（同意が先。初期は非公開） ---------- */
  App.acts.shareSheet = () => {
    const on = !!App.S.share;
    Q.sheet(() => h`<div class="sheet-h"><h3>進捗の公開</h3>${X()}</div>
      <p class="lead" style="margin-bottom:12px">公開すると、同じく公開しているメンバーに次の情報だけが見えます。</p>
      <ul class="rs"><li>ニックネーム（実名は表示しません）</li><li>最終的な目標（短く要約した一文）</li><li>今週の取り組み分野</li></ul>
      <p class="mute" style="margin:12px 0">行動の内容、提出物、ノート、コーチとのやり取り、順位や回数は表示されません。公開しない場合、他のメンバーの情報も見られません。いつでも変更できます。</p>
      <div class="seg" role="group" aria-label="公開の設定"><button class="${on ? '' : 'on'}" data-do="shareSet" data-v="0">公開しない</button><button class="${on ? 'on' : ''}" data-do="shareSet" data-v="1">公開する</button></div>`);
  };
  App.acts.shareSet = el => {
    const v = el.dataset.v === '1'; Q.put('/c/share', { share: v }).then(j => {
      if (!j.ok) return Q.toast(Q.errMsg(j), 'error'); App.S.share = v; App.S.shareAsked = true; Q.closeSheets(); Q.toast(v ? '公開に設定しました' : '公開しない設定にしました');
      if (App.tab === 'together') App.views.together(); else if (App.tab === 'set') App.views.set();
    });
  };

  /* ---------- 好みアンケートの再編集 ---------- */
  App.acts.tasteEdit = () => {
    Q.get('/c/taste').then(j => {
      if (!j.ok) return Q.toast('読み込めませんでした', 'error'); const ans = Object.assign({}, j.answers);
      Q.sheet(() => h`<div class="sheet-h"><h3>好み・進め方</h3>${X()}</div><p class="mute" style="margin-bottom:12px">コーチのセッション準備に使われます。</p>
        <form id="ts-f" class="stack">${j.questions.map(q => h`<div><span class="f-label">${q.q}</span><div class="chips" data-q="${q.id}">${q.a.map((t, i) => h`<button type="button" class="chip${ans[q.id] === (i ? 'b' : 'a') ? ' on' : ''}" data-v="${i ? 'b' : 'a'}">${t}</button>`)}</div></div>`)}
        <button class="btn pri block" type="submit">保存</button></form>`);
      const f = $('#ts-f');
      f.addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; const p = b.parentNode; ans[p.dataset.q] = b.dataset.v; $$('.chip', p).forEach(c => c.classList.toggle('on', c === b)); });
      f.addEventListener('submit', e => { e.preventDefault(); const b = $('button[type=submit]', f); Q.busy(b, true); Q.put('/c/taste', { answers: ans }).then(r => { Q.busy(b, false); if (!r.ok) return Q.toast(Q.errMsg(r), 'error'); App.S.taste = r.taste.answered; Q.closeSheets(); Q.toast('保存しました'); if (App.tab === 'set') App.views.set(); }); });
    });
  };

  /* ---------- 通知（PWA / プッシュ） ---------- */
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; if (App.tab === 'set') App.views.set(); });
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const b64 = s => { const p = '='.repeat((4 - (s.length % 4)) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
  App.acts.install = () => {
    if (deferred) { deferred.prompt(); deferred.userChoice.finally(() => { deferred = null; }); return; }
    Q.sheet(() => h`<div class="sheet-h"><h3>ホーム画面に追加</h3>${X()}</div>
      <ol class="steps">${isIos() ? h`<li>Safariでこのページを開きます。</li><li>下部の共有ボタン（□↑）を押します。</li><li>「ホーム画面に追加」を選びます。</li><li>ホーム画面のアイコンから起動します。</li>`
        : h`<li>ブラウザのメニュー（︙）を開きます。</li><li>「アプリをインストール」または「ホーム画面に追加」を選びます。</li><li>ホーム画面のアイコンから起動します。</li>`}</ol>
      <p class="mute" style="margin-top:12px">iPhoneは iOS 16.4 以降でホーム画面に追加したアプリのみ通知を受け取れます。</p>`);
  };
  App.acts.pushOn = el => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return Q.toast('この端末・ブラウザは通知に対応していません', 'error');
    if (isIos() && !standalone()) return App.acts.install();
    Q.busy(el, true);
    Q.get('/c/push/key').then(k => {
      if (!k.ok || !k.ready) { Q.busy(el, false); return Q.toast('通知の配信設定はまだ有効化されていません。現在はアプリ内のメッセージでお知らせします', 'error'); }
      return Notification.requestPermission().then(p => { if (p !== 'granted') throw new Error('denied'); return navigator.serviceWorker.ready; })
        .then(reg => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(k.key) }))
        .then(sub => Q.post('/c/push/subscribe', sub.toJSON())).then(r => { Q.busy(el, false); Q.toast(r.ok ? '通知を有効にしました' : '登録に失敗しました', r.ok ? '' : 'error'); if (App.tab === 'set') App.views.set(); });
    }).catch(() => { Q.busy(el, false); Q.toast('通知が許可されませんでした', 'error'); });
  };

  /* ---------- カレンダー連携 ---------- */
  App.acts.calOpen = () => {
    Q.sheet(() => h`<div class="sheet-h"><h3>カレンダー連携</h3>${X()}</div><div id="cal-box"><div class="skel"></div></div>`);
    Q.get('/c/calendar/link').then(j => calDraw(j));
  };
  const calDraw = j => {
    const box = $('#cal-box'); if (!box) return; if (!j.ok) return Q.mount(box, h`<p class="err">読み込めませんでした</p>`);
    Q.mount(box, h`<p class="lead" style="margin-bottom:12px">行動予定とセッションがカレンダーアプリに反映されます。反映までの時間はアプリにより異なり、数時間から1日ほどかかることがあります。日程の変更はこのアプリで行ってください。</p>
      <div class="stack">${j.temp ? h`<div class="card tint" style="padding:14px"><p class="mute" style="margin:0">いまは開発用の仮のURLのため、購読の設定は表示していません。本番のURLで公開されたら、ここから購読できます。</p></div>` : h`<a class="btn pri block" href="${j.google}" target="_blank" rel="noopener noreferrer">${raw(Q.ic.cal)} Googleカレンダーに追加</a>
        <a class="btn block" href="${j.webcal}">${raw(Q.ic.cal)} iPhone・Mac・Outlookで購読</a>
        <div class="card tint" style="padding:14px"><p class="f-label">購読URL（他のアプリ用）</p><p class="mono" id="cal-url">${j.https}</p><div class="row wrap" style="margin-top:10px;gap:8px"><button class="btn sm" data-do="copyText" data-src="#cal-url">URLをコピー</button><button class="btn sm ghost" data-do="calReset">URLを再発行</button></div></div>
        <p class="mute">URLを知っている人は予定を閲覧できます。他人に共有しないでください。再発行したら、前のURLは使えなくなります。</p>`}
        <a class="link" href="/api/c/calendar.ics" download="protanyx-week.ics">今週ぶんのファイルをダウンロード（反映は一度だけ）</a></div>`);
  };
  App.acts.calReset = () => { if (!confirm('URLを再発行します。以前のURLは使えなくなります。よろしいですか？')) return; Q.post('/c/calendar/link').then(j => { calDraw(j); if (j.ok) Q.toast('再発行しました'); }); };
  App.acts.copyText = el => {
    const t = $(el.dataset.src).textContent; const ok = () => Q.toast('コピーしました');
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, () => Q.toast('コピーできませんでした', 'error')); else { const r = document.createRange(); r.selectNodeContents($(el.dataset.src)); getSelection().removeAllRanges(); getSelection().addRange(r); Q.toast('選択しました。コピーしてください'); }
  };

  /* ---------- 設定・連携 ---------- */
  App.views.set = () => {
    const S = App.S, chat = S.chat && S.chat.mode !== 'none', perm = 'Notification' in window ? Notification.permission : 'unsupported';
    const row = (t, d, btn) => h`<div class="set-r"><div><b>${t}</b><p class="mute">${d}</p></div>${btn}</div>`;
    Q.mount(root, App.shell('set', h`${App.head('', '設定', S.user.name + 'さん・' + S.plan.label + 'プラン（月額 ¥' + S.plan.price.toLocaleString() + '）')}
      <div class="sec" style="margin-top:6px"><h2 class="h2">連携</h2></div>
      <section class="card set">${row('はじめのガイド', '目標と行動の決め方を4枚で見直せます。', h`<button class="btn sm" data-do="tour">見る</button>`)}
        ${row('カレンダー', '行動予定をカレンダーアプリに反映します（購読）。', h`<button class="btn sm" data-do="calOpen">設定</button>`)}
        ${row('ホーム画面に追加', standalone() ? 'ホーム画面から起動しています。' : 'アプリとして起動でき、通知も受け取れます。', standalone() ? h`<span class="tag sun">設定済み</span>` : h`<button class="btn sm" data-do="install">手順を見る</button>`)}
        ${row('通知', perm === 'granted' ? 'この端末では通知が許可されています。' : '行動の30分前、ノートの期限、セッション前日と1時間前、コーチのコメントをお知らせします。', perm === 'granted' ? h`<span class="tag sun">許可済み</span>` : h`<button class="btn sm" data-do="pushOn">有効にする</button>`)}</section>
      <div class="sec"><h2 class="h2">プライバシー</h2></div>
      <section class="card set">${row('進捗の公開', S.share ? '公開中です。ニックネーム・目標の要約・今週の取り組み分野のみ表示されます。' : '公開していません（初期設定）。', h`<button class="btn sm" data-do="shareSheet">${S.share ? '設定を変更' : '設定する'}</button>`)}
        ${row('AIの利用について', App.AI_NOTE + '送信するのはコメント案の作成に必要な範囲の記録です。', '')}</section>
      <div class="sec"><h2 class="h2">プロフィール</h2></div>
      <section class="card set">${row('目標', '最終的な姿から今週の目標までを編集します。', h`<a class="btn sm" href="#/goals">開く</a>`)}
        ${row('テーマ（島）', '行動を分類するテーマの追加・名称変更を行います。', h`<button class="btn sm" data-do="editTree">編集</button>`)}
        ${row('好み・進め方', S.taste ? `${S.taste}問に回答済みです。セッションの準備に使われます。` : '未回答です。回答するとセッションの準備に使われます。', h`<button class="btn sm" data-do="tasteEdit">${S.taste ? '見直す' : '回答する'}</button>`)}
        ${row('パスワード', 'ログイン用パスワードを変更します。', h`<button class="btn sm" data-do="pwSheet">変更</button>`)}</section>
      <div class="sec"><h2 class="h2">アカウント</h2></div>
      <section class="card set">${row('プラン', 'プランの変更はコーチにご連絡ください。', chat ? h`<a class="btn sm" href="#/chat">相談する</a>` : '')}
        ${row('ログアウト', 'この端末からログアウトします。', h`<button class="btn sm ghost" data-do="logout">ログアウト</button>`)}</section>`));
  };
})();
