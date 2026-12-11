/* ProtaNyx クライアントアプリ: ホーム（次にやる1件・航海図・今週） */
(function () {
  'use strict';
  const { h, raw, $, $$ } = Q, root = $('#root'), App = window.App;
  const X = () => App.X;
  const greet = S => { const hr = +S.now.slice(11, 13); return hr < 5 ? 'まだ夜ですね' : hr < 11 ? 'おはようございます' : hr < 18 ? 'こんにちは' : 'おつかれさまです'; };
  const open = a => a.status === 'planned' || a.status === 'returned';
  const AI_NOTE = '提出内容はコメント案の作成のためAIに送信されます。承認と返信はコーチが行います。';
  App.AI_NOTE = AI_NOTE;

  /* 状態の表示（本人には「確認待ち」「承認」「差し戻し」だけを見せる） */
  const STATE = { planned: ['予定', ''], submitted: ['確認待ち', 'sea'], approved: ['承認', 'sun'], returned: ['差し戻し', 'coral'] };

  App.actCard = (a, S, opt) => {
    opt = opt || {};
    const due = open(a) && a.scheduled_at.slice(0, 10) === S.today, late = a.status === 'planned' && a.scheduled_at < S.now, st = STATE[a.status] || STATE.planned;
    return h`<article class="act is-${a.status}${due ? ' is-due' : ''}" data-id="${a.id}">
      <div class="stamp" aria-hidden="true">${raw(Q.starSvg())}</div>
      <div><h3 class="act-t">${a.title}</h3>
        <p class="act-m"><span class="tag ${st[1]}">${st[0]}</span><span>${raw(Q.ic.clock)}${Q.at(a.scheduled_at)}・${a.minutes}分</span><span>${raw(Q.ic.pin)}${a.place}</span>
          ${a.node_title ? h`<span class="tag sun">${a.node_title}</span>` : ''}${a.resched ? h`<span class="tag">日程変更 ${a.resched}回</span>` : ''}${late ? h`<span class="tag coral">予定時刻を過ぎています</span>` : ''}</p>
        ${a.status === 'submitted' ? h`<p class="act-note sea">提出済みです。コーチが確認すると、結果がここに表示されます。</p>` : ''}
        ${a.status === 'approved' && a.review_comment ? h`<p class="act-note"><b class="cm-h">コーチのコメント</b>${a.review_comment}</p>` : ''}
        ${a.status === 'returned' ? h`<p class="act-note rose"><b class="cm-h">差し戻し</b>${a.review_comment || '内容を修正して、再提出してください。'}</p>` : ''}
        ${open(a) && !opt.readonly ? h`<div class="act-btns">
          <button class="btn pri sm" data-do="submitAct" data-id="${a.id}">${a.status === 'returned' ? 'もう一度提出する' : '完了を提出する'}</button>
          <button class="btn sm" data-do="reschedAct" data-id="${a.id}">日程を変更</button>
          <a class="btn sm ghost" href="/api/c/actions/${a.id}/ics" download="protanyx-action.ics">${raw(Q.ic.cal)} カレンダーに追加</a>
          ${a.status === 'planned' ? h`<button class="btn sm ghost" data-do="delAct" data-id="${a.id}">${raw(Q.ic.x)} 削除</button>` : ''}</div>` : ''}
      </div></article>`;
  };

  /* 次にやる1件（ホームの最初に表示） */
  const pickNext = S => S.actions.filter(open).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))[0] || null;
  const nextCard = S => {
    const a = pickNext(S), wait = S.actions.filter(x => x.status === 'submitted').length;
    if (!a) return h`<section class="next none" aria-label="次にやること"><p class="next-k">次にやること</p>
      <p class="next-t">${wait ? '提出済みの行動はコーチの確認待ちです。' : '予定している行動はありません。'}</p>
      <div class="act-btns"><button class="btn pri" data-do="addAction">${raw(Q.ic.plus)} 行動を決める</button></div></section>`;
    const late = a.status === 'planned' && a.scheduled_at < S.now;
    return h`<section class="next${late ? ' late' : ''}" aria-label="次にやること"><p class="next-k">次にやること${a.status === 'returned' ? '（差し戻し）' : ''}</p>
      <h2 class="next-t">${a.title}</h2>
      <p class="act-m"><span>${raw(Q.ic.clock)}${Q.at(a.scheduled_at)}・${a.minutes}分</span><span>${raw(Q.ic.pin)}${a.place}</span>${a.node_title ? h`<span class="tag sun">${a.node_title}</span>` : ''}${late ? h`<span class="tag coral">予定時刻を過ぎています</span>` : ''}</p>
      ${a.status === 'returned' && a.review_comment ? h`<p class="act-note rose"><b class="cm-h">差し戻し</b>${a.review_comment}</p>` : ''}
      <div class="act-btns"><button class="btn pri" data-do="submitAct" data-id="${a.id}">${a.status === 'returned' ? 'もう一度提出する' : '完了を提出する'}</button><button class="btn" data-do="reschedAct" data-id="${a.id}">日程を変更</button></div>
      ${wait ? h`<p class="mute" style="margin-top:10px">${wait}件がコーチの確認待ちです。</p>` : ''}</section>`;
  };

  /* 航海図／目標の島 */
  App.mapMode = App.mapMode || 'route';
  App.islandOpts = () => {
    const H = App.H, S = App.S, sz = Q.map.size();
    const themes = S.nodes.filter(n => n.kind === 'branch').map(n => ({ id: n.id, title: n.title, stars: n.stars || 0, t: (n.stars || 0) + S.actions.filter(a => a.node_id === n.id && a.status !== 'approved').length }));
    return { vision: H.vision, items: H.items, themes, actions: H.actions, W: sz.W < 700 ? 400 : 760, interactive: true };
  };
  App.acts.mapMode = el => { App.mapMode = el.dataset.m; App.views.home(); };
  App.drawTree = box => Q.get('/c/hierarchy').then(j => { if (!box || !j.ok) return; App.H = j; Q.mount(box, raw(Q.map.renderTree(App.islandOpts()))); });


  /* ホーム：他のページと同じ左サイドバー。右は「道具の列」＋地図。道具の列は通常の流れに置き、地図に重ねない */
  const HP = { h: 224, dock: 66 };
  const legend = () => h`<p class="legend" aria-label="旗の見方（地図と今週の欄で共通）"><span>${raw(Q.flagSvg('ok'))}承認</span><span>${raw(Q.flagSvg('wt'))}確認待ち</span><span>${raw(Q.flagSvg('pl'))}予定</span></p>`;
  App.homeShell = (S, inner) => {
    const chat = S.chat && S.chat.mode !== 'none', unread = chat && S.chat.unread;
    document.body.classList.add('hm');
    return h`<div class="app hmx">
      ${App.side('home')}
      <div class="hm-main">
        <header class="hm-top">${legend()}
          <div class="hm-tools"><div class="seg mode" role="tablist" aria-label="表示の切り替え"><button role="tab" aria-selected="${App.mapMode === 'route'}" class="${App.mapMode === 'route' ? 'on' : ''}" data-do="mapMode" data-m="route">${raw(Q.ic.map)} 航海図</button><button role="tab" aria-selected="${App.mapMode === 'tree'}" class="${App.mapMode === 'tree' ? 'on' : ''}" data-do="mapMode" data-m="tree">${raw(Q.ic.flag)} 目標の島</button></div>
            <button class="btn sm" data-do="mapStory">${raw(Q.ic.book)}<span>航海の記録</span></button><button class="btn sm pri hm-add" data-do="addAction">${raw(Q.ic.plus)}<span>行動を決める</span></button></div></header>
        <div class="hm-stage">
          <div class="hm-map" id="hm-map" role="region" aria-label="航海図"><div class="skel mapskel"></div></div>
          <aside class="hm-panel" id="hm-panel" aria-label="今日の行動">
            <button class="hm-grip" data-do="hmToggle" aria-expanded="false" aria-label="パネルを広げる・たたむ"><i></i></button>
            <div class="hm-in">${inner}</div></aside>
        </div>
      </div>
      ${App.dock('home', null, unread)}</div>`;
  };
  App.acts.hmToggle = el => { const p = $('#hm-panel'); if (!p) return; const o = p.classList.toggle('open'); el.setAttribute('aria-expanded', String(o)); if (!o) p.scrollTop = 0, $('.hm-in', p).scrollTop = 0; };
  App.drawHomeMap = () => {
    const box = $('#hm-map'), S = App.S; if (!box || !S) return;
    const pc = innerWidth >= 900, panel = $('#hm-panel'), left = box.getBoundingClientRect().left;
    const padL = pc ? Math.round(panel.getBoundingClientRect().right - left + 12) : 0;
    if (App.mapMode === 'tree') {
      Q.mount(box, h`<div class="hm-tree" id="tree-box" style="padding-left:${padL ? padL + 4 : 0}px"><div class="skel"></div></div>`); box.classList.add('tree'); App.drawTree($('#tree-box')); return;
    }
    box.classList.remove('tree');
    const W = box.clientWidth || innerWidth, H = box.clientHeight || innerHeight;
    const safeB = pc ? 0 : HP.h + HP.dock + 14;
    Q.mount(box, raw(Q.map.render({ goal: S.goal, nodes: S.nodes, acts: S.actions, W, H, pad: padL, safeB, safeT: 0, week: { done: S.weekDone, total: S.weekTotal }, interactive: true })));
  };
  let rsT = 0; window.addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => { if (document.body.classList.contains('hm') && $('#hm-map') && App.mapMode !== 'tree') App.drawHomeMap(); }, 200); });

  App.views.home = () => {
    const S = App.S, wk = S.actions.filter(a => a.week_start === S.weekStart), nx = S.actions.filter(a => a.week_start === S.nextWeek);
    const todayLeft = wk.filter(a => a.scheduled_at.slice(0, 10) === S.today && open(a)).length;
    const line = !S.weekTotal ? '今週の行動が未登録です。' : S.weekDone === S.weekTotal ? '今週の予定はすべて承認されました。' : todayLeft ? `本日の予定はあと${todayLeft}件です。` : `今週の承認まで、あと${S.weekTotal - S.weekDone}件です。`;
    const noteDue = S.dow >= 5 && !S.noteDone, st = S.streak, mp = S.month.approved;
    const mark = a => a.status === 'approved' ? ['ok', '承認'] : a.status === 'submitted' ? ['wt', '確認待ち'] : ['pl', '予定'];
    const wkcols = [0, 1, 2, 3, 4, 5, 6].map(i => {
      const d = Q.addDays(S.weekStart, i), list = S.actions.filter(a => a.scheduled_at.slice(0, 10) === d);
      return h`<div class="${d === S.today ? 'today' : ''}" role="listitem"><span>${Q.DOW[i]}</span><span class="st">${list.length ? list.map(a => { const m = mark(a); return h`<span class="stm" title="${m[1]}">${raw(Q.flagSvg(m[0]))}</span>`; }) : raw('<i></i>')}</span></div>`;
    });
    Q.mount(root, App.homeShell(S, h`
      <p class="hello"><span>${greet(S)}、${S.user.name}さん</span><span class="tag">${S.plan.label}プラン</span></p>
      ${nextCard(S)}
      <p class="goalline"><span>最終的な姿</span>${S.goal}${S.goalDue ? h`<small>（期限 ${S.goalDue.replace(/-/g, '/')}）</small>` : ''}</p>
      <div class="heado"><p class="eyebrow">${Q.md(S.weekStart)} 〜 ${Q.md(S.weekEnd)}</p><h2 class="big">${line}</h2></div>
      <div class="wk" role="list" aria-label="今週">${wkcols}</div>
      <div class="hp-cols"><div>
      ${S.survey ? h`<button class="banner" data-do="survey"><span><b>セッション後アンケート（約1分）</b><br><span class="mute">次回の準備に使用します。</span></span>${raw(Q.ic.arrow)}</button>` : ''}
      ${S.session && S.session.at ? h`<section class="card sea" style="margin-top:16px"><div class="row sb wrap"><div><p class="eyebrow">次回のセッション</p><p style="font-size:17px;font-weight:700;margin-top:4px">${Q.at(S.session.at)}</p>${S.session.note ? h`<p class="mute">${S.session.note}</p>` : ''}</div><div class="row">${S.session.meet ? h`<a class="btn ink sm" href="${S.session.meet}" target="_blank" rel="noopener noreferrer">オンラインで参加</a>` : ''}<button class="btn sm" data-do="book">日程を変更</button></div></div></section>`
        : h`<button class="banner" data-do="book"><span><b>次回セッションを予約</b><br><span class="mute">空き日時から選べます。</span></span>${raw(Q.ic.arrow)}</button>`}
      ${noteDue ? h`<a class="card sun lrow" href="#/note/${S.weekStart}" style="margin-top:14px"><span><b>今週の週のノートを書いてください</b><br><span class="mute">日曜日が提出の目安です。提出内容から下書きを作成してあります。</span></span>${raw(Q.ic.arrow)}</a>` : ''}
      ${S.taste ? '' : h`<button class="banner" data-do="tasteEdit" style="margin-top:14px"><span><b>進め方のアンケート（約1分・8問）</b><br><span class="mute">回答はコーチのセッション準備に反映されます。</span></span>${raw(Q.ic.arrow)}</button>`}
      <div class="sec"><h2 class="h2">今週の行動</h2><button data-do="addAction">${raw(Q.ic.plus)} 行動を決める</button></div>
      ${wk.length ? wk.map(a => App.actCard(a, S)) : App.empty('star', '今週の行動は未登録です。', h`<button class="btn pri" style="margin-top:14px" data-do="addAction">行動を決める</button>`)}
      ${nx.length ? h`<div class="sec"><h2 class="h2">来週</h2></div>${nx.map(a => App.actCard(a, S))}` : ''}
      </div><aside>
      <div class="grid2" style="margin-top:28px">
        <section class="card"><p class="eyebrow">連続週数（ストリーク）</p><p class="num" style="margin-top:12px">${st.weeks}<small>週 連続</small></p>
          <div class="strip" aria-label="直近8週">${st.strip.map(s => h`<i class="${s.lit ? 'lit' : ''}${s.cur ? ' cur' : ''}" title="${s.w}"></i>`)}</div>
          <p class="mute" style="margin-top:10px">週に1件以上が承認された週が続いた数です。</p>
          ${st.rescue.available ? h`<button class="btn sm" style="margin-top:12px" data-do="rescue">お休みパスを使う（先週分・月1回）</button>` : st.rescue.used ? h`<p class="mute" style="margin-top:8px">今月のお休みパスは使用済みです。</p>` : ''}</section>
        <section class="card"><p class="eyebrow">今月の承認数</p><p class="num" style="margin-top:12px">${mp}<small>/ ${S.month.target} 件</small></p>
          <div class="pips" aria-hidden="true">${[0, 1, 2, 3].map(i => h`<i class="${i < mp ? 'lit' : ''}">${raw(Q.starSvg())}</i>`)}</div>
          <p class="mute" style="margin-top:10px">${S.plan.key === 'light' ? (mp >= 4 ? '4件の承認に達しました。無料コーチング1回の権利が付与されます。' : `あと${4 - mp}件の承認で無料コーチング1回。`) : '月4件の承認が目安です。'}</p></section></div></aside></div>`));
    App.drawHomeMap();
  };

  /* アンケート */
  App.acts.survey = () => {
    const sv = App.S.survey; if (!sv) return; const v = { rating: 0, confidence: 0 };
    const scale = (k, a, b) => h`<div><div class="scale" data-k="${k}">${[1, 2, 3, 4, 5].map(n => h`<button type="button" data-v="${n}">${n}</button>`)}</div><div class="sv-lab"><span>1：${a}</span><span>5：${b}</span></div></div>`;
    Q.sheet(() => h`<div class="sheet-h"><h3>セッション後アンケート</h3>${X()}</div><p class="mute" style="margin-bottom:14px">${sv.title}（${Q.at(sv.held_at)}）</p>
      <form id="sv-f" class="stack survey" novalidate>
        <div><span class="f-label">今回のセッションは役に立ちましたか？</span>${scale('rating', '役に立たなかった', 'とても役に立った')}</div>
        <div><span class="f-label">次の1週間、実行できそうですか？</span>${scale('confidence', '不安がある', '自信がある')}</div>
        <label class="f"><span>得られたこと（任意）</span><textarea class="in" name="gain" rows="2" maxlength="200"></textarea></label>
        <label class="f"><span>次に話したいこと（任意）</span><textarea class="in" name="wish" rows="2" maxlength="200"></textarea></label>
        <p class="err" id="sv-err"></p><button class="btn pri block" type="submit">送信する</button></form>`);
    const f = $('#sv-f');
    f.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; const p = b.parentNode; v[p.dataset.k] = +b.dataset.v; $$('button', p).forEach(x => x.classList.toggle('on', x === b)); });
    f.addEventListener('submit', e => {
      e.preventDefault(); const er = $('#sv-err'), btn = $('button[type=submit]', f);
      if (!v.rating || !v.confidence) { er.textContent = '2つの質問に1〜5で答えてください'; return; }
      Q.busy(btn, true);
      Q.post('/c/survey', { journal_id: sv.id, rating: v.rating, confidence: v.confidence, gain: f.elements.gain.value.trim(), wish: f.elements.wish.value.trim() }).then(j => {
        if (!j.ok) { Q.busy(btn, false); er.textContent = Q.errMsg(j); return; }
        Q.closeSheets(); Q.toast('送信しました。次回の準備に使用します'); App.reload();
      });
    });
  };

  /* セッションの予約 */
  App.acts.book = () => {
    Q.sheet(() => h`<div class="sheet-h"><h3>セッションの日程</h3>${X()}</div><div id="bk-box"><div class="skel"></div></div>`);
    Q.get('/c/slots').then(j => {
      const box = $('#bk-box'); if (!box) return; if (!j.ok) return Q.mount(box, h`<p class="err">読み込めませんでした</p>`);
      const days = []; j.slots.forEach(s => { const d = s.start_at.slice(0, 10), g = days[days.length - 1]; if (g && g.d === d) g.l.push(s); else days.push({ d, l: [s] }); });
      Q.mount(box, h`${j.current ? h`<p class="mute" style="margin-bottom:12px">現在の予約：<b>${Q.at(j.current)}</b></p>` : ''}
        ${days.length ? h`<div class="slots">${days.map(g => h`<div><p class="slot-d">${Q.md(g.d)}</p><div class="chips">${g.l.map(s => h`<button class="chip" data-do="bookGo" data-id="${s.id}">${s.start_at.slice(11, 16)}〜</button>`)}</div></div>`)}</div>`
          : App.empty('cal', '空いている日時はいまありません。コーチにご連絡ください。')}`);
    });
  };
  App.acts.bookGo = el => {
    if (!confirm('この日時で予約しますか？')) return; Q.busy(el, true);
    Q.post('/c/slots/' + el.dataset.id + '/book').then(j => {
      Q.busy(el, false); if (!j.ok) return Q.toast(Q.errMsg(j, { taken: 'この枠は埋まりました。別の日時を選んでください' }), 'error');
      Q.closeSheets(); Q.toast(Q.at(j.at) + ' に予約しました'); App.reload();
    });
  };

  /* 操作 */
  App.acts.rescue = el => { if (!confirm('先週分のお休みパスを使います。月に1回だけ使えます。よろしいですか？')) return; Q.busy(el, true); Q.post('/c/rescue').then(j => { if (!j.ok) { Q.busy(el, false); return Q.toast(Q.errMsg(j), 'error'); } Q.toast('お休みパスを使いました。連続週数は維持されます'); App.reload(); }); };
  App.acts.delAct = el => { if (!confirm('この行動を削除します。元に戻せません。よろしいですか？')) return; Q.del('/c/actions/' + el.dataset.id).then(j => { if (!j.ok) return Q.toast(Q.errMsg(j), 'error'); Q.closeSheets(); Q.toast('削除しました'); App.reload(); }); };

  App.acts.reschedAct = el => {
    Q.closeSheets(); const id = el.dataset.id, S = App.S, now = S.now, tonight = S.today + 'T22:00' > now;
    Q.sheet(() => h`<div class="sheet-h"><h3>日程を変更</h3>${X()}</div>
      <p class="lead" style="margin-bottom:16px">変更すると、カレンダーの購読にも反映されます。</p>
      <div class="stack">${tonight ? h`<button class="btn pri block" data-do="rsGo" data-id="${id}" data-mode="tonight">今日の22時に変更</button>` : ''}
        <button class="btn ${tonight ? '' : 'pri '}block" data-do="rsGo" data-id="${id}" data-mode="tomorrow">明日の8時に変更</button>
        <div class="card tint" style="padding:14px"><label class="f"><span>日時を指定する</span><input class="in" type="datetime-local" id="rs-at" min="${now}" value="${Q.addDays(S.today, 1)}T12:00"></label>
        <button class="btn block" style="margin-top:10px" data-do="rsGo" data-id="${id}" data-mode="custom">この日時に変更</button></div></div>`);
  };
  App.acts.rsGo = el => {
    const body = { mode: el.dataset.mode }; if (body.mode === 'custom') body.at = $('#rs-at').value;
    Q.busy(el, true);
    Q.post('/c/actions/' + el.dataset.id + '/resched', body).then(j => {
      Q.busy(el, false); if (!j.ok) return Q.toast(Q.errMsg(j, { when: '日時を確認してください', late: '今日の22時はもう過ぎています', state: 'この予定は変更できません' }), 'error');
      Q.closeSheets(); Q.toast(Q.at(j.scheduled_at) + ' に変更しました'); App.reload();
    });
  };

  App.acts.submitAct = el => {
    Q.closeSheets(); const id = el.dataset.id, a = App.S.actions.find(x => String(x.id) === id); let img = '';
    Q.sheet(() => h`<div class="sheet-h"><h3>完了を提出</h3>${X()}</div>
      <p class="mute" style="margin-bottom:14px">${a.title}</p>
      <form class="stack" id="sub-f" novalidate>
        <label class="f"><span>ひとこと報告（100字程度）</span><textarea class="in" name="text" maxlength="600" rows="3" placeholder="何をして、どうなったか。写真がない行動はここに書いてください。" autofocus></textarea></label>
        <label class="f"><span>URL（任意）</span><input class="in" name="url" type="url" inputmode="url" placeholder="https://"></label>
        <div><span class="f-label">写真・スクリーンショット（任意）</span>
          <label class="btn sm" style="position:relative;cursor:pointer">${raw(Q.ic.cam)} 写真を選ぶ<input type="file" accept="image/*" id="sub-img" style="position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%"></label><div id="sub-prev" style="margin-top:10px"></div></div>
        <p class="mute">${AI_NOTE}</p>
        <p class="err" id="sub-err"></p><button class="btn pri block" type="submit">提出する</button></form>`);
    const f = $('#sub-f'), err = $('#sub-err');
    $('#sub-img').addEventListener('change', e => {
      const file = e.target.files[0]; if (!file) return; err.textContent = '';
      Q.shrink(file).then(d => {
        img = d; Q.mount($('#sub-prev'), h`<img src="${d}" alt="選んだ写真" style="max-height:200px;border-radius:12px;border:1px solid var(--line)"><button type="button" class="link" id="sub-rm" style="margin-top:6px">写真を外す</button>`);
        $('#sub-rm').onclick = () => { img = ''; $('#sub-prev').innerHTML = ''; $('#sub-img').value = ''; };
      }).catch(() => { err.textContent = '写真を読み込めませんでした。別の写真を試してください'; });
    });
    f.addEventListener('submit', e => {
      e.preventDefault(); const btn = $('button[type=submit]', f), t = f.elements.text.value.trim(), u = f.elements.url.value.trim();
      if (!t && !u && !img) { err.textContent = 'ひとこと・URL・写真のどれかを入れてください'; return; }
      Q.busy(btn, true);
      Q.post('/c/actions/' + id + '/submit', { text: t, url: u, image: img }).then(j => {
        if (!j.ok) { Q.busy(btn, false); err.textContent = Q.errMsg(j, { url: 'URLの形式を確認してください', image: '写真を処理できませんでした', empty: 'どれか1つ入れてください', state: 'すでに提出済みです' }); return; }
        const r = btn.getBoundingClientRect(); Q.burst(r.left + r.width / 2, r.top);
        const sh = $('.sheet');
        Q.mount(sh, h`<div class="sheet-h"><h3>提出しました</h3>${X()}</div><p class="lead">状態は「確認待ち」です。コーチが確認して、承認または差し戻しをします。結果はホームと通知でお知らせします。</p><button class="btn pri block" style="margin-top:18px" data-do="closeSheet">閉じる</button>`);
        $('[data-x]', sh).onclick = Q.closeSheets; App.reload();
      });
    });
  };

  /* 行動を決める（目標への紐づけ・島の選択・入力チェック） */
  const PLACES = ['自宅', 'カフェ', '職場', '移動中', '屋外'], MINS = [10, 15, 20, 30, 45, 60];
  const LV = { week: '今週', month: '今月', year: '今年', mid: '中長期' };
  function openAdd(pre) {
    pre = pre || {};
    Q.get('/c/hierarchy').then(hj => {
      const H = hj.ok ? hj : { items: [] }; App.H = hj.ok ? hj : App.H;
      const S = App.S, st = { node: null, min: 20, place: '自宅', goal: pre.goal ? String(pre.goal) : '' }, branches = S.nodes.filter(n => n.kind === 'branch'), now = S.now, quick = [], t = S.today, nx = Q.addDays(t, 1);
      const gl = ['week', 'month', 'year', 'mid'].flatMap(k => H.items.filter(i => i.level === k));
      if (t + 'T21:00' > now) quick.push(['今夜 21:00', t + 'T21:00']);
      quick.push(['明日 朝8:00', nx + 'T08:00'], ['明日 夜20:00', nx + 'T20:00']);
      const sat = Q.addDays(S.weekStart, 5); if (sat > nx) quick.push(['土曜 10:00', sat + 'T10:00']);
      quick.push(['来週月曜 8:00', Q.addDays(S.weekStart, 7) + 'T08:00']);
      Q.sheet(() => h`<div class="sheet-h"><h3>行動を決める</h3>${X()}</div>
      <form class="stack" id="ad-f" novalidate>
        <label class="f"><span>どの目標のための行動ですか？</span><select class="in" id="ad-goal"><option value="">${gl.length ? '選んでください' : '（目標が未登録です）'}</option>${gl.map(i => h`<option value="${i.id}"${String(i.id) === st.goal ? ' selected' : ''}>${LV[i.level]}｜${i.title}</option>`)}</select></label>
        <div><span class="f-label">どのテーマ（島）？</span><div class="chips" id="ad-nodes">${branches.map(b => h`<button type="button" class="chip" data-n="${b.id}">${b.title}</button>`)}</div><div id="ad-hints" class="chips" style="margin-top:10px"></div></div>
        <label class="f"><span>やること（動詞で終える）</span><textarea class="in" id="ad-title" maxlength="80" rows="2" placeholder="例）お客様1人に近況をLINEで送る" autofocus></textarea></label>
        <div id="ad-judge" aria-live="polite"></div>
        <div><span class="f-label">所要時間</span><div class="chips" id="ad-min">${MINS.map(m => h`<button type="button" class="chip${st.min === m ? ' on' : ''}" data-m="${m}">${m}分</button>`)}</div></div>
        <div><span class="f-label">場所</span><div class="chips" id="ad-place">${PLACES.map(p => h`<button type="button" class="chip${st.place === p ? ' on' : ''}" data-p="${p}">${p}</button>`)}</div></div>
        <div><span class="f-label">実行する日時</span><div class="chips" id="ad-quick">${quick.map(q => h`<button type="button" class="chip" data-at="${q[1]}">${q[0]}</button>`)}</div>
          <input class="in" type="datetime-local" id="ad-at" min="${now}" style="margin-top:10px" aria-label="実行日時"></div>
        <p class="err" id="ad-err"></p><button class="btn pri block" type="submit">この行動に決める</button></form>`);
      const f = $('#ad-f'), title = $('#ad-title'), jEl = $('#ad-judge'), err = $('#ad-err'); let timer = null;
      const pick = (sel, attr, cb) => $(sel).addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; $$('.chip', $(sel)).forEach(c => c.classList.toggle('on', c === b)); cb(b.dataset[attr]); });
      pick('#ad-min', 'm', v => { st.min = +v; }); pick('#ad-place', 'p', v => { st.place = v; });
      $('#ad-goal').addEventListener('change', e => { st.goal = e.target.value; judgeNow(); });
      $('#ad-quick').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { $('#ad-at').value = b.dataset.at; $$('.chip', $('#ad-quick')).forEach(c => c.classList.toggle('on', c === b)); } });
      $('#ad-nodes').addEventListener('click', e => {
        const b = e.target.closest('.chip'); if (!b) return; const id = +b.dataset.n, on = st.node !== id; st.node = on ? id : null;
        $$('.chip', $('#ad-nodes')).forEach(c => c.classList.toggle('on', on && c === b));
        const hb = $('#ad-hints'); hb.innerHTML = ''; judgeNow();
        if (on) Q.get('/c/hints/' + id).then(j => { if (j.ok) Q.mount(hb, h`${j.hints.map(x => h`<button type="button" class="chip hint" data-t="${x}">${x}</button>`)}`); });
      });
      $('#ad-hints').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { title.value = b.dataset.t; judgeNow(); title.focus(); } });
      const showJudge = j => {
        if (!j) { jEl.innerHTML = ''; return; }
        Q.mount(jEl, h`<div class="judge ${j.level}">${j.reason}${j.suggestion ? h`<button type="button" data-sg="${j.suggestion}">「${j.suggestion}」に書き換える</button>` : ''}</div>`);
      };
      jEl.addEventListener('click', e => { const b = e.target.closest('[data-sg]'); if (b) { title.value = b.dataset.sg; judgeNow(); } });
      const judgeNow = () => { const v = title.value.trim(); if (v.length < 4) return showJudge(null); Q.post('/c/judge', { text: v, goal_id: st.goal || null, node_id: st.node }).then(j => { if (j.ok && title.value.trim() === v) showJudge(j); }); };
      title.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(judgeNow, 350); });
      if (pre.node) { const nb = $('[data-n="' + pre.node + '"]'); if (nb) nb.click(); }
      f.addEventListener('submit', e => {
        e.preventDefault(); err.textContent = ''; const btn = $('button[type=submit]', f), v = title.value.trim(), at = $('#ad-at').value;
        if (gl.length && !st.goal) return (err.textContent = '目標を選んでください');
        if (v.length < 4) return (err.textContent = 'やることを書いてください');
        if (!at) return (err.textContent = '実行する日時を決めてください');
        Q.busy(btn, true);
        Q.post('/c/actions', { title: v, minutes: st.min, place: st.place, scheduled_at: at, node_id: st.node, goal_id: st.goal || null }).then(j => {
          Q.busy(btn, false);
          if (!j.ok) { if (j.judge) showJudge(j.judge); err.textContent = Q.errMsg(j, { vague: '「何をするか」が分かる書き方にしてください', when: '2週間以内の、未来の日時を選んでください', too_many: '1週間の行動は7件までです', place: '場所を選んでください', title: 'やることを書いてください' }); return; }
          const r = btn.getBoundingClientRect(); Q.burst(r.left + r.width / 2, r.top);
          Q.mount($('.sheet'), h`<div class="sheet-h"><h3>登録しました</h3>${X()}</div>
          <div class="card sun"><p style="font-size:16px;font-weight:700">${v}</p><p class="mute" style="margin-top:6px">${Q.at(at)}・${st.min}分・${st.place}</p></div>
          <p class="lead" style="margin:16px 0">開始の30分前にアプリ内のメッセージでお知らせします。カレンダーにも追加できます。</p>
          <div class="stack"><a class="btn pri block" href="/api/c/actions/${j.id}/ics" download="protanyx-action.ics">${raw(Q.ic.cal)} カレンダーに追加</a>
          <button class="btn block" data-do="addAction">もう1件決める</button><button class="btn ghost block" data-do="closeSheet">閉じる</button></div>`);
          $('.sheet [data-x]').onclick = Q.closeSheets; App.reload();
        });
      });
    });
  }
  App.acts.addAction = el => { const d = el && el.dataset || {}, pre = { node: d.node ? +d.node : null, goal: d.goal || null }; Q.closeSheets(); setTimeout(() => openAdd(pre), 40); };
})();
