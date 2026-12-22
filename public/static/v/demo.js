/* ProtaNyx 体験モード: サーバーや本物のデータを使わず、ブラウザの中だけで動く。
   ・client = 初期状態のユーザー画面（行動の登録→提出→承認まで）
   ・coach  = コーチ画面（サンプルの提出・クライアント）
   端末の sessionStorage にだけ記録し、タブを閉じると消える。 */
(function () {
  'use strict';
  const D = (Q.demo = { on: false, kind: '' });
  const SS = window.sessionStorage;
  const kindNow = () => { try { return SS.getItem('qdemo') || ''; } catch (e) { return ''; } };
  D.kind = kindNow(); D.on = !!D.kind;

  const p2 = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const today = () => ymd(new Date());
  const nowS = () => { const d = new Date(); return ymd(d) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const addD = (s, n) => { const d = new Date(s.slice(0, 10) + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const wstart = s => { const d = new Date(s.slice(0, 10) + 'T00:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
  const clone = o => JSON.parse(JSON.stringify(o));
  const ok = (o) => Object.assign({ ok: true, status: 200 }, o || {});
  const ng = (e, o) => Object.assign({ ok: false, error: e, status: 200 }, o || {});

  /* ---------- 表示（バー） ---------- */
  D.bar = () => {
    if (!D.on || document.querySelector('.demo-bar')) return;
    const b = document.createElement('div'); b.className = 'demo-bar'; b.setAttribute('role', 'status');
    b.innerHTML = '<span class="dm-t">体験中</span><span class="dm-s">体験版です。操作は保存されません。</span><button type="button" class="dm-x">体験を終える</button>';
    b.querySelector('.dm-x').addEventListener('click', () => D.exit());
    document.body.insertBefore(b, document.body.firstChild); document.body.classList.add('is-demo'); document.body.style.setProperty('--bar', b.offsetHeight + 'px');
  };
  D.start = kind => {
    try { SS.setItem('qdemo', kind); SS.removeItem('qdst'); } catch (e) {}
    D.kind = kind; D.on = true;
    if (kind === 'coach') { location.href = '/coach'; return; }
    D.bar(); App.start();
  };
  D.exit = () => {
    try { SS.removeItem('qdemo'); SS.removeItem('qdst'); } catch (e) {}
    D.on = false; D.kind = '';
    if (location.pathname === '/') { location.hash = ''; location.reload(); } else location.href = '/';
  };

  /* ---------- 体験ユーザー（初期状態） ---------- */
  const LEVELS = [{ key: 'vision', label: '最終的な姿', hint: '最終的に目指す姿とその期限', max: 60, period: 'all' }, { key: 'mid', label: '中長期の姿', hint: '最終的な姿の手前で通過する姿', max: 80, period: 'all' }, { key: 'year', label: '今年の姿', hint: '今年の終わりの姿', max: 80, period: '' }, { key: 'month', label: '今月の姿', hint: '今月の終わりの姿', max: 80, period: '' }, { key: 'week', label: '今週の目標', hint: '今週進めること', max: 80, period: '' }];
  const HINTS = [['英単語を20個、声に出して覚える', '英語のニュースを3分、聞く', '覚えた単語で1文を書く'], ['英語で自己紹介を声に出して読む', '覚えた表現を友だちに1つ使う', '今日の出来事を英語で3行書く'], ['毎日の学習時間をカレンダーに入れる', '単語帳をカバンに入れる', 'スマホの待ち受けを英単語にする']];
  const fresh = () => {
    const t = today();
    return {
      acts: [], notes: {}, msgs: [{ id: 1, sender_role: 'coach', body: 'ようこそ。体験版では、行動を決めて提出するところから承認までを試せます。', created_at: new Date().toISOString() }], used: 0, nid: 100, session: null,
      goal: '1年後に英語で海外の友だちと話せるようになる', due: addD(t, 365),
      nodes: [{ id: 1, kind: 'goal', title: '', hint: null, pos: 0 }, { id: 2, kind: 'branch', title: 'インプット', hint: '読む・聞く・覚える', pos: 0 }, { id: 3, kind: 'branch', title: 'アウトプット', hint: '話す・書く・解く', pos: 1 }, { id: 4, kind: 'branch', title: '続ける仕組み', hint: '時間と場所を決める', pos: 2 }],
      items: [{ id: 1001, level: 'mid', title: '半年後に英語で5分間の自己紹介と会話ができる', due: addD(t, 180), parent_id: null }, { id: 1002, level: 'year', title: '今年は英語の勉強を週3回続ける', due: t.slice(0, 4) + '-12-31', parent_id: 1001 }, { id: 1003, level: 'month', title: '今月は英単語を200個覚える', due: null, parent_id: 1002 }, { id: 1004, level: 'week', title: '今週は毎日10分 英語に触れる', due: null, parent_id: 1003 }]
    };
  };
  let st = null;
  const load = () => { if (st) return st; try { const j = SS.getItem('qdst'); st = j ? JSON.parse(j) : fresh(); } catch (e) { st = fresh(); } return st; };
  const save = () => { try { SS.setItem('qdst', JSON.stringify(st)); } catch (e) {} };
  const settle = () => { /* 提出から数秒たったものを自動で承認 */
    const s = load(), now = Date.now();
    s.acts.forEach(a => { if (a.status === 'submitted' && now - (a.subAt || 0) > 5000) { a.status = 'approved'; a.review_decision = 'approved'; a.done_at = new Date().toISOString(); a.review_comment = '提出を確認しました。内容が具体的で実行できたことが分かります。次は相手の反応を一言メモしてみてください。（体験用の自動コメント）'; } });
  };
  const nodeTitle = id => { const n = load().nodes.find(x => x.id === id); return n ? n.title : null; };
  const view = a => ({ id: a.id, node_id: a.node_id, week_start: wstart(a.scheduled_at), title: a.title, minutes: a.minutes, place: a.place, scheduled_at: a.scheduled_at, status: a.status, resched: a.resched || 0, done_at: a.done_at || null, goal_id: a.goal_id || null, node_title: nodeTitle(a.node_id), review_comment: a.review_comment || null, review_decision: a.review_decision || null, sub_text: a.sub_text || null, sub_url: a.sub_url || null, sub_img: null });
  const prog = id => { const l = load().acts.filter(a => a.goal_id === id); return { t: l.length, o: l.filter(a => a.status === 'approved').length }; };
  const judge = t => {
    t = (t || '').trim();
    if (t.length < 4) return { level: 'vague', reason: '短すぎて、何をするか分かりません。', suggestion: null };
    const m = t.match(/(頑張る|がんばる|意識する|考える|気をつける)$/);
    if (m) return { level: 'vague', reason: '「' + m[1] + '」は実行したか確認できません。「〜を送る」「〜を書く」のように動詞で終えてください。', suggestion: null };
    if (!/[るうくすつぬぶむぐ]$|した$/.test(t)) return { level: 'check', reason: '動作が見つかりません。「〜を送る」「〜を書く」のように動詞で終えてください。', suggestion: null };
    return { level: 'good', reason: '実行したかどうか確認できる書き方です。', suggestion: null };
  };

  const home = () => {
    const s = load(); settle(); save();
    const t = today(), ws = wstart(t), we = addD(ws, 6), acts = s.acts.map(view), wk = acts.filter(a => a.week_start === ws), appr = acts.filter(a => a.status === 'approved');
    const nodes = s.nodes.map(n => n.kind === 'goal' ? Object.assign({}, n, { title: s.goal, stars: appr.length }) : Object.assign({}, n, { stars: appr.filter(a => a.node_id === n.id).length }));
    const strip = []; for (let i = 7; i >= 0; i--) strip.push({ w: addD(ws, -7 * i), lit: i === 0 && appr.some(a => wstart(a.done_at.slice(0, 10)) === ws), cur: i === 0 });
    const mo = t.slice(0, 7);
    return ok({
      user: { id: 1, role: 'client', name: '体験ユーザー', email: '', plan: 'standard', planLabel: window.QPLANS.standard.label, handle: 'ゲスト', onboarded: true },
      plan: Object.assign({ key: 'standard' }, window.QPLANS.standard),
      goal: s.goal, nodes, today: t, now: nowS(), dow: (new Date().getDay() + 6) % 7, weekStart: ws, weekEnd: we, nextWeek: addD(ws, 7), actions: acts,
      weekDone: wk.filter(a => a.status === 'approved').length, weekTotal: wk.length, stars: appr.length, month: { approved: appr.filter(a => a.done_at.slice(0, 7) === mo).length, target: 4, label: mo },
      streak: { weeks: strip[7].lit ? 1 : 0, strip, rescue: { available: false, used: false, target: null } }, noteDone: false, lastReview: null, session: s.session ? { at: s.session, meet: null, note: '' } : { at: null, meet: null, note: null },
      chat: { mode: 'unlimited', limit: 0, used: s.used, left: null, unread: 0 }, nextWeekCount: acts.filter(a => a.week_start === addD(ws, 7)).length, survey: null, league: true, share: false, shareAsked: true, goalDue: s.due, taste: 8, pushReady: false
    });
  };
  const hier = () => {
    const s = load(), t = today(), items = s.items.map((i, k) => Object.assign({ period: i.level === 'week' ? wstart(t) : i.level === 'month' ? t.slice(0, 7) : i.level === 'year' ? t.slice(0, 4) : 'all', pos: k, due_eff: i.due || addD(t, 30), progress: prog(i.id) }, i));
    const all = s.acts, lv = LEVELS.map(l => Object.assign({}, l, { period: l.key === 'week' ? wstart(t) : l.key === 'month' ? t.slice(0, 7) : l.key === 'year' ? t.slice(0, 4) : l.period }));
    return ok({ vision: { title: s.goal, due: s.due, progress: { t: all.length, o: all.filter(a => a.status === 'approved').length } }, levels: lv, items, actions: s.acts.map(a => ({ id: a.id, title: a.title, status: a.status, scheduled_at: a.scheduled_at, minutes: a.minutes, goal_id: a.goal_id || null, node_id: a.node_id, node_title: nodeTitle(a.node_id) })), themes: s.nodes.filter(n => n.kind === 'branch').map(n => ({ id: n.id, title: n.title })), week: wstart(t), month: t.slice(0, 7), year: t.slice(0, 4), maxPerLevel: 5, prevMonth: addD(t.slice(0, 7) + '-01', -1).slice(0, 7) });
  };

  const client = (m, p, b) => {
    const s = load(); let r;
    if (p === '/me') return ok({ user: { id: 1, role: 'client', name: '体験ユーザー', onboarded: true } });
    if (p === '/config') return ok({ demo: false });
    if (p === '/auth/logout') { D.exit(); return ok(); }
    if (p === '/c/home') return home();
    if (p === '/c/hierarchy') return hier();
    if (p === '/c/map') { settle(); return ok({ goal: s.goal, nodes: home().nodes, recent: s.acts.filter(a => a.status === 'approved').map(a => ({ id: a.id, node_id: a.node_id, title: a.title, minutes: a.minutes, done_at: a.done_at, sub_text: a.sub_text || null, sub_url: a.sub_url || null, comment: a.review_comment || null })) }); }
    if ((r = p.match(/^\/c\/hints\/(\d+)$/))) { const i = s.nodes.filter(n => n.kind === 'branch').findIndex(n => n.id === +r[1]); return ok({ hints: HINTS[i] || [] }); }
    if (p === '/c/judge') return ok(judge(b && b.text));
    if (p === '/c/actions' && m === 'POST') {
      const v = (b.title || '').trim(), j = judge(v);
      if (v.length < 4) return ng('title');
      if (j.level === 'vague') return ng('vague', { judge: j });
      if (!b.place) return ng('place'); if (!(b.minutes >= 5 && b.minutes <= 240)) return ng('minutes');
      const at = b.scheduled_at || ''; if (!at || at < nowS() || at.slice(0, 10) > addD(today(), 14)) return ng('when');
      if (s.acts.filter(a => wstart(a.scheduled_at) === wstart(at)).length >= 7) return ng('too_many');
      const a = { id: ++s.nid, node_id: b.node_id || null, title: v, minutes: b.minutes, place: b.place, scheduled_at: at, status: 'planned', resched: 0, goal_id: b.goal_id ? +b.goal_id : null };
      s.acts.push(a); save(); return ok({ id: a.id });
    }
    if ((r = p.match(/^\/c\/actions\/(\d+)(?:\/(submit|resched))?$/))) {
      const a = s.acts.find(x => x.id === +r[1]); if (!a) return ng('not_found');
      if (m === 'DELETE') { if (a.status !== 'planned') return ng('state'); s.acts = s.acts.filter(x => x !== a); save(); return ok(); }
      if (r[2] === 'submit') {
        if (a.status !== 'planned' && a.status !== 'returned') return ng('state');
        if (!(b.text || b.url || b.image)) return ng('empty');
        a.status = 'submitted'; a.sub_text = b.text || ''; a.sub_url = b.url || null; a.subAt = Date.now(); save();
        setTimeout(() => { if (D.on && window.App && App.S && App.reload) { App.reload(); Q.toast('コーチが承認しました（体験用の自動承認）'); Q.burst(); } }, 5600);
        return ok();
      }
      if (r[2] === 'resched') {
        if (a.status !== 'planned' && a.status !== 'returned') return ng('state');
        let at; if (b.mode === 'tonight') { at = today() + 'T22:00'; if (at < nowS()) return ng('late'); } else if (b.mode === 'tomorrow') at = addD(today(), 1) + 'T08:00'; else at = b.at;
        if (!at || at < nowS()) return ng('when');
        a.scheduled_at = at; a.resched = (a.resched || 0) + 1; save(); return ok({ scheduled_at: at });
      }
    }
    const reply = () => { const last = s.msgs[s.msgs.length - 1]; if (last && last.sender_role === 'client' && Date.now() - new Date(last.created_at).getTime() > 3500 && !last.replied) { last.replied = 1; s.msgs.push({ id: ++s.nid, sender_role: 'coach', body: '（体験用の自動返信）メッセージを受け取りました。本番では谷コーチが内容を確認して、あなたの言葉で返信します。', is_read: 0, created_at: new Date().toISOString() }); save(); } };
    if (p === '/c/chat/unread') return ok({ info: { mode: 'unlimited', limit: 0, used: s.used, left: null, unread: 0 } });
    if (p.indexOf('/c/chat/poll') === 0) { reply(); const af = +((p.split('after=')[1]) || 0); s.msgs.forEach(x => { if (x.sender_role === 'coach') x.is_read = 1; }); return ok({ messages: s.msgs.filter(x => x.id > af), readUpTo: s.nid }); }
    if (p === '/c/chat') {
      if (m === 'POST') { s.used++; const t = new Date().toISOString(); s.msgs.push({ id: ++s.nid, sender_role: 'client', body: b.body, cid: b.cid, is_read: 1, created_at: t }); save(); return ok({ id: s.nid }); }
      s.msgs.forEach(x => { if (x.sender_role === 'coach') x.is_read = 1; });
      reply();
      return ok({ messages: s.msgs, info: { mode: 'unlimited', limit: 0, used: s.used, left: null, unread: 0 }, coach: '谷 涼介' });
    }
    if (p === '/c/notes') return ok({ notes: Object.keys(s.notes).map(w => Object.assign({ week_start: w }, s.notes[w])).filter(n => n.submitted_at) });
    if ((r = p.match(/^\/c\/notes\/(\d{4}-\d{2}-\d{2})$/))) {
      const w = r[1];
      if (m === 'PUT') { s.notes[w] = { okr: b.okr, keep: b.keep, problem: b.problem, try: b.try, next_actions: b.next_actions, submitted_at: b.submit ? new Date().toISOString() : (s.notes[w] && s.notes[w].submitted_at) || null, coach_comment: null }; save(); return ok({ submitted: !!b.submit }); }
      const acts = s.acts.map(view).filter(a => a.week_start === w), saved = s.notes[w];
      if (saved) return ok({ note: Object.assign({ week_start: w }, saved), actions: acts, draft: false });
      const done = acts.filter(a => a.status === 'approved');
      return ok({ note: { week_start: w, okr: '今週の行動を決めたとおりに実行する', keep: done.map(a => '・' + a.title).join('\n'), problem: '', try: '', next_actions: '', submitted_at: null, coach_comment: null }, actions: acts, draft: !!done.length });
    }
    if (p === '/c/together') return ok({ me: 'ゲスト', share: false, asked: true, participants: 3, need: 5, enough: false, total: 14, members: [], feed: [], week: null, cheersForMe: 0 });
    if (p === '/c/log') return ok({ items: s.acts.filter(a => a.status !== 'planned').sort((a, b) => (b.subAt || 0) - (a.subAt || 0)).map(a => ({ kind: 'action', ts: a.done_at || new Date(a.subAt).toISOString(), title: a.title, body: a.sub_text || '', url: a.sub_url || null, img: null, node: nodeTitle(a.node_id), decision: a.review_decision || null, comment: a.review_comment || null, auto: 0, minutes: a.minutes })), count: (() => { const l = s.acts.filter(a => a.status !== 'planned'); return { submissions: l.length, sessions: 0, feedback: l.filter(a => a.review_comment).length }; })() });
    if (p === '/c/slots') { const t = today(), sl = []; [2, 3, 4, 5].forEach((d, i) => ['10:00', '19:00'].forEach((h2, k) => sl.push({ id: i * 2 + k + 1, start_at: addD(t, d) + 'T' + h2, minutes: 50 }))); return ok({ slots: sl, current: s.session }); }
    if ((r = p.match(/^\/c\/slots\/(\d+)\/book$/))) { const i = +r[1] - 1, at = addD(today(), [2, 3, 4, 5][i >> 1]) + 'T' + (i % 2 ? '19:00' : '10:00'); s.session = at; save(); return ok({ at }); }
    if (p === '/c/push/key' || p === '/c/push/status') return ok({ ready: false, key: null, devices: 0 });
    if (/^\/c\/report\//.test(p)) return ok({ data: { stats: { total: 0 }, few: true, words: [] }, coach_comment: null });
    if (m === 'PUT' && p === '/c/share') return ok();
    return ng('demo');
  };

  /* ---------- 体験コーチ ---------- */
  let fx = null;
  const shift = txt => { /* 日付を今週に合わせてずらす（週の並びは保つ） */
    const base = new Date('2026-12-07T00:00:00'), now = new Date(wstart(today()) + 'T00:00:00'), days = Math.round((now - base) / 864e5);
    if (!days) return txt;
    return txt.replace(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, (m0, y, mo, d) => addD(m0, days));
  };
  const loadFx = () => fx || (fx = fetch('/static/v/demo-coach.json').then(r => r.text()).then(t => JSON.parse(shift(t))));
  const coach = (m, p, b) => {
    if (p === '/me') return Promise.resolve(ok({ user: { id: 0, role: 'coach', name: '谷 涼介' } }));
    if (p === '/auth/logout') { D.exit(); return Promise.resolve(ok()); }
    return loadFx().then(F => {
      let r;
      if (m === 'GET' && F[p]) return ok(clone(F[p]));
      if (p === '/k/push/status' || p === '/k/push/key') return ok({ ready: false, key: null, devices: 0 });
      if (p === '/k/unread') return ok({ unread: 0 });
      if (p === '/k/system') return ok({ google: false, coachEmail: '', coachLinked: false, coachEmailMatch: false, demo: true, publicUrl: false, push: false, cron: false, ai: false });
      if ((r = p.match(/^\/k\/clients\/(\d+)\/poll\?after=(\d+)$/))) { const mm = F['/k/clients/' + r[1] + '/messages']; return ok({ messages: mm ? mm.messages.filter(x => x.id > +r[2]) : [], readUpTo: 0 }); }
      if (p === '/k/stack/run') {
        const ids = (b.items || []).map(i => i.id); let a = 0, rt = 0; (b.items || []).forEach(i => { if (i.decision === 'approved') a++; else rt++; });
        F['/k/stack'].items = F['/k/stack'].items.filter(x => !ids.includes(x.id)); F['/k/home'].queue = F['/k/home'].queue.filter(x => !ids.includes(x.id));
        return ok({ approved: a, returned: rt });
      }
      if ((r = p.match(/^\/k\/draft\/(\d+)$/))) { const it = F['/k/stack'].items.find(x => x.id === +r[1]); return ok({ draft: { decision: 'approved', comment: (it ? it.name + 'さん、' : '') + '提出を確認しました。具体的に書けていて、実行できたことが分かります。次は相手の反応を一言メモしてみてください。（体験用のサンプル文）' } }); }
      if ((r = p.match(/^\/k\/clients\/(\d+)\/chat$/)) && m === 'POST') { const mm = F[p.replace('/chat', '/messages')]; const nid = Date.now(); if (mm) mm.messages.push({ id: nid, sender_role: 'coach', body: b.body, cid: b.cid, auto: 0, created_at: new Date().toISOString() }); return ok({ id: nid }); }
      return ng('demo');
    });
  };

  /* ---------- 差し込み ---------- */
  const real = Q.api, realErr = Q.errMsg;
  Q.api = (m, p, b) => {
    if (!D.on) return real(m, p, b);
    return Promise.resolve(D.kind === 'coach' ? coach(m, p, b || {}) : client(m, p, b || {})).then(j => { j = clone(j); j.status = j.status || 200; return j; });
  };
  Q.errMsg = (j, map) => (j && j.error === 'demo' ? '体験版ではこの操作はできません' : realErr(j, map));
  const init = () => { if (D.on) D.bar(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
