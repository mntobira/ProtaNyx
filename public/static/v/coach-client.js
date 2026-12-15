/* ProtaNyx コーチ管理: クライアント詳細（カルテ / マップ / 次回準備 / AI分析 / 思考整理 / 行動 / ノート / 月次 / 記録 / 設定） */
(function () {
  'use strict';
  const { h, raw, $, $$ } = Q, root = $('#root'), C = window.C;
  const TABS = [['ov', 'カルテ'], ['prep', '次回準備'], ['sv', 'アンケート'], ['ai', 'AI分析'], ['mind', '思考整理'], ['map', 'マップ'], ['act', '行動'], ['note', 'ノート'], ['rep', '月次'], ['log', '記録'], ['set', '設定']];
  const STAT = { approved: '承認済み', submitted: '確認待ち', planned: '予定', returned: '差し戻し' };
  const cur = { id: 0, tab: 'ov', D: null };
  const pre = (id, t) => h`<div class="pre" id="${id}">${t}</div>`;

  C.views.client = id => {
    id = +id; if (cur.id !== id) { cur.id = id; cur.tab = 'ov'; }
    Q.mount(root, C.shell('client', h`<a class="link-btn" href="#/clients">${raw(Q.ic.back)} クライアント一覧</a><div style="margin-top:16px">${C.skel('cd-box')}</div>`));
    load();
  };
  const load = () => Q.get('/k/clients/' + cur.id).then(j => {
    const box = $('#cd-box'); if (!box) return;
    if (!j.ok) return Q.mount(box, C.empty('lock', 'クライアントが見つかりません。'));
    cur.D = j; draw();
  });
  const draw = () => {
    const D = cur.D, c = D.client, box = $('#cd-box'); if (!box) return;
    Q.mount(box, h`<div class="ph"><div><p class="eyebrow">${c.planLabel}</p><h1 class="h1">${c.name}</h1><p class="mute" style="margin-top:6px">${c.goal || '目標は未設定'}</p></div>
      <div class="row wrap" style="gap:8px"><a class="btn pri sm" href="#/chat/${c.id}">${raw(Q.ic.chat)} 相談を開く</a></div></div>
      <div class="tabs" role="tablist">${TABS.map(t => h`<button role="tab" aria-selected="${cur.tab === t[0]}" class="${cur.tab === t[0] ? 'on' : ''}" data-do="cdTab" data-t="${t[0]}">${t[1]}</button>`)}</div><div id="cd-body"></div>`);
    body();
  };
  C.acts.agendaAi = el => {
    Q.busy(el, true);
    Q.post('/k/clients/' + cur.id + '/agenda', {}).then(r => {
      Q.busy(el, false);
      if (r.ok) { const b = $('#ag-box'), o = $('#ag-out'); if (o) o.textContent = r.items.map((x, i) => (i + 1) + '. ' + x.title + '（' + x.min + '分）\n　' + x.aim).join('\n'); if (b) b.hidden = false; return; }
      Q.toast(r.error === 'no_key' ? 'Gemini APIキーが未設定です。上の進行案（自動）をお使いください。' : r.error === 'too_many' ? '回数の上限です。しばらくしてからお試しください。' : '作れませんでした。もう一度お試しください。', 'error');
    });
  };
  C.acts.cdTab = el => { cur.tab = el.dataset.t; draw(); };
  C.acts.geminiRun = el => {
    Q.busy(el, true);
    Q.post('/k/clients/' + cur.id + '/ai', {}).then(r => {
      Q.busy(el, false);
      if (r.ok) { const b = $('#gm-box'), o = $('#gm-out'); if (o) o.textContent = r.text; if (b) b.hidden = false; return; }
      Q.toast(r.error === 'no_key' ? 'Gemini APIキーが未設定です。上の文章をコピーして他のAIで分析できます。' : r.error === 'too_many' ? '回数の上限です。しばらくしてからお試しください。' : '分析できませんでした。', 'error');
    });
  };
  const strip = s => h`<div class="strip">${s.map(x => h`<i class="${x.lit ? 'lit' : ''}${x.cur ? ' cur' : ''}" title="${x.w}"></i>`)}</div>`;
  const guard = t => cur.tab === t && $('#cd-body');

  /* マインドマップ描画 */
  const wrapTxt = (s, n) => { const o = []; for (let i = 0; i < s.length; i += n) o.push(s.slice(i, i + n)); return o.slice(0, 2); };
  const mindSvg = m => {
    const narrow = innerWidth < 700, W = narrow ? 360 : 780, gw = narrow ? 300 : 250, e = Q.esc;
    const COL = { theme: '#FF8DB7', keep: '#5FD6A6', problem: '#FF8B78', try: '#FFC857', wish: '#FFC857' };
    const hOf = g => 34 + g.items.length * 22 + 10;
    const left = [], right = []; let hl = 0, hr = 0;
    m.groups.forEach((g, i) => { if (narrow) { right.push(g); hr += hOf(g) + 14; } else if (hl <= hr) { left.push(g); hl += hOf(g) + 14; } else { right.push(g); hr += hOf(g) + 14; } });
    const cy0 = narrow ? 70 : Math.max(hl, hr) / 2 + 20, H = narrow ? 120 + hr : Math.max(hl, hr) + 40, cx = W / 2;
    let out = '', y;
    const box = (g, x, y0, side) => {
      const c = COL[g.kind] || '#FF8DB7', hh = hOf(g);
      let s = `<rect x="${x}" y="${y0}" width="${gw}" height="${hh}" rx="8" fill="#111733" stroke="${c}" stroke-opacity=".6"/><rect x="${x}" y="${y0}" width="4" height="${hh}" rx="2" fill="${c}"/>`;
      s += `<text x="${x + 16}" y="${y0 + 22}" font-size="13" font-weight="700" fill="${c}">${e(g.label)}${g.stars != null ? ' · ' + g.stars + '件' : ''}</text>`;
      g.items.forEach((it, k) => { s += `<text x="${x + 16}" y="${y0 + 44 + k * 22}" font-size="12" fill="#E4E6F2">・${e(it.t)}</text>`; });
      const ex = narrow ? x : side === 'L' ? x + gw : x, ey = y0 + hh / 2;
      const sx = narrow ? 24 : cx, sy = narrow ? 118 : cy0;
      const path = narrow ? `M${sx},${sy} L${sx},${ey} L${ex},${ey}` : `M${sx},${sy} C${(sx + ex) / 2},${sy} ${(sx + ex) / 2},${ey} ${ex},${ey}`;
      return `<path d="${path}" fill="none" stroke="${c}" stroke-opacity=".55" stroke-width="1.5"/>` + s;
    };
    y = narrow ? 134 : 20; left.forEach(g => { out += box(g, 12, y, 'L'); y += hOf(g) + 14; });
    y = narrow ? 134 : 20; right.forEach(g => { out += box(g, narrow ? 40 : W - gw - 12, y, 'R'); y += hOf(g) + 14; });
    const cl = wrapTxt(m.center, narrow ? 14 : 12), cw = narrow ? 300 : 170;
    const cxx = narrow ? 30 : cx - cw / 2, cyy = narrow ? 30 : cy0 - 30;
    const ctr = `<rect x="${cxx}" y="${cyy}" width="${cw}" height="${narrow ? 60 : 60}" rx="30" fill="#232C55" stroke="#FF8DB7"/>` + cl.map((t, i) => `<text x="${cxx + cw / 2}" y="${cyy + (cl.length > 1 ? 26 + i * 18 : 35)}" text-anchor="middle" font-size="14" font-weight="700" fill="#F4F1F8">${e(t)}</text>`).join('');
    return raw(`<svg class="mm" viewBox="0 0 ${W} ${H}" role="img" aria-label="思考の整理図" font-family="Zen Kaku Gothic New, Hiragino Sans, sans-serif">${out}${ctr}</svg>`);
  };

  function body() {
    const D = cur.D, c = D.client, el = $('#cd-body'), t = cur.tab;

    /* カルテ */
    if (t === 'ov') {
      Q.mount(el, h`<div class="skel"></div>`);
      Q.get('/k/clients/' + cur.id + '/karte').then(j => {
        if (!guard('ov')) return;
        if (!j.ok) return Q.mount(el, C.empty('lock', '読み込めませんでした。'));
        const a = j.auto, m = j.manual, r = a.risk, mx = Math.max(1, ...a.themes.map(x => x.stars)), pay = a.pay;
        Q.mount(el, h`<div class="grid2">
          <section class="card sun"><p class="eyebrow">いまの状態</p>
            ${r ? h`<p style="margin-top:10px"><span class="lvl ${r.level}"></span><b>${C.LV[r.level]}</b>（離脱リスク ${r.score}点）</p>${r.reasons.length ? h`<ul class="rs">${r.reasons.map(x => h`<li>${x}</li>`)}</ul>` : h`<p class="mute">気になる点はありません。</p>`}` : ''}
            <div class="kv" style="margin-top:12px"><div><p class="mute">累計の承認</p><p class="num">${a.total}<small>件</small></p></div><div><p class="mute">今月</p><p class="num">${a.month.ok}<small>/ ${a.month.total}</small></p></div><div><p class="mute">連続</p><p class="num">${a.streak}<small>週</small></p></div></div>${strip(D.streak.strip)}</section>
          <section class="card"><p class="eyebrow">テーマ別の動き</p><div class="bars" style="margin-top:12px">${a.themes.map(b => h`<div class="bar w"><b>${b.title}</b><i><u style="width:${Math.round(b.stars / mx * 100)}%"></u></i><em>${b.stars}</em></div>`)}</div></section></div>
          <div class="grid2" style="margin-top:12px"><section class="card"><p class="eyebrow">セッション</p><p style="margin-top:8px;font-weight:700">次回：${j.client.next_session_at ? Q.at(j.client.next_session_at) : '未設定'}</p><p class="mute">前回：${a.lastSession ? Q.md(a.lastSession.held_at.slice(0, 10)) + '「' + a.lastSession.title + '」' : '記録なし'}</p>
            ${a.survey[0] ? h`<p class="mute" style="margin-top:8px">直近のアンケート：満足度${a.survey[0].rating}/5・自信度${a.survey[0].confidence}/5</p>` : ''}</section>
          <section class="card"><p class="eyebrow">今月の支払い</p>${pay ? h`<p style="margin-top:8px"><b>¥${pay.amount.toLocaleString('ja-JP')}</b> <span class="tag ${pay.status === 'paid' ? 'sun' : pay.status === 'unpaid' ? 'coral' : ''}">${({ paid: '入金済み', unpaid: '未入金', waived: '免除' })[pay.status]}</span></p><p class="mute">期限 ${Q.md(pay.due)}</p>` : h`<p class="mute" style="margin-top:8px">請求はありません。</p>`}</section></div>
          ${j.client.profile ? h`<section class="card" style="margin-top:12px"><p class="eyebrow">初期設定の回答</p><p class="mute" style="margin-top:8px">分野：${j.client.domainLabel || j.client.profile.domain || '未回答'}　止まっていること：${j.client.profile.blocker || '未回答'}</p>${j.client.taste && j.client.taste.rows.length ? h`<p class="eyebrow" style="margin-top:12px">反映された項目（${j.client.taste.answered}/${j.client.taste.total}問）</p>${j.client.taste.rows.map(r => h`<div class="pr"><span class="tag sun">${r.pick}</span><span><b>${r.q}</b><br><span class="mute">反映：${r.note}</span></span></div>`)}` : ''}</section>` : ''}
          <form class="card stack" id="kt-f" style="margin-top:12px" novalidate><p class="eyebrow">コーチのメモ（本人には見えません）</p>
            <label class="f"><span>見立て</span><textarea class="in" name="view" rows="3" maxlength="800">${m.view}</textarea></label>
            <label class="f"><span>気がかり</span><textarea class="in" name="concern" rows="2" maxlength="800">${m.concern}</textarea></label>
            <label class="f"><span>次の一手</span><input class="in" name="next_step" maxlength="400" value="${m.next_step}"></label>
            <label class="f"><span>タグ（読点「、」やカンマで区切る）</span><input class="in" name="tags" maxlength="120" value="${m.tags.join('、')}" placeholder="例：朝型、完璧主義"></label>
            <div class="row"><button class="btn pri sm" type="submit">保存</button><span class="mute">${m.updated_at ? '最終更新 ' + Q.rel(m.updated_at) : ''}</span></div></form>`);
        $('#kt-f').addEventListener('submit', e => {
          e.preventDefault(); const f = e.currentTarget.elements, b = $('button', e.currentTarget); Q.busy(b, true);
          Q.put('/k/clients/' + cur.id + '/karte', { view: f.view.value.trim(), concern: f.concern.value.trim(), next_step: f.next_step.value.trim(), tags: f.tags.value.split(/[、,，\s]+/).map(s => s.trim()).filter(Boolean) }).then(r => { Q.busy(b, false); Q.toast(r.ok ? '保存しました' : Q.errMsg(r), r.ok ? '' : 'error'); });
        });
      });
    }

    /* 次回準備 */
    if (t === 'prep') {
      Q.mount(el, h`<div class="skel"></div>`);
      Q.get('/k/clients/' + cur.id + '/prep').then(j => {
        if (!guard('prep')) return;
        if (!j.ok) return Q.mount(el, C.empty('lock', '読み込めませんでした。'));
        const p = j.prep;
        Q.mount(el, h`<div class="ai-box"><b>自動でまとめた次回の準備です。</b>${c.next_session_at ? '次回は' + Q.at(c.next_session_at) + 'です。' : '次回の日程は未設定です。'}</div>
          <section class="card" style="margin-top:12px"><p class="eyebrow">現状</p><ul class="rs">${p.facts.map(f => h`<li>${f}</li>`)}</ul></section>
          ${p.hier && p.hier.length ? h`<section class="card" style="margin-top:12px"><p class="eyebrow">目標の階層</p>${p.hier.map(x => h`<div class="pr"><span class="tag">${{ mid: '中長期', year: '今年', month: '今月', week: '今週' }[x.level] || x.level}</span><span>${x.title}</span></div>`)}</section>` : ''}
          ${p.taste && p.taste.rows.length ? h`<section class="card" style="margin-top:12px"><div class="row sb wrap"><p class="eyebrow">反映された項目（本人の好み）</p><span class="mute">${p.taste.answered}/${p.taste.total}問</span></div>${p.taste.rows.map(r => h`<div class="pr"><span class="tag sun">${r.pick}</span><span><b>${r.q}</b><br><span class="mute">${r.note}</span></span></div>`)}</section>` : ''}
          ${p.preSurvey ? h`<section class="card" style="margin-top:12px"><div class="row sb wrap"><p class="eyebrow">事前アンケートの回答</p><span class="mute">${Q.at(p.preSurvey.at.slice(0, 16).replace('Z', ''))}</span></div>${p.preSurvey.rows.map(r => h`<div class="pr"><span class="tag ${r.type === 'scale' ? 'sun' : ''}">${r.type === 'scale' ? (r.v || '-') + '/5' : '記述'}</span><span><b>${r.t}</b>${r.type === 'scale' ? '' : h`<br><span class="mute">${r.v || '（未記入）'}</span>`}</span></div>`)}</section>` : h`<section class="card" style="margin-top:12px"><p class="eyebrow">事前アンケート</p><p class="mute" style="margin-top:6px">${c.next_session_at ? 'セッションの3日前に自動で届きます。まだ回答がありません。' : '次回の日程を設定すると、3日前に自動で届きます。'}</p></section>`}
          <section class="card" style="margin-top:12px"><p class="eyebrow">進行案</p>${p.agenda.map(a => h`<div class="pr"><span class="tag sun">${a.t.split('. ')[0]}</span><span><b>${a.t.split('. ')[1] || a.t}</b><br><span class="mute">${a.note}</span></span></div>`)}</section>
          <section class="card" style="margin-top:12px"><p class="eyebrow">聞いてみたい問い</p><ul class="rs">${p.questions.map(q => h`<li>${q}</li>`)}</ul></section>
          ${p.unanswered ? h`<section class="card" style="margin-top:12px"><p class="eyebrow">未返信の相談</p><p class="nt-v" style="margin-top:6px">${p.unanswered}</p></section>` : ''}
          <div class="row wrap" style="margin-top:14px;gap:8px"><button class="btn pri sm" data-do="copyEl" data-src="#pp-txt">準備シートをコピー</button><button class="btn sm" data-do="agendaAi" id="ag-btn">AIで当日の流れ案を作る</button><a class="btn sm" href="#/client/${cur.id}" data-do="cdTab" data-t="set">次回の日程を設定</a></div>
          <section class="card" style="margin-top:12px" id="ag-box" hidden><div class="row sb wrap"><p class="eyebrow">AIの流れ案（下書き）</p><button class="btn sm" data-do="copyEl" data-src="#ag-out">コピー</button></div><div class="pre" style="margin-top:10px" id="ag-out"></div><p class="mute" style="margin-top:8px">下書きです。内容を確認してから使ってください。</p></section>
          <div hidden id="pp-txt">${j.text}</div>`);
      });
    }

    /* アンケート */
    if (t === 'sv') {
      Q.mount(el, h`<div class="skel"></div>`);
      Q.get('/k/clients/' + cur.id + '/surveys').then(j => {
        if (!guard('sv')) return;
        if (!j.ok) return Q.mount(el, C.empty('lock', '読み込めませんでした。'));
        const K = { pre: '事前', post: '事後', ask: 'コーチから' };
        Q.mount(el, h`<div class="ai-box"><b>事前アンケートはセッションの3日前、事後アンケートは終了後に、自動で届きます。</b>ここから自由なアンケートも送れます。</div>
          <form class="card stack" id="sv-new" style="margin-top:12px" novalidate><p class="eyebrow">アンケートを送る</p>
            <label class="f"><span>タイトル</span><input class="in" name="title" maxlength="40" placeholder="例：今月のふり返り"></label>
            ${[1, 2, 3].map(i => h`<div class="row" style="gap:8px;align-items:flex-end"><label class="f" style="flex:1"><span>質問${i}</span><input class="in" name="q${i}" maxlength="80"></label><label class="f"><span>形式</span><select class="in" name="t${i}"><option value="text">自由記述</option><option value="scale">1〜5の点数</option></select></label></div>`)}
            <p class="err" id="sv-err"></p><button class="btn pri sm" type="submit">送る</button><p class="mute">本人のホームに表示され、チャットにも通知が入ります。</p></form>
          <section class="card" style="margin-top:12px"><p class="eyebrow">送った・届いたアンケート</p>${j.surveys.length ? j.surveys.map(x => h`<div class="pr" style="align-items:flex-start"><span class="tag ${x.answered_at ? 'sun' : ''}">${K[x.kind]}</span><span><b>${x.title}</b> <span class="mute">${x.answered_at ? '回答済み' : '未回答'}</span>${x.rows ? x.rows.map(r => h`<br><span class="mute">${r.t}</span> ${r.type === 'scale' ? (r.v || '-') + '/5' : (r.v || '（未記入）')}`) : ''}</span></div>`) : h`<p class="mute" style="margin-top:6px">まだありません。</p>`}</section>`);
        $('#sv-new').addEventListener('submit', e => {
          e.preventDefault(); const f = e.currentTarget, b = $('button', f), qs = [1, 2, 3].map(i => ({ t: f.elements['q' + i].value.trim(), type: f.elements['t' + i].value })).filter(x => x.t);
          if (!qs.length) { $('#sv-err').textContent = '質問を1つ以上入れてください'; return; }
          Q.busy(b, true);
          Q.post('/k/clients/' + cur.id + '/surveys', { title: f.elements.title.value.trim(), questions: qs }).then(r => { Q.busy(b, false); if (!r.ok) { $('#sv-err').textContent = Q.errMsg(r); return; } Q.toast('送りました'); body(); });
        });
      });
    }

    /* AI分析 */
    if (t === 'ai') {
      Q.mount(el, h`<div class="skel"></div>`);
      Q.get('/k/clients/' + cur.id + '/bundle').then(j => {
        if (!guard('ai')) return;
        if (!j.ok) return Q.mount(el, C.empty('lock', '読み込めませんでした。'));
        const K = j.counts;
        Q.mount(el, h`<p class="mute" style="margin-bottom:12px">PDCAノート・アンケート・セッション記録・チャット・行動の記録を1つにまとめました。「Geminiで分析」を押すか、下の文章をコピーしてお使いのAIに貼ると分析できます。</p>
          <section class="card"><p class="eyebrow">自動の所見</p>${j.insights.map(i => h`<div class="pr"><span class="tag ${i.kind === 'watch' ? 'coral' : i.kind === 'good' ? 'sun' : ''}">${i.kind === 'watch' ? '要確認' : i.kind === 'good' ? '良い点' : '参考'}</span><span>${i.text}</span></div>`)}</section>
          <section class="card" style="margin-top:12px"><div class="row sb wrap"><p class="eyebrow">AIに渡す文章</p><span class="mute">${K.notes}ノート・${K.surveys}アンケート・${K.sessions}セッション・${K.actions}行動・${j.chars.toLocaleString('ja-JP')}文字</span></div>
            <div style="margin-top:10px">${pre('ai-txt', j.text)}</div><div class="row wrap" style="margin-top:12px;gap:8px"><button class="btn pri sm" data-do="copyEl" data-src="#ai-txt">すべてコピー</button><button class="btn sm" data-do="geminiRun" id="gm-btn">Geminiで分析</button></div></section>
          <section class="card" style="margin-top:12px" id="gm-box" hidden><div class="row sb wrap"><p class="eyebrow">Geminiの分析結果</p><button class="btn sm" data-do="copyEl" data-src="#gm-out">コピー</button></div><div style="margin-top:10px" class="pre" id="gm-out"></div></section>`);
      });
    }

    /* 思考整理 */
    if (t === 'mind') {
      Q.mount(el, h`<div class="skel"></div>`);
      Q.get('/k/clients/' + cur.id + '/mindmap').then(j => {
        if (!guard('mind')) return;
        if (!j.ok) return Q.mount(el, C.empty('lock', '読み込めませんでした。'));
        Q.mount(el, h`<p class="mute" style="margin-bottom:12px">目標・行動・ノート・アンケートから、頭の中を1枚に整理しました。セッション中に一緒に見られます。</p>
          ${j.groups.length ? mindSvg(j) : C.empty('note', '材料がまだ足りません。ノートが提出されると描けます。')}
          <div class="row wrap" style="margin-top:12px;gap:8px"><button class="btn pri sm" data-do="copyEl" data-src="#mm-md">テキストでコピー</button><button class="btn sm" data-do="printMind">印刷・PDF保存</button></div><div hidden id="mm-md">${j.markdown}</div>`);
      });
    }

    /* マップ・目標編集 */
    if (t === 'map') {
      const st = { goal: c.goal || '', br: D.nodes.filter(n => n.kind === 'branch').map(b => ({ id: b.id, title: b.title })) }, max = c.max, sz = Q.map.size();
      const dr = () => {
        Q.mount(el, h`<p class="mute" style="margin-bottom:10px">本人のアプリに表示されている、いまのマップです。</p>
          <div class="mapcard big">${raw(Q.map.render({ goal: c.goal || '目標は未設定', nodes: D.nodes, acts: D.actions, W: sz.W, H: sz.H, interactive: false }))}</div>
          <form class="card stack" id="tr-f" style="margin-top:16px" novalidate><p class="eyebrow">目標とテーマを編集</p><p class="mute">本人のマップを直接書き換えます（${c.planLabel}：テーマは${max}つまで）。</p>
          <label class="f"><span>目標</span><input class="in" name="goal" maxlength="60" value="${st.goal}"></label>
          <div>${st.br.map((b, i) => h`<div class="br-edit"><span class="br-n">${i + 1}</span><input class="in" data-i="${i}" maxlength="24" value="${b.title}">${st.br.length > 2 ? h`<button type="button" class="btn sm ghost" data-rm="${i}" aria-label="削除">${raw(Q.ic.x)}</button>` : ''}</div>`)}
          ${st.br.length < max ? h`<button type="button" class="btn sm" data-add>${raw(Q.ic.plus)} テーマを足す</button>` : ''}</div><p class="err" id="tr-err"></p><button class="btn pri" type="submit">保存</button></form>`);
        const f = $('#tr-f'), sync = () => { st.goal = f.elements.goal.value; $$('[data-i]', f).forEach(i => { st.br[+i.dataset.i].title = i.value; }); };
        f.addEventListener('click', e => { const rm = e.target.closest('[data-rm]'), ad = e.target.closest('[data-add]'); if (rm) { sync(); st.br.splice(+rm.dataset.rm, 1); dr(); } if (ad) { sync(); st.br.push({ title: '' }); dr(); } });
        f.addEventListener('submit', e => {
          e.preventDefault(); sync(); const list = st.br.filter(b => b.title.trim()), b = $('button[type=submit]', f); Q.busy(b, true);
          Q.put('/k/clients/' + cur.id + '/tree', { goal: st.goal.trim(), branches: list }).then(j => { Q.busy(b, false); if (!j.ok) return ($('#tr-err').textContent = '目標と2つ以上のテーマが必要です'); Q.toast('保存しました'); load(); });
        });
      };
      dr();
    }

    /* 行動 */
    if (t === 'act') {
      Q.mount(el, D.actions.length ? h`<div class="card" style="overflow-x:auto"><table class="tb"><thead><tr><th>日時</th><th>行動</th><th>テーマ</th><th>状態</th><th></th></tr></thead><tbody>${D.actions.map(a => h`<tr><td style="white-space:nowrap">${Q.at(a.scheduled_at)}<br><span class="mute">${a.minutes}分${a.resched ? '・日程変更' + a.resched : ''}</span></td>
        <td style="min-width:200px">${a.title}${a.sub_text ? h`<br><span class="mute">${a.sub_text}</span>` : ''}${C.safeUrl(a.sub_url) ? h`<br><a class="link" href="${a.sub_url}" target="_blank" rel="noopener noreferrer">URL</a>` : ''}${a.sub_img ? h`<br><button class="thumb" data-do="showImg" data-k="${a.sub_img}">${raw(Q.ic.cam)} 写真</button><div data-img></div>` : ''}${a.review_comment ? h`<br><span class="rv-c">${a.review_comment}</span>` : ''}</td>
        <td>${a.node_title || ''}</td><td><span class="tag ${a.status === 'approved' ? 'sun' : a.status === 'returned' ? 'coral' : a.status === 'submitted' ? 'sea' : ''}">${STAT[a.status]}</span></td>
        <td></td></tr>`)}</tbody></table></div>` : C.empty('star', '行動はまだありません。'));
    }

    /* ノート */
    if (t === 'note') {
      Q.mount(el, D.notes.length ? D.notes.map(n => h`<article class="card" style="margin-bottom:14px"><p class="eyebrow">${Q.md(n.week_start)} の週</p>
        ${[['okr', '目標'], ['keep', 'Keep'], ['problem', 'Problem'], ['try', 'Try'], ['next_actions', '来週']].map(k => n[k[0]] ? h`<p class="nt-k">${k[1]}</p><p class="nt-v">${n[k[0]]}</p>` : '')}
        <label class="f" style="margin-top:14px"><span>コーチのコメント</span><textarea class="in" rows="2" maxlength="600" data-nc="${n.week_start}">${n.coach_comment || ''}</textarea></label><button class="btn sm" style="margin-top:8px" data-do="saveNc" data-w="${n.week_start}">コメントを保存</button></article>`) : C.empty('note', '提出されたノートはまだありません。'));
    }

    /* 月次 */
    if (t === 'rep') {
      const r = D.report, d = r.data, s = d.stats;
      Q.mount(el, h`<section class="card"><p class="eyebrow">${r.month} の分析</p>${s.total ? h`<div class="kv" style="margin-top:8px"><div><p class="mute">達成率</p><p class="num">${s.rate}<small>%</small></p></div><div><p class="mute">承認</p><p class="num">${s.approved}<small>/ ${s.total}</small></p></div><div><p class="mute">日程変更率</p><p class="num">${s.reschedRate}<small>%</small></p></div></div>
        <div style="margin-top:10px">${d.principles.map(p => h`<div class="pr"><span class="tag ${p.kind === 'go' ? 'mint' : 'coral'}">${p.kind === 'go' ? '続ける' : 'やめる'}</span><span>${p.text}</span></div>`)}</div>` : h`<p class="mute" style="margin-top:8px">この月のデータはまだありません。</p>`}</section>
        <section class="card" style="margin-top:14px"><label class="f"><span>総評コメント（本人の月次レポートに表示）</span><textarea class="in" rows="4" maxlength="800" id="rp-c">${r.coach_comment || ''}</textarea></label><button class="btn pri sm" style="margin-top:10px" data-do="saveRc" data-m="${r.month}">保存</button></section>`);
    }

    /* 記録 */
    if (t === 'log') {
      Q.mount(el, h`<div class="skel"></div>`);
      Q.get('/k/clients/' + cur.id + '/log').then(j => {
        if (!guard('log')) return;
        if (!j.ok) return Q.mount(el, C.empty('note', '読み込めませんでした。'));
        const KD = { action: ['提出', 'sun'], note: ['週ノート', ''], report: ['月次', ''], session: ['セッション', 'sea'], memo: ['非公開メモ', 'coral'] };
        const day = ts => new Date(new Date(C.utc(ts)).getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
        Q.mount(el, h`<form class="card stack" id="lg-f" novalidate><p class="eyebrow">セッションの記録をつける</p>
          <p class="mute">提出物・フィードバック・ノートは自動で記録に積み上がります。ここでは対話の内容だけ書けば完結します。</p>
          <div class="grid2"><label class="f"><span>タイトル</span><input class="in" name="title" maxlength="60" placeholder="例：4月の振り返りセッション"></label>
          <label class="f"><span>日時</span><input class="in" type="datetime-local" name="at" value="${C.nowLocal()}"></label></div>
          <label class="f"><span>内容</span><textarea class="in" name="body" rows="9" maxlength="4000" placeholder="決まったこと、気づき、次にやること"></textarea></label>
          <label class="f"><span>公開範囲</span><select class="in" name="kind"><option value="session">本人にも見える（セッション記録）</option><option value="memo">コーチだけ（非公開メモ）</option></select></label>
          <p class="err" id="lg-err"></p><div class="row wrap"><button class="btn pri sm" type="submit">記録を残す</button><button class="btn sm" type="button" id="lg-dr">自動で下書きを入れる</button></div></form>
          <div class="sec"><h2 class="h2">時系列</h2></div>
          ${j.items.length ? j.items.map(it => { const k = KD[it.kind] || KD.memo; return h`<article class="card" style="margin-bottom:10px"><p class="lg-meta"><span class="tag ${k[1]}">${k[0]}</span><span>${day(it.ts)}</span>${it.node ? h`<span class="tag">${it.node}</span>` : ''}</p>
            <h3 class="lg-t">${it.kind === 'note' ? it.title + ' の週' : it.title}</h3>${it.body ? h`<p class="lg-b">${it.body}</p>` : ''}
            ${C.safeUrl(it.url) ? h`<p class="lg-b"><a class="link" href="${it.url}" target="_blank" rel="noopener noreferrer">${it.url}</a></p>` : ''}
            ${it.comment ? h`<div class="lg-fb"><small>コーチ</small>${it.comment}</div>` : ''}
            ${it.id ? h`<button class="btn sm ghost" style="margin-top:10px" data-do="delLog" data-id="${it.id}">削除</button>` : ''}</article>`; }) : C.empty('note', 'まだ記録はありません。')}`);
        const f = $('#lg-f');
        $('#lg-dr').addEventListener('click', () => { if (f.elements.body.value.trim() && !confirm('入力中の内容を下書きで置き換えますか？')) return; f.elements.body.value = j.draft; if (!f.elements.title.value) f.elements.title.value = '振り返りセッション'; });
        f.addEventListener('submit', e => {
          e.preventDefault(); const b = $('button[type=submit]', f), err = $('#lg-err'); err.textContent = '';
          Q.busy(b, true);
          Q.post('/k/clients/' + cur.id + '/journal', { kind: f.elements.kind.value, title: f.elements.title.value.trim(), body: f.elements.body.value.trim(), at: f.elements.at.value }).then(r => {
            Q.busy(b, false); if (!r.ok) { err.textContent = 'タイトルと内容を入れてください'; return; } Q.toast('記録を残しました'); body();
          });
        });
      });
    }

    /* 設定 */
    if (t === 'set') {
      Q.mount(el, h`<div class="grid2"><form class="card stack" id="se-f" novalidate><p class="eyebrow">次回のセッション</p>
          <label class="f"><span>日時（空にすると未設定）</span><input class="in" type="datetime-local" name="at" value="${c.next_session_at || ''}"></label>
          <label class="f"><span>ミートURL（https://）</span><input class="in" type="url" name="meet" value="${c.meet_url || ''}" placeholder="https://meet.google.com/..."></label>
          <label class="f"><span>メモ（本人に表示）</span><input class="in" name="note" maxlength="300" value="${c.session_note || ''}"></label><p class="err" id="se-err"></p><button class="btn pri sm" type="submit">保存</button><p class="mute">前日までに自動でリマインドがチャットに届きます。</p></form>
        <form class="card stack" id="pl-f"><p class="eyebrow">プラン</p><label class="f"><span>プラン</span><select class="in" name="plan">${Object.keys(C.PL).map(k => h`<option value="${k}"${c.plan === k ? raw(' selected') : ''}>${C.PL[k]}</option>`)}</select></label>
          <p class="mute">変更したら、テーマの数・チャット・承認の方法がすぐ切り替わります。</p><button class="btn sm" type="submit">プランを変更</button></form>
        <form class="card stack" id="ct-f" novalidate><p class="eyebrow">契約とGoogleログイン</p>
          <label class="f"><span>契約の状態</span><select class="in" name="status"><option value="active"${c.contract_status !== 'paused' ? raw(' selected') : ''}>契約中（ログインできる）</option><option value="paused"${c.contract_status === 'paused' ? raw(' selected') : ''}>停止中（ログインできない）</option></select></label>
          <label class="f"><span>Googleログインに使うメール</span><input class="in" type="email" name="email" value="${c.contract_email || ''}" placeholder="${c.email}"></label>
          <p class="mute">${c.google_linked ? 'Googleアカウントと紐づいています。メールを変えると、紐づけが外れます。' : '空のときは、登録メールと同じGoogleアカウントだけ入れます。'}　契約中の人だけがGoogleで入れます。自動での新規登録はありません。</p><p class="err" id="ct-err"></p><button class="btn sm" type="submit">保存</button></form></div>`);
      $('#se-f').addEventListener('submit', e => {
        e.preventDefault(); const f = e.currentTarget, b = $('button', f); Q.busy(b, true);
        Q.put('/k/clients/' + cur.id + '/session', { at: f.elements.at.value, meet: f.elements.meet.value.trim(), note: f.elements.note.value.trim() }).then(j => { Q.busy(b, false); if (!j.ok) return ($('#se-err').textContent = j.error === 'url' ? 'URLは https:// から入れてください' : '日時を確認してください'); Q.toast('保存しました'); load(); });
      });
      $('#ct-f').addEventListener('submit', e => { e.preventDefault(); const f = e.currentTarget; Q.put('/k/clients/' + cur.id + '/contract', { status: f.elements.status.value, email: f.elements.email.value.trim() }).then(j => { if (!j.ok) return ($('#ct-err').textContent = j.error === 'email' ? 'メールの形式を確認してください' : j.error === 'exists' ? 'このメールは、ほかの人が使っています' : '保存できませんでした'); Q.toast('保存しました'); load(); }); });
      $('#pl-f').addEventListener('submit', e => { e.preventDefault(); Q.put('/k/clients/' + cur.id + '/plan', { plan: e.currentTarget.elements.plan.value }).then(j => { if (!j.ok) return Q.toast(Q.errMsg(j), 'error'); Q.toast('プランを変更しました'); C.load(); load(); }); });
    }
  }
  C.acts.printMind = () => window.print();
  C.acts.delLog = el => { if (!confirm('この記録を削除しますか？')) return; Q.del('/k/clients/' + cur.id + '/journal/' + el.dataset.id).then(() => body()); };
  C.acts.saveNc = el => { const w = el.dataset.w, ta = $('[data-nc="' + w + '"]'); Q.busy(el, true); Q.put('/k/clients/' + cur.id + '/note-comment', { week: w, comment: ta.value.trim() }).then(j => { Q.busy(el, false); Q.toast(j.ok ? '保存しました' : Q.errMsg(j), j.ok ? '' : 'error'); }); };
  C.acts.saveRc = el => { Q.busy(el, true); Q.put('/k/clients/' + cur.id + '/report-comment', { month: el.dataset.m, comment: $('#rp-c').value.trim() }).then(j => { Q.busy(el, false); Q.toast(j.ok ? '保存しました' : Q.errMsg(j), j.ok ? '' : 'error'); }); };
})();
