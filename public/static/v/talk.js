/* ProtaNyx: メンバー同士のチャットと、タスク具体化AI */
(() => {
  const { h, raw } = Q, root = document.getElementById('root'), $ = s => root.querySelector(s);
  const AI = 'ai', AINOTE = '短い文は、抽象的なタスクかどうかをAI（Google Gemini）で判定します。';
  let ME = null, timer = 0, gen = 0, aiLog = [];
  const cidNew = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const time = s => new Date(s).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const errText = r => Q.errMsg(r, { too_many: '送りすぎです。少し待ってからお試しください', week_full: 'その週の行動は7件までです', not_found: 'この相手とは話せません', vague: 'もう少し具体的にしてください' });
  const needLogin = () => Q.mount(root, h`<main class="full chat-full"><h1 class="h1">ログインが必要です</h1><p class="lead">ログインしてから、もう一度開いてください。</p><a class="btn pri block" href="/">ログイン画面へ</a></main>`);
  const homeHref = () => (ME.me.role === 'coach' ? '/coach' : '/');

  const list = async () => {
    const my = ++gen; clearTimeout(timer);
    const j = await Q.get('/dm/people'); if (my !== gen) return;
    if (j.status === 401) return needLogin();
    if (!j.ok) { Q.mount(root, h`<main class="full chat-full"><p class="err">${errText(j)}</p></main>`); timer = setTimeout(list, 8000); return; }
    ME = j;
    Q.mount(root, h`<main class="talk"><a class="link-btn" href="${homeHref()}">← アプリへ戻る</a><h1 class="h1">みんなのチャット</h1><p class="mute">${ME.me.name}さんとしてログイン中</p><div class="set-r card" id="tk-push"></div>
      <a class="tk-row ai" href="#ai"><span class="av">AI</span><span class="tk-t"><b>タスク具体化AI</b><small>ぼんやりした予定を、今日できる行動にします</small></span></a>
      ${j.people.map(p => h`<a class="tk-row" href="#${p.id}"><span class="av">${p.name.slice(0, 1)}</span><span class="tk-t"><b>${p.name}${p.coach ? '（コーチ）' : ''}</b><small>${p.last || 'まだ会話はありません'}</small></span>${p.unread ? h`<span class="badge">${p.unread}</span>` : ''}</a>`)}
      ${j.people.length ? '' : h`<p class="mute chat-none">${j.member ? '話せる相手がまだいません。相手が一度Googleでログインすると、ここに出ます。' : 'このアカウントは、メンバー同士のチャットの対象外です。'}</p>`}</main>`);
    Q.push.draw(ME.me.role === 'coach' ? 'coach' : 'client', $('#tk-push'));
    // 一覧は8秒ごとに更新する。通知の欄を作り直さないよう、変化があったときだけ描き直す
    const sig = x => JSON.stringify(x.people), now = sig(j);
    const watch = async () => { if (my !== gen || location.hash) return; const n = await Q.get('/dm/people'); if (my !== gen || location.hash) return; if (n.ok && sig(n) !== now) return list(); timer = setTimeout(watch, 8000); };
    timer = setTimeout(watch, 8000);
  };

  /* はじいたとき・案を出すときのカード。mode: 'send'（そのまま送れる） / 'ai'（予定に入れられる） */
  const card = (r, mode, i) => h`<div class="msg them bounce" data-i="${i}">
    <b>${r.kind === 'vague' ? (mode === 'send' ? '送れませんでした：まだ抽象的です' : 'まだ抽象的です') : 'このままで具体的です'}</b>
    ${r.kind === 'vague' && mode === 'send' ? h`<p class="mute">「${r.text}」</p>` : ''}<p>${r.reason}</p>
    ${(r.suggestions || []).map((s, k) => h`<div class="sg"><span>${s.title}<small>　約${s.minutes}分</small></span>
      ${mode === 'send' ? h`<button type="button" class="btn pri sm" data-send="${k}">これを送る</button>`
        : h`<div class="sg-b">${ME.whens.map(w => h`<button type="button" class="btn sm" data-plan="${k}" data-w="${w.k}">${w.label}に予定</button>`)}<button type="button" class="btn sm ghost" data-copy="${k}">コピー</button></div>`}</div>`)}
    ${r.kind === 'vague' && !(r.suggestions || []).length ? h`<p class="mute">「何を・どれだけ・どうする」の形で書き直してください。</p>` : ''}
    ${r.by === 'rule' ? h`<small>AIが使えないため、簡易判定です</small>` : ''}</div>`;

  const room = async id => {
    const my = ++gen; clearTimeout(timer);
    if (!ME) { const j = await Q.get('/dm/people'); if (my !== gen) return; if (j.status === 401) return needLogin(); if (!j.ok) return list(); ME = j; }
    const ai = id === AI; let msgs = [], name = 'タスク具体化AI', seen = 0, readUpTo = 0, bounce = null;
    if (!ai) {
      const j = await Q.get('/dm/with/' + id); if (my !== gen) return;
      if (!j.ok) { Q.toast(errText(j), 'error'); location.hash = ''; return; }
      msgs = j.messages; name = j.name; readUpTo = j.readUpTo; seen = msgs.length ? msgs[msgs.length - 1].id : 0;
    }
    Q.mount(root, h`<main class="talk"><a class="link-btn" href="#">← 一覧へ</a><h1 class="h1">${name}</h1>
      <p class="mute">${ai ? 'ここに書いた内容は、だれにも送られません。AI（Google Gemini）で判定します。' : '抽象的なタスクは送れません。' + AINOTE}</p>
      <div class="chat" id="tk-list" aria-live="polite"></div>
      <form class="composer" id="tk-f"><textarea rows="1" maxlength="${ai ? 200 : 800}" placeholder="${ai ? '例）勉強を頑張る' : 'メッセージ'}" aria-label="メッセージ"></textarea><button class="btn pri sm" type="submit">送る</button></form><p class="err" id="tk-err" role="alert"></p></main>`);
    const box = $('#tk-list'), f = $('#tk-f'), ta = f.querySelector('textarea'), err = $('#tk-err'), btn = f.querySelector('button');
    const bottom = () => scrollTo(0, document.body.scrollHeight);
    const draw = () => {
      if (ai) Q.mount(box, aiLog.length ? aiLog.map((x, i) => h`<div class="msg me">${x.text}</div>${x.r ? card(x.r, 'ai', i) : h`<div class="msg them">考えています…</div>`}`) : h`<p class="mute chat-none">やりたいことを、ひとことで書いてください。</p>`);
      else Q.mount(box, h`${msgs.length || bounce ? '' : h`<p class="mute chat-none">まだメッセージはありません。</p>`}${msgs.map(m => h`<div class="msg ${m.from_id === ME.me.id ? 'me' : 'them'}">${m.body}<small>${time(m.created_at)}${m.from_id === ME.me.id && m.id <= readUpTo ? '・既読' : ''}</small></div>`)}${bounce ? card(bounce, 'send', 0) : ''}`);
    };
    const poll = async () => {
      if (my !== gen) return;
      if (!document.hidden) {
        const j = await Q.get(`/dm/with/${id}?after=${seen}`); if (my !== gen) return;
        if (j.ok) {
          const fresh = j.messages.filter(m => !msgs.some(x => x.id === m.id));
          if (fresh.length || j.readUpTo !== readUpTo) { msgs = msgs.concat(fresh).sort((a, b) => a.id - b.id); readUpTo = j.readUpTo; if (fresh.length) seen = msgs[msgs.length - 1].id; draw(); if (fresh.length) bottom(); }
        }
      }
      timer = setTimeout(poll, 3000);
    };
    /* 同じ文の再送は同じ送信IDを使う（通信が切れても二重にならない） */
    let last = { text: '', cid: '' }, busy = false;
    const send = async (text, pass) => {
      if (busy) return; busy = true; err.textContent = ''; Q.busy(btn, true);
      if (last.text !== text) last = { text, cid: cidNew() };
      const r = await Q.post('/dm/with/' + id, { body: text, cid: last.cid, pass });
      busy = false; if (my !== gen) return; Q.busy(btn, false);
      if (r.ok) { bounce = null; last = { text: '', cid: '' }; ta.value = ''; clearTimeout(timer); await poll(); bottom(); return; }
      if (r.error === 'vague') { bounce = { kind: 'vague', text, reason: r.reason, suggestions: r.suggestions, by: r.by }; draw(); bottom(); return; }
      err.textContent = errText(r);
    };
    const ask = async text => {
      const x = { text, r: null }; aiLog.push(x); ta.value = ''; draw(); bottom();
      const r = await Q.post('/dm/ai', { text });
      if (r.ok) x.r = r; else { aiLog.splice(aiLog.indexOf(x), 1); if (my === gen) { err.textContent = errText(r); ta.value = text; } }
      if (my === gen) { draw(); bottom(); }
    };
    f.addEventListener('submit', e => { e.preventDefault(); const t = ta.value.trim(); if (!t) return; err.textContent = ''; ai ? ask(t) : send(t); });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); f.requestSubmit(); } });
    box.addEventListener('click', async e => {
      const s = e.target.closest('[data-send]'); if (s) { const g = bounce.suggestions[+s.dataset.send]; return send(g.title, g.pass); }
      const el = e.target.closest('[data-plan],[data-copy]'); if (!el) return;
      const r = aiLog[+el.closest('[data-i]').dataset.i].r;
      if (el.dataset.copy !== undefined) { try { await navigator.clipboard.writeText(r.suggestions[+el.dataset.copy].title); Q.toast('コピーしました'); } catch { Q.toast('コピーできませんでした', 'error'); } return; }
      const g = r.suggestions[+el.dataset.plan]; Q.busy(el, true);
      const res = await Q.post('/dm/ai/plan', { title: g.title, minutes: g.minutes, when: el.dataset.w });
      if (!res.ok) { Q.busy(el, false); return Q.toast(errText(res), 'error'); }
      el.parentNode.textContent = '予定に入れました';
    });
    draw(); bottom(); if (!ai) timer = setTimeout(poll, 3000);
  };

  const route = () => { const k = location.hash.slice(1); k === AI || /^\d+$/.test(k) ? room(k) : list(); };
  addEventListener('hashchange', route); route();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
