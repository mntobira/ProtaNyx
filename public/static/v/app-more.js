/* ProtaNyx クライアントアプリ: 航海図 / ノート / 仲間 / レポート / チャット */
(function () {
  'use strict';
  const { h, raw, $, $$ } = Q, root = $('#root'), App = window.App, X = () => App.X;
  const skel = id => h`<div id="${id}"><div class="skel"></div></div>`;
  const utc = s => s.replace(' ', 'T') + (/Z$/.test(s) ? '' : 'Z');

  /* ============ マップ（すべてのテーマを1枚に） ============ */
  let M = null;
  const loadMap = () => Q.get('/c/map').then(j => { if (j.ok) M = j; return j; });
  const withMap = f => (M ? Promise.resolve(M) : loadMap()).then(j => { if (j && j.ok) f(j); else Q.toast('読み込めませんでした', 'error'); });
  App.acts.mapStory = () => withMap(j => {
    const g = App.S.nodes.find(n => n.kind === 'goal'), ch = Q.map.chapter(g ? g.stars : 0);
    Q.sheet(() => h`<div class="sheet-h"><h3>これまでの記録</h3>${X()}</div><p class="mute" style="margin-bottom:12px">いま：${ch.no}　${ch.name}。承認された行動が章ごとにまとまります。</p>${Q.map.sheetStory(App.S.goal, App.S.nodes, j.recent)}`);
  });
  const nodeSheet = id => withMap(() => {
    const n = M.nodes.find(x => x.id === id) || App.S.nodes.find(x => x.id === id); if (!n) return;
    const mine = M.recent.filter(r => r.node_id === id), opn = App.S.actions.filter(a => a.node_id === id && ['planned', 'returned', 'submitted'].includes(a.status));
    Q.sheet(() => h`<div class="sheet-h"><h3>${n.title}</h3>${X()}</div><p class="mute" style="margin-bottom:14px">承認 ${n.stars} 件${n.hint ? '　' + n.hint : ''}</p>
      ${opn.length ? h`<p class="f-label">予定中</p>${opn.map(a => App.actCard(a, App.S, { readonly: true }))}` : ''}
      ${mine.length ? h`<p class="f-label" style="margin-top:8px">承認された行動（提出内容とコーチのコメント）</p>${mine.slice(0, 8).map(r => h`<article class="ev"><div class="ev-h"><b>${r.title}</b><span class="mute">${Q.rel(r.done_at)}・${r.minutes}分</span></div>
        ${r.sub_text ? h`<p class="ev-t"><span class="tag">提出</span>${r.sub_text}</p>` : ''}${r.sub_url ? h`<p class="ev-t"><span class="tag">URL</span><a class="link" href="${r.sub_url}" target="_blank" rel="noopener noreferrer">${r.sub_url.slice(0, 48)}</a></p>` : ''}
        ${r.comment ? h`<p class="ev-t fb"><span class="tag sun">コーチ</span>${r.comment}</p>` : ''}</article>`)}` : h`<p class="lead">承認された行動はまだありません。最初の1件を決めてください。</p>`}
      <button class="btn pri block" style="margin-top:18px" data-do="addAction" data-node="${n.id}">このテーマの行動を決める</button>`);
  });
  App.acts.mapNode = el => nodeSheet(+el.dataset.id);
  App.acts.mapAct = el => { const a = App.S.actions.find(x => String(x.id) === el.dataset.id); if (!a) return; Q.sheet(() => h`<div class="sheet-h"><h3>この行動</h3>${X()}</div>${App.actCard(a, App.S)}<button class="btn block" style="margin-top:14px" data-do="addAction" data-node="${a.node_id || ''}">同じテーマでもう1件決める</button>`); };
  App.acts.mapGoal = () => { Q.closeSheets(); location.hash = '#/goals'; };
  App.acts.editTree = () => {
    Q.closeSheets();
    const S = App.S, br = S.nodes.filter(n => n.kind === 'branch').map(b => ({ id: b.id, title: b.title, hint: b.hint || '' })), max = S.plan.branches; let goal = S.goal;
    const draw = () => h`<div class="sheet-h"><h3>目標とテーマの編集</h3>${X()}</div>
      <form id="tr-f" class="stack" novalidate><label class="f"><span>目標</span><textarea class="in" name="goal" rows="2" maxlength="60">${goal}</textarea></label>
      <div><span class="f-label">テーマ（${br.length} / ${max}）</span>${br.map((b, i) => h`<div class="br-edit"><span class="br-n">${i + 1}</span><input class="in" maxlength="24" value="${b.title}" data-i="${i}" aria-label="テーマ${i + 1}">${br.length > 2 ? h`<button type="button" class="btn sm ghost" data-rm="${i}" aria-label="テーマを外す">${raw(Q.ic.x)}</button>` : ''}</div>`)}
      ${br.length < max ? h`<button type="button" class="btn sm" data-add>${raw(Q.ic.plus)} テーマを足す</button>` : h`<p class="mute">このプランのテーマは${max}つまでです。</p>`}</div>
      <p class="mute">テーマを外しても、その完了数は累計に残ります。</p><p class="err" id="tr-err"></p><button class="btn pri block" type="submit">保存する</button></form>`;
    const api = Q.sheet(draw);
    const sync = () => { const f = $('#tr-f'); goal = f.elements.goal.value; $$('#tr-f [data-i]').forEach(i => { br[+i.dataset.i].title = i.value; }); };
    const bind = () => {
      const f = $('#tr-f');
      f.addEventListener('click', e => {
        const rm = e.target.closest('[data-rm]'), ad = e.target.closest('[data-add]');
        if (rm) { sync(); br.splice(+rm.dataset.rm, 1); api.set(draw()); bind(); }
        if (ad) { sync(); br.push({ title: '', hint: '' }); api.set(draw()); bind(); const l = $$('#tr-f [data-i]'); l[l.length - 1].focus(); }
      });
      f.addEventListener('submit', e => {
        e.preventDefault(); sync(); const err = $('#tr-err'), list = br.filter(b => b.title.trim()).map(b => ({ id: b.id, title: b.title.trim(), hint: b.hint }));
        if (goal.trim().length < 2) return (err.textContent = '目標を書いてください'); if (list.length < 2) return (err.textContent = 'テーマは2つ以上必要です');
        const btn = $('button[type=submit]', f); Q.busy(btn, true);
        Q.put('/c/tree', { goal: goal.trim(), branches: list }).then(j => { Q.busy(btn, false); if (!j.ok) return (err.textContent = Q.errMsg(j)); Q.closeSheets(); Q.toast('更新しました'); M = null; App.reload(); });
      });
    };
    bind();
  };

  /* ============ ノート ============ */
  const STAT = { approved: '承認済み', submitted: '確認待ち', planned: '予定', returned: '差し戻し' };
  const wkLabel = w => Q.md(w) + ' — ' + Q.md(Q.addDays(w, 6));
  const noteList = () => {
    const S = App.S, cur = S.weekStart;
    Q.mount(root, App.shell('note', h`${App.head('', '週のノート', '週に1回、1週間を振り返ります。KPT（続けること・課題・次に試すこと）の形で書きます。')}${skel('nt-list')}`));
    Q.get('/c/notes').then(j => {
      const box = $('#nt-list'); if (!box) return; const notes = j.ok ? j.notes : [], hasCur = notes.some(n => n.week_start === cur), pw = Q.addDays(cur, -7), hasPrev = notes.some(n => n.week_start === pw);
      Q.mount(box, h`<a class="card sun lrow" href="#/note/${cur}"><span><b>${hasCur ? '今週のノートを見る' : '今週のノートを書く'}</b><br><span class="mute">${wkLabel(cur)}${hasCur ? '・提出済み' : '・下書きあり'}</span></span>${raw(Q.ic.arrow)}</a>
        ${!hasPrev ? h`<a class="card lrow" href="#/note/${pw}"><span>先週のノートを書く<br><span class="mute">${wkLabel(pw)}</span></span>${raw(Q.ic.arrow)}</a>` : ''}
        <a class="card lrow" href="#/log" style="margin-top:12px"><span><b>記録</b><br><span class="mute">提出内容、コーチのコメント、セッションの履歴</span></span>${raw(Q.ic.arrow)}</a>
        <div class="sec"><h2 class="h2">これまでのノート</h2></div>
        ${notes.length ? notes.map(n => h`<a class="card" href="#/note/${n.week_start}" style="display:block;margin-bottom:10px"><p class="f-label">${wkLabel(n.week_start)}</p><p style="margin-top:8px;font-size:14px">${(n.keep || '').slice(0, 70)}${(n.keep || '').length > 70 ? '…' : ''}</p>${n.coach_comment ? h`<p style="margin-top:8px;font-size:12.5px;font-weight:700;color:var(--sun-d)">コーチのコメントあり</p>` : ''}</a>`) : App.empty('note', 'まだ提出したノートはありません。')}`);
    });
  };
  const noteEdit = week => {
    Q.mount(root, App.shell('note', h`<a class="link-btn" href="#/note">${raw(Q.ic.back)} ノート一覧</a><div class="pgh" style="margin-top:14px"><h1 class="h1">${wkLabel(week)}のノート</h1><p class="mute" style="margin-top:6px">KPT＝続けること（Keep）・課題（Problem）・次に試すこと（Try）。OKR＝目標と達成の目安です。</p></div>${skel('nt-box')}`));
    Q.get('/c/notes/' + week).then(j => {
      const box = $('#nt-box'); if (!box) return;
      if (!j.ok) return Q.mount(box, App.empty('note', '開けませんでした。', h`<a class="btn" style="margin-top:12px" href="#/note">一覧へ</a>`));
      const n = j.note, done = !!n.submitted_at, acts = j.actions, ok = acts.filter(a => a.status === 'approved').length;
      Q.mount(box, h`${j.draft ? h`<div class="judge good" style="margin-bottom:14px">今週の提出内容から下書きを作成しました。内容を確認し、必要に応じて修正してください。</div>` : ''}${done ? h`<div class="judge good" style="margin-bottom:14px">提出済みです。内容はいつでも修正できます。</div>` : ''}
        <section class="card" style="margin-bottom:14px"><p class="f-label">今週の行動</p><p class="num" style="margin-top:10px">${ok}<small>/ ${acts.length} 件 承認</small></p>
          ${acts.length ? acts.map(a => h`<p class="row sb" style="font-size:13px;margin-top:8px;align-items:flex-start"><span>${a.title}</span><span class="tag ${a.status === 'approved' ? 'sun' : ''}" style="flex:none">${STAT[a.status] || a.status}</span></p>`) : h`<p class="mute" style="margin-top:8px">この週の行動はありません。</p>`}</section>
        <form id="nt-f" class="stack" novalidate>
          ${[['okr', '今週の目標と達成の目安（OKR）', 2, '例：企画書を完成させる。3章まで書き終える'], ['keep', '続けること（Keep）：うまくいったこと', 3, '継続したいこと、良かった点'], ['problem', '課題（Problem）', 3, '課題、停滞した理由'], ['try', '次に試すこと（Try）', 3, '来週、変更・試行すること'], ['next_actions', '来週の行動案', 3, '来週の行動案']].map(f => h`<label class="f"><span>${f[1]}</span><textarea class="in" name="${f[0]}" rows="${f[2]}" maxlength="${f[0] === 'okr' ? 300 : 1200}" placeholder="${f[3]}">${n[f[0]] || ''}</textarea></label>`)}
          <p class="err" id="nt-err"></p>
          <div class="row wrap"><button class="btn pri" type="submit" data-submit style="flex:1">${done ? '更新して提出' : '提出する'}</button><button class="btn" type="button" data-save>下書き保存</button></div></form>
        ${n.coach_comment ? h`<div class="sec"><h2 class="h2">コーチからのコメント</h2></div><div class="letter"><p>${n.coach_comment}</p></div>` : ''}`);
      const f = $('#nt-f'), err = $('#nt-err');
      const data = submit => { const o = { submit }; ['okr', 'keep', 'problem', 'try', 'next_actions'].forEach(k => { o[k] = f.elements[k].value.trim(); }); return o; };
      const send = (submit, btn) => {
        err.textContent = ''; const d = data(submit);
        if (submit && (!d.okr || !d.keep || !d.try)) { err.textContent = '「今週の目標」「続けること」「次に試すこと」を書いてください'; return; }
        Q.busy(btn, true);
        Q.put('/c/notes/' + week, d).then(r => {
          Q.busy(btn, false); if (!r.ok) { err.textContent = Q.errMsg(r, { empty: '「今週の目標」「続けること」「次に試すこと」を書いてください', week: 'この週は提出できません' }); return; }
          if (submit) { const b = btn.getBoundingClientRect(); Q.burst(b.left + b.width / 2, b.top); Q.toast('ノートを提出しました'); App.refresh().then(() => setTimeout(() => { location.hash = '#/note'; }, 700)); } else Q.toast('下書きを保存しました');
        });
      };
      f.addEventListener('submit', e => { e.preventDefault(); send(true, $('[data-submit]', f)); });
      $('[data-save]', f).addEventListener('click', e => send(false, e.currentTarget));
    });
  };
  App.views.note = arg => (arg && /^\d{4}-\d{2}-\d{2}$/.test(arg) ? noteEdit(arg) : noteList());

  /* ============ 仲間 ============ */
  App.views.together = () => {
    Q.mount(root, App.shell('together', h`${App.head('', '仲間', '同じように目標に取り組むメンバーの様子です。公開に同意した人の名前が表示されます。')}${skel('tg-box')}`));
    Q.get('/c/together').then(j => {
      const box = $('#tg-box'); if (!box) return; if (!j.ok) return Q.mount(box, App.empty('people', '読み込めませんでした。'));
      // 今週の行動人数は公開の設定に関係なく表示する（人数だけで、誰かは分からない）
      const tot = j.total == null ? '' : h`<section class="card sun tg-total"><p class="tg-n"><b class="num">${j.total}</b><span>人</span></p><p class="tg-t">今週、${j.total}人が行動しました</p><p class="mute">誰が行動したかは表示されません。人数だけの合計です。</p></section>`;
      if (!j.share) return Q.mount(box, h`${tot}<section class="card"><h2 class="h2">公開すると見られます</h2>
        <p class="lead" style="margin:8px 0 12px">自分の情報を公開した人だけが他のメンバーの情報を見られます。初期設定は「公開しない」です。</p>
        <ul class="rs"><li>公開される：アカウントの名前、最終的な目標の要約、今週の取り組み分野</li><li>公開されない：メールアドレス、行動の内容、提出物、ノート、一人ひとりの回数や順位</li></ul>
        <div class="act-btns" style="margin-top:14px"><button class="btn pri" data-do="shareSet" data-v="1">公開して見る</button><button class="btn" data-do="shareSheet">詳しく見る</button></div></section>`);
      if (!j.enough) return Q.mount(box, h`${tot}<section class="card"><h2 class="h2">参加者が集まり次第表示されます</h2>
        <p class="lead" style="margin-top:8px">公開しているメンバーが${j.need}人以上になると表示されます（いま${j.participants}人）。少人数で個人が特定されないための設定です。</p>
        <button class="btn sm" style="margin-top:12px" data-do="shareSheet">公開の設定</button></section>`);
      Q.mount(box, h`${tot}<section class="card sun"><div class="kv"><div><p class="f-label">公開メンバーの今週の承認</p><p class="num">${j.week.lit}<small>件</small></p><p class="mute">${j.week.people}人</p></div>
        <div><p class="f-label">あなたへの応援</p><p class="num">${j.cheersForMe}<small>件</small></p><p class="mute">直近7日</p></div></div></section>
        <div class="sec"><h2 class="h2">メンバーの取り組み</h2><button data-do="shareSheet">公開の設定</button></div>
        <div class="mem-grid">${j.members.map(m => h`<article class="mem"><p class="mem-n">${m.handle}</p>${m.goal ? h`<p class="mem-g"><span class="mem-k">目標</span>${m.goal}</p>` : ''}${m.theme ? h`<p class="mem-g"><span class="mem-k">今週の取り組み</span>${m.theme}</p>` : ''}</article>`)}</div>
        <p class="mute" style="margin-top:8px">公開に同意したメンバーの目標と今週の取り組み分野だけを表示します。順位や回数は表示しません。</p>
        <div class="sec"><h2 class="h2">最近の承認</h2></div>
        <div class="card" style="padding:6px 18px">${j.feed.length ? j.feed.map(f => h`<div class="feed-i"><span class="av">${raw(Q.starSvg())}</span><div><b>${f.handle}</b> さんが${f.node_title ? '「' + f.node_title + '」で' : ''}行動を完了しました<br><span class="mute">${Q.rel(f.done_at)}</span></div>
          <button class="cheer${f.cheered ? ' on' : ''}" data-do="cheer" data-id="${f.id}" aria-pressed="${!!f.cheered}">${raw(Q.ic.heart)}<span>${f.cheers ? f.cheers + '　' : ''}応援</span></button></div>`) : App.empty('people', 'まだ承認された行動はありません。')}</div>`);
    });
  };
  App.acts.cheer = el => {
    if (el.classList.contains('on')) return;
    el.classList.add('on'); el.setAttribute('aria-pressed', 'true');
    const r = el.getBoundingClientRect(); Q.burst(r.left + r.width / 2, r.top + r.height / 2);
    Q.post('/c/cheer/' + el.dataset.id).then(j => { if (!j.ok) { el.classList.remove('on'); el.setAttribute('aria-pressed', 'false'); Q.toast(Q.errMsg(j), 'error'); } });
  };

  /* ============ 自分 ============ */
  const ym = (s, d) => { const p = s.split('-'), t = new Date(Date.UTC(+p[0], +p[1] - 1 + d, 1)); return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0'); };
  const monthJp = s => s.slice(0, 4) + '年' + +s.slice(5) + '月';
  // 棒の長さ＝その区分の承認率。右の数字は 承認数/予定数（件）
  const bars = list => h`<div class="bars">${list.map(x => h`<div class="bar"><b>${x.label}</b><i role="img" aria-label="${x.t ? '承認率 ' + Math.round(x.o / x.t * 100) + '%' : '予定なし'}"><u style="width:${x.t ? Math.max(4, Math.round(x.o / x.t * 100)) : 0}%"></u></i><em>${x.t ? x.o + '/' + x.t + '件' : '予定なし'}</em></div>`)}</div>`;
  let month = null;
  App.views.report = () => {
    const S = App.S; month = month || S.month.label;
    Q.mount(root, App.shell('report', h`${App.head('', '月次レポート', S.user.name + 'さん')}
      <div class="sec" style="margin-top:6px"><h2 class="h2">${monthJp(month)}</h2><span class="mon"><button data-do="mPrev" aria-label="前の月">${raw(Q.ic.back)}</button><button data-do="mNext" aria-label="次の月" ${month >= S.month.label ? 'disabled' : ''} style="transform:scaleX(-1)">${raw(Q.ic.back)}</button></span></div>
      ${skel('rp-box')}`));
    Q.get('/c/report/' + month).then(j => {
      const box = $('#rp-box'); if (!box) return; if (!j.ok) return Q.mount(box, App.empty('note', '読み込めませんでした。'));
      const d = j.data, s = d.stats; if (!s.total) return Q.mount(box, App.empty('note', 'この月の行動はありません。'));
      Q.mount(box, h`<section class="card sun"><div class="kv"><div><p class="mute">承認の割合</p><p class="num">${s.rate}<small>%</small></p></div><div><p class="mute">承認数</p><p class="num">${s.approved}<small>/ ${s.total}</small></p></div><div><p class="mute">日程変更</p><p class="num">${s.resched}<small>回</small></p></div></div></section>
        <section class="card" style="margin-top:14px"><p class="f-label">行動の傾向</p>${d.few ? h`<p class="judge vague" style="margin-top:8px">データが少ないため参考値です。行動が4件以上たまったら傾向を表示します。</p>` : h`<div style="margin-top:8px">${d.principles.map(p => h`<div class="pr"><span class="tag ${p.kind === 'go' ? 'mint' : 'coral'}">${p.kind === 'go' ? '承認が多い' : '見直し候補'}</span><span>${p.text}</span></div>`)}</div>`}</section>
        ${d.few ? h`<p class="mute" style="margin-top:14px">件数が少ない区分は偶然の影響を受けます。</p>` : ''}<div class="grid2" style="margin-top:14px"><section class="card"><p class="f-label">時間帯別（承認率）</p><div style="margin-top:12px">${bars(d.bands)}</div></section><section class="card"><p class="f-label">曜日別（承認率）</p><div style="margin-top:12px">${bars(d.days)}</div></section></div>
        ${d.words.length ? h`<section class="card" style="margin-top:14px"><p class="f-label">ノートの頻出ワード</p><div class="cloud" style="margin-top:12px">${d.words.map(w => h`<span><b>${w.w}</b><small class="mute"> ×${w.n}</small></span>`)}</div></section>` : ''}
        ${j.coach_comment ? h`<div class="sec"><h2 class="h2">コーチの総評</h2></div><div class="letter"><p>${j.coach_comment}</p></div>` : ''}
        <div class="row wrap" style="margin-top:16px"><button class="btn sm" data-do="printReport">${raw(Q.ic.doc)} 印刷・PDF保存</button></div>`);
    });
  };
  App.acts.printReport = () => window.print();
  App.acts.mPrev = () => { month = ym(month, -1); App.views.report(); };
  App.acts.mNext = () => { if (month < App.S.month.label) { month = ym(month, 1); App.views.report(); } };
  App.acts.pwSheet = () => {
    Q.sheet(() => h`<div class="sheet-h"><h3>パスワードの変更</h3>${X()}</div>
      <form id="pw-f" class="stack" novalidate><label class="f"><span>いまのパスワード</span><input class="in" type="password" name="cur" autocomplete="current-password" autofocus></label>
      <label class="f"><span>新しいパスワード（8文字以上）</span><input class="in" type="password" name="nw" autocomplete="new-password" minlength="8"></label>
      <p class="err" id="pw-err"></p><button class="btn pri block" type="submit">変更する</button></form>`);
    const f = $('#pw-f'), err = $('#pw-err');
    f.addEventListener('submit', e => {
      e.preventDefault(); if (f.elements.nw.value.length < 8) return (err.textContent = '8文字以上にしてください');
      const b = $('button[type=submit]', f); Q.busy(b, true);
      Q.post('/c/password', { current: f.elements.cur.value, next: f.elements.nw.value }).then(j => {
        if (!j.ok) { Q.busy(b, false); return (err.textContent = Q.errMsg(j, { invalid: 'いまのパスワードが違います', short: '8文字以上にしてください', too_many: '試行が続きました。15分ほどあけてください' })); }
        Q.toast('変更しました。もう一度ログインします'); setTimeout(() => { Q.closeSheets(); App.S = null; App.welcome('login'); }, 1200);
      });
    });
  };

  /* ============ チャット（コーチとのやりとり。全プランで使えます） ============ */
  const linkify = t => raw(Q.esc(t).replace(/https?:\/\/[^\s<]+/g, u => '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>'));
  const dayOf = iso => { const d = new Date(utc(iso)); return (d.getMonth() + 1) + '月' + d.getDate() + '日'; };
  const hmOf = iso => { const d = new Date(utc(iso)); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  /* 次の行動を決める質問：行動を選ぶ → いつやるか選ぶ、の2タップ。選択肢の中身と日時はサーバーが決める */
  let ASKW = [];
  const askBox = m => m.kind === 'ask' && !m.answered && m.choices && m.choices.length ? h`<div class="ask" data-ask="${m.id}"><div class="ask-opts">${m.choices.map((c, i) => h`<button type="button" class="ask-b" data-i="${i}"><b>${c.t}</b><small>${c.m}分・${c.p}</small></button>`)}<button type="button" class="ask-b rest" data-rest="1">今週は休む</button></div></div>` : m.kind === 'ask' && m.answered ? h`<p class="ask-done">${m.answer === 'rest' ? '今週は休むと答えました' : '選んだ行動：' + m.answer}</p>` : '';
  const bubble = m => { const me = m.sender_role === 'client'; return h`<div class="msg ${me ? 'me' : 'them'}${m.auto ? ' auto' : ''}${m.pending ? ' pend' : ''}${m.failed ? ' fail' : ''}${m.kind === 'ask' ? ' askm' : ''}" data-id="${m.id}">${linkify(m.body)}${askBox(m)}<small>${m.auto ? '自動送信・' : ''}${m.failed ? '送れませんでした' : m.pending ? '送信中' : hmOf(m.created_at)}${me && m.is_read && !m.pending && !m.failed ? '・既読' : ''}${m.failed ? h` <button type="button" class="link" data-retry="${m.cid}">もう一度送る</button>` : ''}</small></div>`; };
  const bubbles = (msgs, firstUnread) => { let last = ''; const out = []; msgs.forEach(m => { const d = dayOf(m.created_at); if (d !== last) { last = d; out.push(h`<p class="day"><span>${d}</span></p>`); } if (firstUnread && m.id === firstUnread) out.push(h`<p class="newdiv"><span>ここから新着</span></p>`); out.push(bubble(m)); }); return out; };
  const STARTERS = ['今週の進め方を相談したい', '行動がなかなか決められない', '目標をつくり直したい', 'セッションの日程を相談したい'];

  App.chatInto = box => Q.get('/c/chat').then(j => {
    if (!box.isConnected) return;
    if (!j.ok) return Q.mount(box, App.empty('chat', '読み込めませんでした。'));
    if (App.S && App.S.chat) App.S.chat.unread = 0;
    ASKW = j.whens || []; let msgs = j.messages, sig = ''; const name = j.coach || '谷 涼介';
    const num = arr => arr.reduce((a, m) => (typeof m.id === 'number' ? Math.max(a, m.id) : a), 0);
    let seen = num(msgs);
    const firstUnread = (msgs.find(m => m.sender_role === 'coach' && !m.is_read) || {}).id;
    const hasMine = () => msgs.some(m => m.sender_role === 'client');
    Q.mount(box, h`<section class="chat-head"><span class="av">${name.slice(0, 1)}</span><div><b>${name} コーチ</b><small>メッセージはコーチに届きます。確認でき次第、返信します。</small></div><i class="live" aria-hidden="true"></i></section>
      <div class="chat" id="ch-list" aria-live="polite"></div>
      <div class="quick" id="ch-quick"></div>
      <form class="composer" id="ch-f"><textarea name="b" rows="1" maxlength="800" placeholder="コーチへのメッセージ" aria-label="メッセージ"></textarea><button class="btn pri sm" type="submit">送る</button></form><p class="err" id="ch-err" role="alert"></p><p class="mute net" id="ch-net" role="status" hidden>つながっていません。つながると、自動で続けます。</p>`);
    const list = $('#ch-list'), f = $('#ch-f'), ta = f.elements.b, quick = $('#ch-quick');
    const near = () => innerHeight + scrollY > document.body.scrollHeight - 160;
    const draw = force => {
      const s = msgs.map(m => m.id + ':' + (m.is_read ? 1 : 0) + (m.answered ? 'a' : '') + (m.pending ? 'p' : '') + (m.failed ? 'f' : '')).join(',');
      if (!force && s === sig) return; sig = s; const stick = force || near();
      Q.mount(list, msgs.length ? bubbles(msgs, firstUnread) : h`<p class="mute chat-none">まだメッセージはありません。<br>思いついたことを、ひとことからどうぞ。</p>`);
      quick.hidden = hasMine(); if (!hasMine()) Q.mount(quick, STARTERS.map(t => h`<button type="button" class="chip" data-t="${t}">${t}</button>`));
      if (stick) scrollTo(0, document.body.scrollHeight);
    };
    /* 送信中・送信失敗のものは、サーバーの一覧とは別に持つ（送信IDで突き合わせる） */
    const unsettled = () => msgs.filter(m => m.pending || m.failed), settled = () => msgs.filter(m => !m.pending && !m.failed);
    const setAll = arr => { msgs = arr.concat(unsettled().filter(u => !arr.some(m => m.cid && m.cid === u.cid))); seen = Math.max(seen, num(arr)); };
    const merge = arr => {
      let fresh = false; const base = settled();
      arr.forEach(m => {
        const t = unsettled().find(x => m.cid && x.cid === m.cid); if (t) msgs = msgs.filter(x => x !== t);
        const i = base.findIndex(x => x.id === m.id);
        if (i >= 0) Object.assign(base[i], m); else { base.push(m); if (m.sender_role === 'coach') fresh = true; }
        seen = Math.max(seen, m.id);
      });
      base.sort((a, b) => a.id - b.id); msgs = base.concat(unsettled()); return fresh;
    };
    const reload = () => Q.get('/c/chat').then(k => { if (k.ok) { setAll(k.messages); ASKW = k.whens || ASKW; draw(true); } });
    list.addEventListener('click', e => {
      const rt = e.target.closest('[data-retry]'); if (rt) { const t = msgs.find(x => x.cid === rt.dataset.retry && x.failed); if (t) sendOne(t); return; }
      const box = e.target.closest('[data-ask]'); if (!box) return; const id = box.dataset.ask, m = msgs.find(x => String(x.id) === id); if (!m) return;
      const done = r => { if (!r.ok) { $('#ch-err').textContent = r.error === 'done' ? 'もう答えています' : Q.errMsg(r, { invalid: 'いまは選べません。もう一度開いてください' }); Q.busy(e.target.closest('button'), false); return reload(); } Q.toast(r.rest ? 'また声をかけますね' : Q.at(r.at) + ' に予定を入れました'); if (Q.fx && Q.fx.spark) Q.fx.spark(innerWidth * .5, innerHeight * .5, 10); reload(); App.refresh && App.refresh(); };
      const rest = e.target.closest('[data-rest]'); if (rest) { Q.busy(rest, true); return Q.post('/c/chat/' + id + '/pick', { rest: true }).then(done); }
      const w = e.target.closest('[data-w]'); if (w) { Q.busy(w, true); return Q.post('/c/chat/' + id + '/pick', { i: +box.dataset.pick, when: w.dataset.w }).then(done); }
      const c = e.target.closest('[data-i]'); if (!c) return; box.dataset.pick = c.dataset.i; const ch = m.choices[+c.dataset.i];
      Q.mount(box, h`<p class="ask-q"><b>${ch.t}</b><br><small class="mute">いつやりますか？</small></p><div class="ask-opts">${ASKW.map(x => h`<button type="button" class="ask-b w" data-w="${x.k}">${x.label}</button>`)}<button type="button" class="ask-b back" data-back="1">選び直す</button></div>`);
    });
    list.addEventListener('click', e => { if (e.target.closest('[data-back]')) draw(true); });
    quick.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; ta.focus(); if (Q.fx && Q.fx.type) Q.fx.type(ta, b.dataset.t); else ta.value = b.dataset.t; });
    const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; };
    ta.addEventListener('input', fit);
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); f.requestSubmit(); } });
    /* 送る：画面にはすぐ出す。送信IDを付けるので、通信が切れて再送しても二重にならない。連続して送ってもよい */
    const newCid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    const sendOne = tmp => {
      tmp.pending = true; tmp.failed = false; draw(true);
      return Q.post('/c/chat', { body: tmp.body, cid: tmp.cid }).then(r => {
        if (r.ok) { tmp.pending = false; tmp.id = r.id; tmp.is_read = 0; draw(true); if (!r.dup && Q.fx && Q.fx.spark) { const rc = f.getBoundingClientRect(); Q.fx.spark(rc.right - 40, rc.top, 8); } return; }
        if (r.error === 'network' || !r.status || r.status >= 500) { tmp.pending = false; tmp.failed = true; draw(true); return; }
        msgs = msgs.filter(x => x !== tmp); draw(true); if (!ta.value) { ta.value = tmp.body; fit(); }
        $('#ch-err').textContent = Q.errMsg(r, { too_many: '送りすぎです。少し待ってからお試しください' });
      });
    };
    f.addEventListener('submit', e => {
      e.preventDefault(); const t = ta.value.trim(); if (!t) return; $('#ch-err').textContent = '';
      const tmp = { id: 'tmp' + Date.now() + Math.random().toString(36).slice(2, 5), cid: newCid(), sender_role: 'client', body: t, created_at: new Date().toISOString(), is_read: 0, pending: true };
      msgs = msgs.concat(tmp); ta.value = ''; fit(); sendOne(tmp);
    });
    draw(true);
    /* 受け取る：新着だけを軽く取る。画面が見えている間は3秒ごと。つながらないときは間隔を延ばし、つながったら自動で戻る */
    let fails = 0, timer = 0, busy = false;
    const net = ok => { const n = $('#ch-net'), lv = $('.chat-head .live'); if (n) n.hidden = ok; if (lv) lv.classList.toggle('off', !ok); };
    const poll = () => {
      if (busy || document.hidden) return Promise.resolve();
      busy = true;
      return Q.get('/c/chat/poll?after=' + seen).then(k => {
        busy = false; if (!list.isConnected) return;
        if (!k.ok) { if (k.status === 401) return; if (++fails >= 2) net(false); return; }
        fails = 0; net(true);
        const fresh = merge(k.messages);
        msgs.forEach(m => { if (m.sender_role === 'client' && typeof m.id === 'number' && m.id <= (k.readUpTo || 0)) m.is_read = 1; });
        draw(false);
        if (fresh && Q.fx && Q.fx.spark) Q.fx.spark(innerWidth * .3, innerHeight * .55, 7);
        if (App.S && App.S.chat) App.S.chat.unread = 0;
        msgs.filter(m => m.failed).forEach(sendOne);
      }).catch(() => { busy = false; });
    };
    const stop = () => { clearTimeout(timer); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); };
    const next = () => { clearTimeout(timer); if (!list.isConnected) return stop(); timer = setTimeout(() => poll().then(next), Math.min(20000, 3000 * (1 + fails))); };
    function wake() { if (!list.isConnected) return stop(); if (!document.hidden) { clearTimeout(timer); poll().then(next); } }
    document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
    next();
  });

  /* チャット以外の画面にいても、コーチからの返信が来たら印と一言でお知らせする（見えている間だけ・30秒ごと） */
  App.chatDot = () => {
    const S = App.S; if (!S || !S.chat || S.chat.mode === 'none') return; const n = S.chat.unread || 0;
    $$('a.dk[href="#/chat"]').forEach(a => { const side = !!a.closest('.side'), cls = side ? 'badge' : 'dot'; let el = a.querySelector('.' + cls); if (n && !el) { el = document.createElement(side ? 'span' : 'i'); el.className = cls; a.appendChild(el); } if (el) { if (!n) el.remove(); else if (side) el.textContent = n; } });
    $$('.menubtn').forEach(b => { let d = b.querySelector('.dot'); if (n && !d) { d = document.createElement('i'); d.className = 'dot'; b.appendChild(d); } if (d && !n) d.remove(); });
  };
  setInterval(() => {
    const S = App.S; if (document.hidden || !S || !S.chat || S.chat.mode === 'none' || (location.hash || '').indexOf('#/chat') === 0) return;
    Q.get('/c/chat/unread').then(j => { if (!j.ok || !j.info) return; const was = S.chat.unread || 0; S.chat.unread = j.info.unread; App.chatDot(); if (j.info.unread > was) Q.toast('コーチからメッセージが届きました'); });
  }, 30000);

  /* チャットが入口なので、次にやる1件と未対応の用事はここにも出す */
  const chatTop = S => {
    const a = S.actions.filter(x => x.status === 'planned' || x.status === 'returned').sort((x, y) => x.scheduled_at.localeCompare(y.scheduled_at))[0];
    const todo = (S.surveys || []).length + (S.dow >= 5 && !S.noteDone ? 1 : 0);
    return h`<div class="ch-top">${a ? h`<div class="ch-next"><div><small>次にやること${a.status === 'returned' ? '（差し戻し）' : ''}・${Q.at(a.scheduled_at)}</small><b>${a.title}</b></div><button class="btn pri sm" data-do="submitAct" data-id="${a.id}">提出する</button></div>`
      : h`<div class="ch-next"><div><small>次にやること</small><b>予定している行動はありません</b></div><button class="btn sm" data-do="addAction">決める</button></div>`}
      ${todo ? h`<a class="ch-todo" href="#/home">アンケート・週のノートが${todo}件あります ${raw(Q.ic.arrow)}</a>` : ''}</div>`;
  };
  /* コーチとのチャットと、メンバー同士・具体化AI（/talk）の切り替え。体験版にはメンバーがいないので出さない */
  const talkSeg = () => Q.demo && Q.demo.on ? '' : h`<nav class="ch-seg" aria-label="チャットの種類"><span class="btn sm pri" aria-current="page">コーチ</span><a class="btn sm" href="/talk">みんな・具体化AI</a></nav>`;
  App.views.chat = () => {
    Q.mount(root, App.shell('chat', h`<h1 class="sr">チャット</h1>${talkSeg()}${chatTop(App.S)}<div id="ch-box"><div class="skel"></div></div>`));
    App.chatInto($('#ch-box'));
  };
  /* 対話中心のプラン（アプリの機能がないプラン）でも、チャットだけは使えます */
  App.lockedChat = () => {
    document.body.classList.remove('hm');
    Q.mount(root, h`<div class="full chat-full"><a class="link-btn" href="#/home">${raw(Q.ic.back)} 戻る</a><h1 class="h1" style="margin:12px 0 14px">コーチに相談</h1>${talkSeg()}<div id="ch-box"><div class="skel"></div></div></div>`);
    App.chatInto($('#ch-box'));
  };
})();
