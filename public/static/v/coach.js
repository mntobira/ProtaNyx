/* ProtaNyx コーチ管理: 基盤 / 承認 / リスク / チャット / 生徒 / 日程 / 集金 / 振り返り / 仲間 / 招待 / 申込 */
(function () {
  'use strict';
  const { h, raw, $, $$ } = Q, root = $('#root');
  const C = (window.C = { D: null, views: {}, acts: {}, view: 'queue' });
  const PL = Object.fromEntries(Object.entries(window.QPLANS || {}).map(([k, v]) => [k, v.short]));
  const LV = { high: '要対応', mid: '注意', low: '順調' };
  C.PL = PL; C.LV = LV; C.X = raw('<button class="x" data-x aria-label="閉じる">' + Q.ic.x + '</button>');
  C.safeUrl = u => (/^https?:\/\/[^\s]+$/i.test(u || '') ? u : '');
  C.empty = (kind, t) => {
    const retry = t === '読み込めませんでした。';
    return h`<div class="empty">${raw(Q.art.empty(kind))}<p>${retry ? '読み込めませんでした。電波を確かめて、もう一度ためしてください。' : t}</p>${retry ? h`<button class="btn sm" style="margin-top:12px" data-do="reloadPage">もう一度読み込む</button>` : ''}</div>`;
  };
  C.skel = id => h`<div id="${id}"><div class="skel"></div></div>`;
  C.utc = s => s.replace(' ', 'T') + (/Z$/.test(s) ? '' : 'Z');
  C.nowLocal = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16);
  C.head = (eb, title, sub, right) => h`<div class="ph"><div><h1 class="h1">${title}</h1>${sub ? h`<p class="mute" style="margin-top:6px">${sub}</p>` : ''}</div>${right || ''}</div>`;

  /* ナビ */
  const MAIN = [['queue', '承認', 'inbox'], ['risk', '離脱リスク', 'alert'], ['chat', '相談', 'chat'], ['clients', 'クライアント', 'users']];
  const SUB = [['schedule', '日程', 'cal'], ['pay', '集金', 'yen'], ['review', '振り返り', 'chart'], ['league', '仲間ボード', 'people'], ['invites', '招待コード', 'ticket'], ['apps', '体験申込', 'mail'], ['status', '機能の実装状況', 'chart']];
  const badge = k => { const D = C.D, b = D.badges || {}; return ({ queue: D.queue.length, risk: b.risk, chat: b.unread, pay: b.unpaid, apps: D.newApps })[k] || 0; };
  const owner = v => (v === 'client' ? 'clients' : v);
  C.shell = (view, inner) => {
    const D = C.D, on = owner(view), subOn = SUB.some(s => s[0] === on);
    const link = (n, cls) => h`<a class="dk${on === n[0] ? ' on' : ''}${cls || ''}" href="#/${n[0]}">${raw(Q.ic[n[2]])}<span>${n[1]}</span>${badge(n[0]) ? h`<i class="dot"></i>` : ''}</a>`;
    const side = n => h`<a class="dk${on === n[0] ? ' on' : ''}" href="#/${n[0]}">${raw(Q.ic[n[2]])}<span>${n[1]}</span>${badge(n[0]) ? h`<span class="badge">${badge(n[0])}</span>` : ''}</a>`;
    return h`<div class="app">
      <aside class="side"><a class="brand" href="#/queue">${raw(Q.art.logo())}<span>ProtaNyx<br><small>コーチ</small></span></a>
        <nav aria-label="管理メニュー">${MAIN.map(side)}<p class="grp">管理</p>${SUB.map(side)}</nav>
        <div class="foot">${D.me.name} コーチ<br><button class="link" data-do="logout">ログアウト</button></div></aside>
      <div><header class="top"><a class="brand" href="#/queue">${raw(Q.art.logo())}<span>コーチ</span></a><button class="iconbtn" data-do="logout" aria-label="ログアウト">${raw(Q.ic.out)}</button></header>
        <main class="page c-page view" id="view" tabindex="-1">${inner}</main></div>
      <div class="dock"><nav aria-label="管理メニュー">${MAIN.map(n => link(n))}<a class="dk${subOn || on === 'more' ? ' on' : ''}" href="#/more">${raw(Q.ic.doc)}<span>その他</span>${(badge('pay') + badge('apps')) ? h`<i class="dot"></i>` : ''}</a></nav></div></div>`;
  };
  /* 相談の未読の印だけを、画面を作り直さずに更新する */
  C.badgeSync = () => {
    const n = badge('chat');
    $$('a.dk[href="#/chat"]').forEach(a => {
      const side = !!a.closest('.side'), cls = side ? 'badge' : 'dot'; let el = a.querySelector('.' + cls);
      if (n && !el) { el = document.createElement(side ? 'span' : 'i'); el.className = cls; a.appendChild(el); }
      if (el) { if (!n) el.remove(); else if (side) el.textContent = n; }
    });
  };
  /* どの画面にいても、新しい相談が届いたら印と一言でお知らせする（見えている間だけ・20秒ごと） */
  let lastUnread = null;
  setInterval(() => {
    if (document.hidden || !C.D) return;
    Q.get('/k/unread').then(j => {
      if (!j.ok) return; const b = (C.D.badges = C.D.badges || {}), was = b.unread || 0; b.unread = j.unread; C.badgeSync();
      if (lastUnread !== null && j.unread > was && !(C.view === 'chat' && C.arg)) Q.toast('新しい相談が届きました');
      lastUnread = j.unread;
    });
  }, 20000);
  C.load = () => Q.get('/k/home').then(j => { if (j.ok) C.D = j; return j; });
  C.reload = () => C.load().then(() => C.render(true));
  C.render = keep => {
    const m = (location.hash || '#/queue').replace(/^#\//, '').split('/'); C.view = m[0] || 'queue'; C.arg = m[1] || '';
    const v = C.views[C.view] || C.views.queue, y = scrollY; v(C.arg); if (keep === true) scrollTo(0, y); else scrollTo(0, 0);
  };
  document.addEventListener('click', e => { const el = e.target.closest('[data-do]'); if (!el || el.tagName === 'SELECT') return; const f = C.acts[el.dataset.do]; if (f) { e.preventDefault(); f(el, e); } });
  C.acts.reloadPage = () => location.reload();
  C.acts.logout = () => Q.push.leave('coach').then(() => Q.post('/auth/logout')).then(() => { location.href = '/'; });
  C.acts.copy = el => { (navigator.clipboard ? navigator.clipboard.writeText(el.dataset.t) : Promise.reject()).then(() => Q.toast('コピーしました'), () => Q.toast('コピーできませんでした', 'error')); };
  C.acts.copyEl = el => { const t = ($(el.dataset.src) || {}).textContent || ''; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => Q.toast('コピーしました'), () => Q.toast('コピーできませんでした', 'error')); };
  C.acts.showImg = el => {
    const box = el.nextElementSibling; if (box.firstChild) { box.innerHTML = ''; return; }
    Q.get('/k/submissions/' + el.dataset.k + '/image').then(j => { if (j.ok && /^data:image\/(jpeg|png|webp);base64,/.test(j.image)) Q.mount(box, h`<img class="q-img" src="${j.image}" alt="提出された写真">`); else Q.toast('写真を読み込めません', 'error'); });
  };
  window.addEventListener('hashchange', () => { if (C.D) C.render(); });
  Q.authLost = () => { location.href = '/'; };

  /* ===== 承認（AI下書きを確認して、ワンタップで承認） ===== */
  const stCount = () => {
    const cards = $$('.st-card').filter(c => $('[data-do=stChk]', c).checked);
    const ok = cards.filter(c => c.dataset.dec === 'approved').length, rt = cards.length - ok;
    const bar = $('#st-bar'); if (!bar) return;
    $('#st-sum').textContent = cards.length ? `${cards.length}件を選択（承認${ok}・差し戻し${rt}）` : '選択なし';
    $('#st-run').disabled = !cards.length;
  };
  const draftBox = a => a.draft.ok
    ? h`<p class="mute" style="margin-top:12px"><b>AIの下書き</b>：${a.draft.decision === 'approved' ? '承認' : '差し戻し'}の案。内容を確認し、必要なら直してください。</p>`
    : h`<p class="warn-line" style="margin-top:12px"><b>下書き未作成</b>：${a.draft.reason}。コメントを自分で書くか、<button class="link" data-do="stRedo" data-id="${a.id}">もう一度作る</button>。</p>`;
  C.views.queue = () => {
    Q.mount(root, C.shell('queue', h`${C.head('', '承認', '提出された行動を確認して、承認または差し戻します。AIの下書きは確認するまで本人に届きません。')}<div id="st-box">${C.skel('st-sk')}</div>`));
    Q.get('/k/stack').then(j => {
      const box = $('#st-box'); if (!box) return;
      if (!j.ok) return Q.mount(box, C.empty('lock', '読み込めませんでした。'));
      if (!j.items.length) return Q.mount(box, C.empty('star', '承認待ちはありません。'));
      const miss = j.items.filter(i => !i.draft.ok).length;
      Q.mount(box, h`<div class="ai-box">${j.items.length}件が承認待ちです。${miss ? h`そのうち${miss}件はAIの下書きがありません。` : 'すべてAIの下書きがあります。'}承認するまで、本人には「確認待ち」と表示されます。</div>
        <div class="row" style="margin:14px 0 6px;justify-content:space-between"><button class="btn sm ghost" data-do="stAll">すべて選択 / 解除</button></div>
        <div class="q-grid">${j.items.map(a => { const dec = a.draft.ok ? a.draft.decision : 'approved'; return h`<article class="card q-item st-card" data-id="${a.id}" data-dec="${dec}" style="margin-bottom:12px">
          <div class="row" style="align-items:flex-start;gap:12px"><input type="checkbox" class="chk" data-do="stChk" ${a.draft.ok ? 'checked' : ''} aria-label="選択"><div style="flex:1;min-width:0">
          <p class="row wrap" style="gap:8px"><a class="link" href="#/client/${a.uid}">${a.name}</a><span class="tag">${PL[a.plan]}</span>${a.node_title ? h`<span class="tag sun">${a.node_title}</span>` : ''}</p>
          <h3 style="font-size:16px;font-weight:700;margin:8px 0 4px">${a.title}</h3>
          <p class="mute">${Q.at(a.scheduled_at)}・${a.minutes}分・${a.place}${a.resched ? '・日程変更' + a.resched + '回' : ''}・提出 ${Q.rel(a.done_at)}</p></div></div>
          ${a.text ? h`<div class="sub">${a.text}</div>` : ''}
          ${C.safeUrl(a.url) ? h`<p style="margin-top:8px"><a class="link" href="${a.url}" target="_blank" rel="noopener noreferrer">${a.url}</a></p>` : ''}
          ${a.has_img ? h`<button class="thumb" data-do="showImg" data-k="${a.sub_id}">${raw(Q.ic.cam)} 写真を見る</button><div data-img></div>` : ''}
          ${draftBox(a)}
          <div class="chips" style="margin:10px 0">${['approved', 'returned'].map(d => h`<button type="button" class="chip${dec === d ? ' on' : ''}" data-do="stDec" data-d="${d}">${d === 'approved' ? '承認する' : '差し戻す'}</button>`)}</div>
          <textarea class="in" rows="3" maxlength="500" data-cm aria-label="本人に届くコメント" placeholder="本人に届くコメント">${a.draft.ok ? a.draft.comment : ''}</textarea>
        </article>`; })}</div>
        <div class="sticky-bar" id="st-bar"><span id="st-sum" class="mute"></span><button class="btn pri" id="st-run" data-do="stRun">選択した分を承認・差し戻し</button></div>`);
      stCount();
    });
  };
  C.acts.stChk = () => stCount();
  document.addEventListener('change', e => { if (e.target.matches('[data-do=stChk]')) stCount(); });
  C.acts.stAll = () => { const cs = $$('[data-do=stChk]'), all = cs.every(c => c.checked); cs.forEach(c => { c.checked = !all; }); stCount(); };
  C.acts.stDec = el => {
    const card = el.closest('.st-card'); card.dataset.dec = el.dataset.d; $$('.chip', card).forEach(c => c.classList.toggle('on', c === el)); stCount();
  };
  C.acts.stRedo = el => {
    const card = el.closest('.st-card'); Q.busy(el, true);
    Q.post('/k/draft/' + el.dataset.id, {}).then(j => {
      Q.busy(el, false);
      if (!j.ok) return Q.toast(j.error === 'no_key' ? 'AIの接続設定がありません' : j.error === 'too_many' ? '回数の上限です。時間をおいてください' : '下書きを作れませんでした', 'error');
      $('[data-cm]', card).value = j.draft.comment; card.dataset.dec = j.draft.decision; $$('.chip', card).forEach(c => c.classList.toggle('on', c.dataset.d === j.draft.decision));
      $('[data-do=stChk]', card).checked = true; stCount(); Q.toast('下書きを作りました');
    });
  };
  C.acts.stRun = el => {
    const items = $$('.st-card').filter(c => $('[data-do=stChk]', c).checked).map(c => ({ id: +c.dataset.id, decision: c.dataset.dec, comment: $('[data-cm]', c).value.trim() }));
    if (!items.length) return;
    if (items.some(i => i.decision === 'returned' && !i.comment)) return Q.toast('差し戻しにはコメントを入れてください', 'error');
    if (items.some(i => i.decision === 'approved' && !i.comment) && !confirm('コメントが空のものがあります。コメントなしで承認しますか？')) return;
    Q.busy(el, true);
    Q.post('/k/stack/run', { items }).then(j => {
      Q.busy(el, false);
      if (!j.ok) return Q.toast(Q.errMsg(j, { state: 'すでに処理されています' }), 'error');
      Q.toast(`承認${j.approved}件・差し戻し${j.returned}件`);
      // 処理したカードが、横へ流れて消えてから一覧を更新する
      const done = $$('.st-card').filter(c => $('[data-do=stChk]', c).checked);
      if (Q.reduced || !done.length) return C.reload();
      done.forEach((c, i) => { c.style.animationDelay = (i * 60) + 'ms'; c.classList.add('leave'); const r = c.getBoundingClientRect(); setTimeout(() => Q.fx && Q.fx.spark(r.right - 30, r.top + r.height / 2, 7), i * 60); }); setTimeout(() => C.reload(), 480 + done.length * 60);
    });
  };

  /* ===== 離脱リスク ===== */
  C.views.risk = () => {
    Q.mount(root, C.shell('risk', h`${C.head('ALERT', '離脱リスク', '赤＝要対応、黄＝注意、緑＝順調。判定の理由を1行で表示します。')}<div id="rk-box">${C.skel('rk-sk')}</div>`));
    Q.get('/k/risk').then(j => {
      const box = $('#rk-box'); if (!box) return;
      if (!j.ok) return Q.mount(box, C.empty('lock', '読み込めませんでした。'));
      const hot = j.items.filter(r => r.level !== 'low'), calm = j.items.filter(r => r.level === 'low');
      const COL = { high: '赤', mid: '黄', low: '緑' };
      const card = r => h`<article class="card risk-${r.level}" style="margin-bottom:12px"><div class="row sb" style="align-items:flex-start"><div>
          <p><span class="lvl ${r.level}"></span><b>${r.name}</b> <span class="tag">${PL[r.plan]}</span> <span class="tag ${r.level === 'high' ? 'coral' : r.level === 'mid' ? 'sun' : ''}">${COL[r.level]}：${LV[r.level]}</span></p>
          <p class="risk-why">${r.reasons[0] || '特に問題はありません'}${r.reasons.length > 1 ? '（ほか' + (r.reasons.length - 1) + '件）' : ''}</p>
          ${r.goal ? h`<p class="mute" style="margin-top:2px">${r.goal}</p>` : ''}</div></div>
        ${r.reasons.length > 1 ? h`<details class="risk-more"><summary>理由をすべて見る</summary><ul class="rs">${r.reasons.map(x => h`<li>${x}</li>`)}</ul></details>` : ''}
        <div class="row wrap" style="margin-top:12px;gap:8px"><a class="btn pri sm" href="#/chat/${r.id}">声をかける</a><a class="btn sm" href="#/client/${r.id}">カルテを見る</a></div></article>`;
      Q.mount(box, h`${hot.length ? h`<div class="q-grid">${hot.map(card)}</div>` : C.empty('star', 'いま注意が必要な人はいません。')}
        ${calm.length ? h`<p class="grp-t">順調（${calm.length}名）</p><div class="card">${calm.map(r => h`<a class="lrow" href="#/client/${r.id}" style="padding:8px 0"><span><span class="lvl low"></span>${r.name}</span><span class="mute">緑：順調</span></a>`)}</div>` : ''}`);
    });
  };

  /* ===== 相談（チャット） ===== */
  const utcS = x => (/Z$/.test(x) ? x : String(x).replace(' ', 'T') + 'Z');
  const linkify = t => raw(Q.esc(t).replace(/https?:\/\/[^\s<]+/g, u => '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>'));
  const dayOf = iso => { const d = new Date(utcS(iso)); return (d.getMonth() + 1) + '月' + d.getDate() + '日'; };
  const hmOf = iso => { const d = new Date(utcS(iso)); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const cBubble = m => h`<div class="msg ${m.sender_role === 'coach' ? 'me' : 'them'}${m.auto ? ' auto' : ''}${m.pending ? ' pend' : ''}${m.failed ? ' fail' : ''}">${linkify(m.body)}<small>${m.auto ? '自動送信・' : ''}${m.failed ? '送れませんでした' : m.pending ? '送信中' : hmOf(m.created_at)}${m.sender_role === 'coach' && m.is_read && !m.pending && !m.failed ? '・既読' : ''}${m.failed ? h` <button type="button" class="link" data-retry="${m.cid}">もう一度送る</button>` : ''}</small></div>`;
  const cBubbles = msgs => { let last = ''; const out = []; msgs.forEach(m => { const d = dayOf(m.created_at); if (d !== last) { last = d; out.push(h`<p class="day"><span>${d}</span></p>`); } out.push(cBubble(m)); }); return out; };
  let inboxTimer = 0, convoStop = null;
  C.views.chat = id => {
    clearInterval(inboxTimer); if (convoStop) { convoStop(); convoStop = null; }
    if (id) return convo(+id);
    Q.mount(root, C.shell('chat', h`${C.head('CHAT', '相談', 'クライアントごとの会話です。未読が上に並びます。新しいメッセージは自動で届きます。')}${Q.demo && Q.demo.on ? '' : h`<a class="btn sm" href="/talk" style="margin-bottom:12px">みんな・具体化AI</a>`}<div id="ib-box">${C.skel('ib-sk')}</div>`));
    let sig = '';
    const load = () => Q.get('/k/inbox').then(j => {
      const box = $('#ib-box'); if (!box) return clearInterval(inboxTimer);
      if (!j.ok) return Q.mount(box, C.empty('lock', '読み込めませんでした。'));
      const s = JSON.stringify(j.items.map(c => [c.id, c.last_at, c.unread])); if (s === sig) return; sig = s;
      Q.mount(box, j.items.length ? j.items.map(c => h`<a class="cl-row${c.unread ? ' unr' : ''}" href="#/chat/${c.id}"><span class="av">${c.name.slice(0, 1)}</span>
        <span style="min-width:0"><b>${c.name}</b> <span class="tag">${PL[c.plan]}</span>${c.unread ? h` <span class="badge">${c.unread}</span>` : ''}<br><span class="mute ell">${c.last_body ? (c.last_role === 'coach' ? 'あなた：' : '') + c.last_body : 'まだ会話はありません。声をかけてみましょう'}</span></span>
        <span class="cl-meta">${c.last_at ? Q.rel(utcS(c.last_at)) : ''}</span></a>`) : C.empty('chat', 'クライアントがいません。'));
    });
    load(); inboxTimer = setInterval(() => { if (!document.hidden) load(); }, 8000);
  };
  const convo = id => {
    Q.mount(root, C.shell('chat', h`<a class="link-btn" href="#/chat">${raw(Q.ic.back)} 相談一覧</a><div style="margin-top:14px">${C.skel('cv-sk')}</div>`));
    let msgs = [], sig = '', seen = 0, fails = 0, busy = false, timer = 0, ta = null, fit = () => {};
    const num = arr => arr.reduce((a, m) => (typeof m.id === 'number' ? Math.max(a, m.id) : a), 0);
    const near = () => innerHeight + scrollY > document.body.scrollHeight - 160;
    const paint = force => {
      const list = $('#cv-list'); if (!list) return;
      const s = msgs.map(m => m.id + ':' + (m.is_read ? 1 : 0) + (m.pending ? 'p' : '') + (m.failed ? 'f' : '')).join(','); if (!force && s === sig) return; sig = s; const stick = force || near();
      Q.mount(list, msgs.length ? cBubbles(msgs) : h`<p class="mute chat-none">まだ会話はありません。最初の声かけを送ってみましょう。</p>`);
      if (stick) scrollTo(0, document.body.scrollHeight);
    };
    const unsettled = () => msgs.filter(m => m.pending || m.failed), settled = () => msgs.filter(m => !m.pending && !m.failed);
    const setAll = arr => { msgs = arr.concat(unsettled().filter(u => !arr.some(m => m.cid && m.cid === u.cid))); seen = Math.max(seen, num(arr)); };
    const merge = arr => {
      const base = settled();
      arr.forEach(m => { const t = unsettled().find(x => m.cid && x.cid === m.cid); if (t) msgs = msgs.filter(x => x !== t); const i = base.findIndex(x => x.id === m.id); if (i >= 0) Object.assign(base[i], m); else base.push(m); seen = Math.max(seen, m.id); });
      base.sort((a, b) => a.id - b.id); msgs = base.concat(unsettled());
    };
    const newCid = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    const sendOne = tmp => {
      tmp.pending = true; tmp.failed = false; paint(true);
      return Q.post('/k/clients/' + id + '/chat', { body: tmp.body, cid: tmp.cid }).then(r => {
        if (r.ok) { tmp.pending = false; tmp.id = r.id; tmp.is_read = 0; paint(true); return; }
        if (r.error === 'network' || !r.status || r.status >= 500) { tmp.pending = false; tmp.failed = true; paint(true); return; }
        msgs = msgs.filter(x => x !== tmp); paint(true); if (ta && !ta.value) { ta.value = tmp.body; fit(); } $('#cc-err').textContent = Q.errMsg(r);
      });
    };
    const net = ok => { const n = $('#cv-net'); if (n) n.hidden = ok; };
    const build = j => {
      const box = $('#cv-sk'); if (!box) return;
      if (!j.ok) return Q.mount(box, C.empty('lock', '見つかりません。'));
      Q.mount(box, h`<div class="ph" style="margin-top:0"><div><p class="eyebrow">${PL[j.plan]}</p><h1 class="h1">${j.name}</h1></div><a class="btn sm" href="#/client/${id}">カルテ</a></div>
        <section class="card"><div class="chat" id="cv-list" aria-live="polite"></div></section>
        ${j.nudge ? h`<div class="ai-box" style="margin:12px 0"><b>声かけ案：</b>${j.nudge} <button class="btn sm ghost" data-do="useNudge" data-t="${j.nudge}">入力欄に入れる</button></div>` : ''}
        <form class="composer" id="cc-f"><textarea name="b" rows="2" maxlength="800" placeholder="返信を書く（Ctrl＋Enterで送信）" aria-label="返信"></textarea><button class="btn pri sm" type="submit">送る</button></form><p class="err" id="cc-err" role="alert"></p><p class="mute net" id="cv-net" role="status" hidden>つながっていません。つながると、自動で続けます。</p>`);
      const f = $('#cc-f'); ta = f.elements.b; fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; };
      ta.addEventListener('input', fit);
      ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); f.requestSubmit(); } });
      f.addEventListener('submit', e => {
        e.preventDefault(); const v = ta.value.trim(); if (!v) return; $('#cc-err').textContent = '';
        const tmp = { id: 'tmp' + Date.now() + Math.random().toString(36).slice(2, 5), cid: newCid(), sender_role: 'coach', body: v, created_at: new Date().toISOString(), is_read: 0, pending: true };
        msgs = msgs.concat(tmp); ta.value = ''; fit(); sendOne(tmp);
      });
      $('#cv-list').addEventListener('click', e => { const b = e.target.closest('[data-retry]'); if (!b) return; const t = msgs.find(x => x.cid === b.dataset.retry && x.failed); if (t) sendOne(t); });
    };
    const first = () => Q.get('/k/clients/' + id + '/messages').then(j => {
      build(j); if (!j.ok || !$('#cv-list')) return; setAll(j.messages); paint(true); C.load().then(() => C.badgeSync && C.badgeSync());
      timer = setTimeout(loop, 3000);
    });
    /* 新着だけを軽く取る。見えている間は3秒ごと。つながらないときは間隔を延ばし、つながったら自動で戻る */
    const poll = () => {
      if (busy || document.hidden || !$('#cv-list')) return Promise.resolve();
      busy = true;
      return Q.get('/k/clients/' + id + '/poll?after=' + seen).then(k => {
        busy = false; if (!$('#cv-list')) return;
        if (!k.ok) { if (k.status === 401) return; if (++fails >= 2) net(false); return; }
        fails = 0; net(true); merge(k.messages);
        msgs.forEach(m => { if (m.sender_role === 'coach' && typeof m.id === 'number' && m.id <= (k.readUpTo || 0)) m.is_read = 1; });
        paint(false); msgs.filter(m => m.failed).forEach(sendOne);
        if (k.messages.some(m => m.sender_role === 'client')) C.load().then(() => C.badgeSync && C.badgeSync());
      }).catch(() => { busy = false; });
    };
    const loop = () => { clearTimeout(timer); if (!$('#cv-list')) return stop(); poll().then(() => { timer = setTimeout(loop, Math.min(20000, 3000 * (1 + fails))); }); };
    const wake = () => { if (!$('#cv-list')) return stop(); if (!document.hidden) { clearTimeout(timer); loop(); } };
    function stop() { clearTimeout(timer); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); }
    convoStop = stop; document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
    first();
  };
  C.acts.useNudge = el => { const t = $('#cc-f textarea'); if (t) { t.value = el.dataset.t; t.focus(); } };

  /* ===== クライアント一覧 ===== */
  C.views.clients = () => {
    const L = C.D.clients;
    Q.mount(root, C.shell('clients', h`${C.head('CLIENTS', 'クライアント', '', h`<span class="tag">${L.length}名</span>`)}
      ${L.length ? L.map(c => h`<a class="cl-row" href="#/client/${c.id}"><span class="av">${c.name.slice(0, 1)}</span>
        <span><b>${c.name}</b> <span class="tag">${PL[c.plan]}</span>${c.onboarded ? '' : h` <span class="tag coral">初期設定前</span>`}${c.waiting ? h` <span class="badge" title="承認待ち">${c.waiting}</span>` : ''}${c.unread ? h` <span class="tag sea">相談${c.unread}</span>` : ''}<br><span class="mute">${c.goal || '目標は未設定'}</span></span>
        <span class="cl-meta">今週 <b>${c.week_done}</b> / ${c.week_total}<br>累計 ${c.stars}件${c.last_seen_at ? h`<br>最終 ${Q.rel(c.last_seen_at)}` : ''}</span></a>`) : C.empty('people', 'まだクライアントはいません。招待コードを発行してください。')}`));
  };

  /* ===== その他 ===== */
  C.views.more = () => {
    Q.mount(root, C.shell('more', h`${C.head('MENU', 'その他')}<div class="more-list">${SUB.map(n => h`<a class="card lrow" href="#/${n[0]}"><span class="row" style="gap:14px">${raw(Q.ic[n[2]])}<b>${n[1]}</b></span>${badge(n[0]) ? h`<span class="badge">${badge(n[0])}</span>` : raw(Q.ic.arrow)}</a>`)}</div>
      <section class="card set" style="margin-top:16px"><div class="set-r" id="push-row"></div></section>
      <p class="mute" style="margin-top:22px">${C.D.me.name} コーチ　<button class="link" data-do="logout">ログアウト</button></p>`));
    Q.push.draw('coach', $('#push-row'));
  };

  /* ===== 日程 ===== */
  const TIMES = ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00', '19:00', '20:00'];
  C.views.schedule = () => {
    const today = C.nowLocal().slice(0, 10);
    Q.mount(root, C.shell('schedule', h`${C.head('SCHEDULE', '日程', '空き枠を出したら、クライアントが自分で予約します。前日までに自動でリマインドが届きます。')}
      <form class="card stack" id="sl-f" novalidate><p class="eyebrow">空き枠を追加</p>
        <div class="grid2"><label class="f"><span>日付</span><input class="in" type="date" name="d" min="${today}" value="${Q.addDays(today, 1)}"></label>
        <label class="f"><span>1枠の長さ</span><select class="in" name="m"><option value="30">30分</option><option value="45">45分</option><option value="60" selected>60分</option><option value="90">90分</option></select></label></div>
        <div><p class="f-label">開始時刻（複数選べます）</p><div class="chips" id="sl-t">${TIMES.map(t => h`<button type="button" class="chip" data-t="${t}">${t}</button>`)}</div></div>
        <p class="err" id="sl-err"></p><button class="btn pri sm" type="submit">追加する</button></form>
      <div id="sc-box" style="margin-top:20px">${C.skel('sc-sk')}</div>`));
    $('#sl-t').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) b.classList.toggle('on'); });
    $('#sl-f').addEventListener('submit', e => {
      e.preventDefault(); const f = e.currentTarget, ts = $$('#sl-t .on').map(b => b.dataset.t), err = $('#sl-err'); err.textContent = '';
      if (!f.elements.d.value || !ts.length) { err.textContent = '日付と時刻を選んでください'; return; }
      Q.post('/k/slots', { starts: ts.map(t => f.elements.d.value + 'T' + t), minutes: +f.elements.m.value }).then(j => {
        if (!j.ok) { err.textContent = '追加できませんでした（過去の時刻は入れられません）'; return; }
        Q.toast(j.added ? `${j.added}枠を追加しました` : 'すでにある枠でした'); $$('#sl-t .on').forEach(b => b.classList.remove('on')); load();
      });
    });
    const load = () => Q.get('/k/schedule').then(j => {
      const box = $('#sc-box'); if (!box) return;
      if (!j.ok) return Q.mount(box, C.empty('lock', '読み込めませんでした。'));
      const byDay = {}; j.slots.forEach(s => { (byDay[s.start_at.slice(0, 10)] = byDay[s.start_at.slice(0, 10)] || []).push(s); });
      Q.mount(box, h`<div class="cols2"><section><div class="sec" style="margin-top:0"><h2 class="h2">決まっているセッション</h2></div>
        ${j.sessions.length ? j.sessions.map(s => h`<a class="card lrow" href="#/client/${s.id}"><span><b>${s.name}</b><br><span class="mute">${Q.at(s.next_session_at)}${s.meet_url ? '・URLあり' : '・URL未設定'}</span></span>${raw(Q.ic.arrow)}</a>`) : h`<p class="mute">予定はありません。</p>`}
        ${j.nobooking.length ? h`<div class="sec"><h2 class="h2">次回が未定の人</h2></div><div class="card">${j.nobooking.map(n => h`<a class="lrow" href="#/client/${n.id}" style="padding:7px 0"><span>${n.name} <span class="tag">${PL[n.plan]}</span></span><span class="link">日程を決める</span></a>`)}</div>` : ''}
        ${j.reminders.length ? h`<div class="sec"><h2 class="h2">送ったリマインド</h2></div><div class="card">${j.reminders.map(r => h`<p class="mute" style="padding:3px 0">${r.name}さん（${Q.at(r.at)} 分）・${Q.rel(r.sent_at)}</p>`)}</div>` : ''}</section>
        <section><div class="sec" style="margin-top:0"><h2 class="h2">空き枠</h2></div>
        ${Object.keys(byDay).length ? Object.keys(byDay).map(d => h`<div class="card" style="margin-bottom:10px"><p class="eyebrow">${Q.md(d)}</p><div class="chips" style="margin-top:10px">${byDay[d].map(s => s.booked_by ? h`<span class="chip on" title="予約済み">${s.start_at.slice(11, 16)} ${s.name}</span>` : h`<span class="chip">${s.start_at.slice(11, 16)}<button class="slx" data-do="slDel" data-id="${s.id}" aria-label="この枠を削除">×</button></span>`)}</div></div>`) : h`<p class="mute">空き枠はありません。上のフォームから追加してください。</p>`}</section></div>`);
    });
    load();
  };
  C.acts.slDel = el => Q.del('/k/slots/' + el.dataset.id).then(j => { if (!j.ok) return Q.toast('予約済みのため削除できません', 'error'); C.views.schedule(); });

  /* ===== 集金 ===== */
  const ymAdd = (m, n) => { let y = +m.slice(0, 4), k = +m.slice(5) - 1 + n; y += Math.floor(k / 12); k = ((k % 12) + 12) % 12; return y + '-' + String(k + 1).padStart(2, '0'); };
  const yen = n => '¥' + Number(n).toLocaleString('ja-JP');
  C.views.pay = month => {
    month = /^\d{4}-\d{2}$/.test(month || '') ? month : '';
    Q.mount(root, C.shell('pay', h`${C.head('PAYMENTS', '集金', '月ごとの入金状況です。催促はワンタップでチャットに送れます。')}<div id="pay-box">${C.skel('pay-sk')}</div>`));
    Q.get('/k/payments' + (month ? '?month=' + month : '')).then(j => {
      const box = $('#pay-box'); if (!box) return;
      if (!j.ok) return Q.mount(box, C.empty('lock', '読み込めませんでした。'));
      const T = j.totals, ST = { paid: ['入金済み', 'sun'], unpaid: ['未入金', 'coral'], waived: ['免除', ''] };
      Q.mount(box, h`<div class="row sb" style="margin-bottom:14px"><a class="btn sm" href="#/pay/${ymAdd(j.month, -1)}">${raw(Q.ic.back)} 前月</a><b class="num" style="font-size:24px">${j.month.replace('-', '年')}月</b><a class="btn sm" href="#/pay/${ymAdd(j.month, 1)}">翌月 ${raw(Q.ic.arrow)}</a></div>
        <div class="grid2" style="grid-template-columns:repeat(2,1fr)"><div class="card sun"><p class="mute">入金済み</p><p class="num" style="font-size:30px">${yen(T.paid)}</p></div><div class="card"><p class="mute">未入金${T.overdue ? '（期限超過 ' + yen(T.overdue) + '）' : ''}</p><p class="num" style="font-size:30px;color:${T.unpaid ? 'var(--rose)' : 'var(--ink)'}">${yen(T.unpaid)}</p></div></div>
        <div style="margin-top:16px">${j.items.length ? j.items.map(p => { const s = ST[p.status]; return h`<article class="card" style="margin-bottom:10px"><div class="row sb" style="align-items:flex-start"><div><p><a class="link" href="#/client/${p.user_id}">${p.name}</a> <span class="tag">${PL[p.plan]}</span> <span class="tag ${s[1]}">${s[0]}</span>${p.overdue ? h` <span class="tag coral">期限超過</span>` : ''}</p>
          <p class="mute" style="margin-top:4px">期限 ${Q.md(p.due)}${p.paid_at ? '・入金 ' + Q.rel(p.paid_at) : ''}${p.method ? '・' + p.method : ''}${p.reminded_at ? '・催促済み' : ''}</p></div><b class="num" style="font-size:22px">${yen(p.amount)}</b></div>
          <div class="row wrap" style="gap:8px;margin-top:12px">${p.status === 'unpaid' ? h`<button class="btn pri sm" data-do="payOk" data-id="${p.id}">入金済みにする</button><button class="btn sm" data-do="payRemind" data-id="${p.id}">催促を送る</button><button class="btn sm ghost" data-do="payWaive" data-id="${p.id}">免除</button>` : h`<button class="btn sm ghost" data-do="payUndo" data-id="${p.id}">未入金に戻す</button>`}</div></article>`; }) : C.empty('note', 'この月の請求はありません。')}</div>
        <form class="card row wrap" id="pd-f" style="margin-top:18px;align-items:flex-end"><label class="f" style="flex:1;min-width:150px"><span>毎月の支払い期限（日）</span><input class="in" type="number" name="d" min="1" max="28" value="${j.payDay}"></label><button class="btn sm" type="submit">保存</button></form>`);
      $('#pd-f').addEventListener('submit', e => { e.preventDefault(); Q.put('/k/settings/pay-day', { day: +e.currentTarget.elements.d.value }).then(r => Q.toast(r.ok ? '保存しました' : '1〜28で入れてください', r.ok ? '' : 'error')); });
    });
  };
  const payPut = (el, status, msg) => Q.put('/k/payments/' + el.dataset.id, { status, method: status === 'paid' ? '銀行振込' : null }).then(j => { if (!j.ok) return Q.toast(Q.errMsg(j), 'error'); Q.toast(msg); C.load().then(() => C.render(true)); });
  C.acts.payOk = el => payPut(el, 'paid', '入金済みにしました');
  C.acts.payUndo = el => payPut(el, 'unpaid', '未入金に戻しました');
  C.acts.payWaive = el => { if (confirm('この月は請求しない扱いにしますか？')) payPut(el, 'waived', '免除にしました'); };
  C.acts.payRemind = el => { Q.busy(el, true); Q.post('/k/payments/' + el.dataset.id + '/remind', {}).then(j => { Q.busy(el, false); if (!j.ok) return Q.toast(Q.errMsg(j, { state: 'すでに入金済みです' }), 'error'); Q.toast('チャットに催促を送りました'); C.render(true); }); };

  /* ===== 振り返り（コーチ自身のKPT・品質） ===== */
  const radar = axes => {
    const cx = 130, cy = 120, R = 86, n = axes.length, pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * v / 5; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    const poly = key => axes.map((a, i) => (a[key] != null ? pt(i, a[key]) : pt(i, 0)).map(x => x.toFixed(1)).join(',')).join(' ');
    const grid = [1, 2, 3, 4, 5].map(v => `<polygon points="${axes.map((_, i) => pt(i, v).map(x => x.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="rgba(198,202,223,.2)"/>`).join('');
    const spokes = axes.map((a, i) => { const p = pt(i, 5.9); return `<line x1="${cx}" y1="${cy}" x2="${pt(i, 5)[0].toFixed(1)}" y2="${pt(i, 5)[1].toFixed(1)}" stroke="rgba(198,202,223,.2)"/><text x="${p[0].toFixed(1)}" y="${(p[1] + 4).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="#C6CADF">${Q.esc(a.label.length > 6 ? a.label.slice(0, 6) : a.label)}</text>`; }).join('');
    return raw(`<svg class="radar" viewBox="0 0 260 240" role="img" aria-label="自己評価のレーダーチャート">${grid}${spokes}<polygon points="${poly('prev')}" fill="rgba(198,202,223,.08)" stroke="#A6ABC6" stroke-dasharray="3 3"/><polygon points="${poly('cur')}" fill="rgba(255,111,163,.3)" stroke="#FF8DB7" stroke-width="1.6"/></svg>`);
  };
  C.views.review = () => {
    Q.mount(root, C.shell('review', h`${C.head('REVIEW', '振り返り', '自分のセッションをKPTで振り返り、質の変化を見ます。')}<div id="rv-box">${C.skel('rv-sk')}</div>`));
    Q.get('/k/quality').then(j => {
      const box = $('#rv-box'); if (!box) return;
      if (!j.ok) return Q.mount(box, C.empty('lock', '読み込めませんでした。'));
      const f = j.focus, num = v => (v == null ? '—' : v);
      Q.mount(box, h`<div class="grid2"><section class="card"><p class="eyebrow">自己評価（直近90日・${j.count}回）</p><div style="margin-top:8px">${radar(j.axes)}</div><p class="mute" style="text-align:center">実線＝いま／点線＝その前の90日</p></section>
        <section class="card stack"><p class="eyebrow">いまの数字</p>
          <div class="kv"><div><p class="mute">本人の満足度</p><p class="num">${num(j.client.rating)}<small>/5</small></p></div><div><p class="mute">自信度</p><p class="num">${num(j.client.confidence)}<small>/5</small></p></div></div>
          <div class="kv"><div><p class="mute">返信の中央値</p><p class="num">${num(j.reply.medianHours)}<small>時間</small></p></div><div><p class="mute">承認までの平均</p><p class="num">${num(j.review.avgHours)}<small>時間</small></p></div><div><p class="mute">直近30日の面談</p><p class="num">${j.sessions30}<small>回</small></p></div></div>
          ${f ? h`<div class="ai-box"><b>次に磨くところ：${f.label}</b>（平均${f.score}）<br>${f.hint}</div>` : h`<p class="mute">KPTを2回以上つけたら、磨くところが出ます。</p>`}
          ${j.words.length ? h`<p class="mute">振り返りに繰り返し出る言葉：${j.words.map(w => `「${w.w}」×${w.n}`).join('、')}</p>` : ''}</section></div>
        <form class="card stack" id="kp-f" style="margin-top:16px" novalidate><p class="eyebrow">今日のセッションを振り返る</p>
          <div class="grid2"><label class="f"><span>相手（任意）</span><select class="in" name="u"><option value="">指定しない</option>${C.D.clients.map(c => h`<option value="${c.id}">${c.name}</option>`)}</select></label>
          <label class="f"><span>日時</span><input class="in" type="datetime-local" name="at" value="${C.nowLocal()}"></label></div>
          <div>${j.axesDef.map(a => h`<label class="range"><span>${a.label}</span><input type="range" min="1" max="5" step="1" value="3" name="s_${a.key}" data-out><output>3</output></label>`)}</div>
          <label class="f"><span>Keep：うまくいったこと</span><textarea class="in" name="keep" rows="2" maxlength="800"></textarea></label>
          <label class="f"><span>Problem：うまくいかなかったこと</span><textarea class="in" name="problem" rows="2" maxlength="800"></textarea></label>
          <label class="f"><span>Try：次に試すこと</span><textarea class="in" name="try" rows="2" maxlength="800"></textarea></label>
          <p class="err" id="kp-err"></p><button class="btn pri sm" type="submit">記録する</button></form>
        ${j.items.length ? h`<div class="sec"><h2 class="h2">これまでの振り返り</h2></div>${j.items.map(k => h`<article class="card" style="margin-bottom:10px"><p class="lg-meta"><span>${Q.at(k.held_at)}</span>${k.name ? h`<span class="tag">${k.name}</span>` : ''}<button class="btn sm ghost" style="margin-left:auto" data-do="kpDel" data-id="${k.id}">削除</button></p>
          ${[['keep', 'Keep'], ['problem', 'Problem'], ['try', 'Try']].map(x => k[x[0]] ? h`<p class="nt-k">${x[1]}</p><p class="nt-v">${k[x[0]]}</p>` : '')}</article>`)}` : ''}`);
      const form = $('#kp-f');
      form.addEventListener('input', e => { if (e.target.matches('[data-out]')) e.target.nextElementSibling.textContent = e.target.value; });
      form.addEventListener('submit', e => {
        e.preventDefault(); const el = form.elements, scores = {}; j.axesDef.forEach(a => { scores[a.key] = +el['s_' + a.key].value; });
        Q.post('/k/kpt', { user_id: el.u.value ? +el.u.value : null, at: el.at.value, scores, keep: el.keep.value.trim(), problem: el.problem.value.trim(), try: el.try.value.trim() }).then(r => {
          if (!r.ok) { $('#kp-err').textContent = 'Keep・Problem・Tryのどれか1つは書いてください'; return; } Q.toast('記録しました'); C.views.review();
        });
      });
    });
  };
  C.acts.kpDel = el => { if (confirm('この振り返りを削除しますか？')) Q.del('/k/kpt/' + el.dataset.id).then(() => C.views.review()); };

  /* ===== 仲間ボード（匿名） ===== */
  /* ===== 機能の実装状況（コーチ向け11項目） ===== */
  const FEATS = [
    ['AIコメント案の作成（下書き）', '実装済み', 'Gemini構造化出力。キー未設定時は「下書き未作成」と表示'],
    ['コーチの確認・編集・ワンタップ承認', '実装済み', '承認待ち一覧から、編集して承認または差し戻し'],
    ['離脱リスクの判定（赤・黄・緑と理由）', '実装済み', '期限超過、連続の途切れ、日程変更2回以上、7日ログインなし'],
    ['クライアントのカルテ・目標の階層表示', '実装済み', '最終的な姿から今週の目標・行動まで'],
    ['セッション準備シート', '実装済み', '直近の行動・ノート・好みを集約'],
    ['日程・空き枠の管理', '実装済み', 'クライアントが空き枠から予約'],
    ['チャット・通知の自動投稿', '一部', 'アプリ内メッセージは実装済み。端末へのプッシュ配信は鍵の設定後に有効'],
    ['月次レポートへのコメント', '実装済み', 'データが少ない月は「参考値」と表示'],
    ['集金管理（未／済）', '一部', '管理のみ。オンライン決済は未実装（Stripe連携なし）'],
    ['仲間ボード（匿名・同意制）', '一部', '順位なし。5人未満は非表示。コーチ側は一覧のみ'],
    ['初回アンケートの反映項目の確認', '実装済み', 'カルテと面談準備に回答と反映内容を項目ごとに表示'],
  ];
  C.views.status = () => {
    const n = k => FEATS.filter(f => f[1] === k).length;
    Q.mount(root, C.shell('status', h`${C.head('', '機能の実装状況', '実装済み ' + n('実装済み') + '件、一部 ' + n('一部') + '件、未 ' + n('未') + '件')}
      <section class="card" id="sys-box" aria-live="polite"><p class="eyebrow">公開の設定</p><p class="mute">確認しています…</p></section>
      <div class="card" style="overflow-x:auto"><table class="tb st"><thead><tr><th>機能</th><th>状況</th><th>内容</th></tr></thead><tbody>${FEATS.map(f => h`<tr><td>${f[0]}</td><td><span class="tag ${f[1] === '実装済み' ? 'sun' : 'coral'}">${f[1]}</span></td><td>${f[2]}</td></tr>`)}</tbody></table></div>`));
    Q.get('/k/system').then(j => {
      const box = $('#sys-box'); if (!box) return; if (!j.ok) return Q.mount(box, h`<p class="eyebrow">公開の設定</p><p class="mute">確認できませんでした。</p>`);
      const row = (t, ok, okT, ngT, warn) => h`<li class="sys-r"><span class="tag ${ok ? 'sun' : warn ? '' : 'coral'}">${ok ? 'OK' : warn ? '任意' : '未設定'}</span><span><b>${t}</b><br><small class="mute">${ok ? okT : ngT}</small></span></li>`;
      Q.mount(box, h`<p class="eyebrow">公開の設定</p><h2 class="h2" style="margin:2px 0 8px">Googleログインと通知の状態</h2>
        <ul class="sys">${[
          row('Googleログイン', j.google, 'お客様のログイン画面に「Googleでログイン」が出ています。', 'FIREBASE_API_KEY / AUTH_DOMAIN / PROJECT_ID を入れて再デプロイしてください。'),
          row('コーチのGoogleメール', !!j.coachEmail && j.coachEmailMatch, j.coachEmail + ' で入っています。Googleに紐づいています。', j.coachEmail ? 'COACH_GOOGLE_EMAIL（' + j.coachEmail + '）と、いまのログインが一致していません。' : 'COACH_GOOGLE_EMAIL を入れると、コーチはそのGoogleアカウントだけになります。'),
          row('体験用アカウント', !j.demo, 'ログイン画面に出ていません（DEMO_MODE=0）。', 'ログイン画面に出ています。公開では DEMO_MODE=0 にします。'),
          row('公開URL（PUBLIC_URL）', j.publicUrl, '入っています。カレンダー購読などで使われます。', '入っていません。カレンダー購読のURLが正しくならない場合があります。', true),
          row('スマホ通知', j.push, '鍵が入っています。', 'VAPID の鍵を入れると有効になります（手順書 第2部）。', true),
          row('定期実行（CRON_SECRET）', j.cron, '入っています。', '入っていません。時間どおりの通知は、誰かがアプリを開いたときに作られます。', true),
          row('AIコメント案', j.ai, '使えます。', 'GEMINI_API_KEY が未設定です。', true),
        ]}</ul>`);
    });
  };

  C.views.league = () => {
    Q.mount(root, C.shell('league', h`${C.head('', '仲間の習慣', '参加者はニックネームだけで表示されます。順位は付けません。')}<div id="lg-box">${C.skel('lg-sk')}</div>`));
    Q.get('/k/league').then(j => {
      const box = $('#lg-box'); if (!box) return;
      if (!j.ok) return Q.mount(box, C.empty('lock', '読み込めませんでした。'));
      const S = j.stats;
      Q.mount(box, h`<div class="grid2" style="grid-template-columns:repeat(3,1fr)"><div class="card"><p class="mute">参加</p><p class="num" style="font-size:30px">${S.members}<small>人</small></p></div><div class="card"><p class="mute">今週実行</p><p class="num" style="font-size:30px">${S.active}<small>人</small></p></div><div class="card"><p class="mute">今週の合計</p><p class="num" style="font-size:30px">${S.total}<small>件</small></p></div></div>
        ${j.rows.length ? h`<div class="card" style="margin-top:14px;overflow-x:auto"><table class="tb"><thead><tr><th>ニックネーム</th><th>今週</th><th>連続</th><th>応援</th><th>直近8週</th></tr></thead><tbody>${j.rows.map(r => h`<tr><td>${r.handle}</td><td>${r.week}件</td><td>${r.streak}週</td><td>${r.cheers}</td><td><span class="trail">${r.trail.map(t => h`<i class="${t ? 'on' : ''}"></i>`)}</span></td></tr>`)}</tbody></table></div>` : C.empty('people', 'まだ参加者はいません。')}
        ${S.quiet ? h`<p class="mute" style="margin-top:12px">今週まだ動いていない人が${S.quiet}人います。離脱リスク画面もご確認ください。</p>` : ''}`);
    });
  };

  /* ===== 招待 ===== */
  C.views.invites = () => {
    Q.mount(root, C.shell('invites', h`${C.head('INVITE', '招待コード', '登録は招待制です。コードを発行して、本人に伝えてください。')}
      <section class="card"><form id="iv-f" class="row wrap" style="align-items:flex-end"><label class="f" style="flex:1;min-width:140px"><span>プラン</span><select class="in" name="plan">${Object.keys(PL).map(k => h`<option value="${k}"${k === 'standard' ? raw(' selected') : ''}>${PL[k]}</option>`)}</select></label>
        <label class="f" style="flex:2;min-width:180px"><span>メモ（宛名など・任意）</span><input class="in" name="note" maxlength="40"></label><button class="btn pri" type="submit">発行する</button></form><p id="iv-new" style="margin-top:14px"></p></section>
      <div style="margin-top:18px">${C.skel('iv-list')}</div>`));
    const f = $('#iv-f');
    f.addEventListener('submit', e => {
      e.preventDefault(); const b = $('button', f); Q.busy(b, true);
      Q.post('/k/invites', { plan: f.elements.plan.value, note: f.elements.note.value }).then(j => {
        Q.busy(b, false); if (!j.ok) return Q.toast(Q.errMsg(j), 'error');
        Q.mount($('#iv-new'), h`<span class="mute">発行しました：</span> <span class="code">${j.code}</span> <button class="btn sm" data-do="copy" data-t="${j.code}">コピー</button>`); f.elements.note.value = ''; list();
      });
    });
    const list = () => Q.get('/k/invites').then(j => {
      const box = $('#iv-list'); if (!box || !j.ok) return;
      Q.mount(box, j.invites.length ? h`<div class="card" style="overflow-x:auto"><table class="tb"><thead><tr><th>コード</th><th>プラン</th><th>メモ</th><th>状態</th><th></th></tr></thead><tbody>${j.invites.map(i => h`<tr><td class="code">${i.code}</td><td>${PL[i.plan]}</td><td>${i.note || ''}</td>
        <td>${i.used_at ? h`<span class="tag mint">使用済 ${i.used_name || ''}</span>` : h`<span class="tag sun">未使用</span>`}</td>
        <td style="white-space:nowrap">${i.used_at ? '' : h`<button class="btn sm ghost" data-do="copy" data-t="${i.code}">コピー</button><button class="btn sm ghost" data-do="delInvite" data-code="${i.code}" aria-label="削除">${raw(Q.ic.x)}</button>`}</td></tr>`)}</tbody></table></div>` : C.empty('ticket', 'まだ発行したコードはありません。'));
    });
    list();
  };
  C.acts.delInvite = el => { if (!confirm('このコードを無効にしますか？')) return; Q.del('/k/invites/' + el.dataset.code).then(() => C.views.invites()); };

  /* ===== 体験申込 ===== */
  const AS = { new: '新規', contacted: '連絡済み', invited: '招待済み', closed: '完了' };
  C.views.apps = () => {
    Q.mount(root, C.shell('apps', h`${C.head('APPLICATIONS', '体験申込', 'アプリの申込フォームから届いた内容です。')}${C.skel('ap-box')}`));
    Q.get('/k/applications').then(j => {
      const box = $('#ap-box'); if (!box || !j.ok) return;
      Q.mount(box, j.applications.length ? j.applications.map(a => h`<article class="card row" style="margin-bottom:10px;align-items:flex-start"><div style="flex:1;min-width:0"><p><b>${a.name}</b> <span class="tag">${PL[a.plan] || '未定'}</span></p><p class="mute">${a.email}・${Q.rel(a.created_at)}</p>${a.memo ? h`<p class="mute" style="margin-top:6px;white-space:pre-wrap">${a.memo}</p>` : ''}</div>
        <select class="in" data-do="appStatus" data-id="${a.id}" aria-label="状態" style="width:130px;flex:none">${Object.keys(AS).map(k => h`<option value="${k}"${a.status === k ? raw(' selected') : ''}>${AS[k]}</option>`)}</select></article>`) : C.empty('note', 'まだ申込はありません。'));
    });
  };
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-do=appStatus]'); if (!el) return;
    Q.put('/k/applications/' + el.dataset.id, { status: el.value }).then(j => { if (!j.ok) Q.toast(Q.errMsg(j), 'error'); else { Q.toast('更新しました'); C.load(); } });
  });

  /* 起動 */
  Q.get('/me').then(m => {
    if (!m.ok || m.user.role !== 'coach') { location.href = '/'; return; }
    C.load().then(j => { if (!j.ok) { Q.mount(root, h`<div class="page">${C.empty('lock', '読み込めませんでした。')}</div>`); return; } C.render(); if (Q.push) Q.push.sync('coach'); });
  });
})();
