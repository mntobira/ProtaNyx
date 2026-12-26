/* ProtaNyx — 世界観の演出（流れ星・波紋・きらめき・船と島）。CSP: script-src 'self' / 動きを減らす設定のときは出さない */
(function () {
  'use strict';
  const Q = window.Q; if (!Q) return;
  const fx = (Q.fx = {});
  let uid = 0;

  /* ---- 共通の例（学生にも社会人にも当てはまる、小さな行動） ---- */
  fx.EX = ['英単語を20個、声に出して覚える', 'レポートの最初の1行を書く', '友だち1人にLINEで近況を送る', '机の上を5分だけ片付ける', '明日の持ち物を3つメモする'];
  fx.STARTERS = ['机の上を5分だけ片付ける', '明日の予定を3つメモする', '友だち1人にLINEで近況を送る', '英単語を20個、声に出して覚える'];
  fx.GOAL_EX = ['英語で海外の友だちと話せるようになる', '半年後に資格を1つ取っている', '毎日、体を動かす習慣ができている', '自分の作品を たくさんの人に見てもらう'];
  fx.exNow = () => fx.EX[new Date().getDate() % fx.EX.length];

  /* ---- 日時のワンタップ候補（今日の夜・明日の朝・週末など） ---- */
  fx.quick = S => {
    const t = S.today, now = S.now, nx = Q.addDays(t, 1), L = [];
    const d = new Date(now + ':00Z'); d.setUTCMinutes(Math.ceil((d.getUTCMinutes() + 15) / 5) * 5, 0, 0);
    L.push(['いまから', d.toISOString().slice(0, 16)]);
    if (t + 'T18:00' > now) L.push(['今日の夕方 18:00', t + 'T18:00']);
    if (t + 'T21:00' > now) L.push(['今夜 21:00', t + 'T21:00']);
    L.push(['明日の朝 8:00', nx + 'T08:00'], ['明日の夜 20:00', nx + 'T20:00']);
    const sat = Q.addDays(S.weekStart, 5); if (sat > nx) L.push(['週末 土曜 10:00', sat + 'T10:00']);
    L.push(['来週月曜 8:00', Q.addDays(S.weekStart, 7) + 'T08:00']);
    return L;
  };

  /* ---- 船・島・海（絵） ---- */
  fx.ship = cls => {
    const u = 'sh' + (++uid);
    return `<svg class="ship ${cls || ''}" viewBox="0 0 120 100" aria-hidden="true"><defs><linearGradient id="${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC9DE"/><stop offset=".6" stop-color="#FF8DB7"/><stop offset="1" stop-color="#B9A2FF"/></linearGradient></defs><g class="ship-b"><path d="M58 8v62" stroke="#F4EEF6" stroke-width="3" stroke-linecap="round"/><path d="M62 12c22 10 34 30 34 52H62z" fill="url(#${u})"/><path d="M54 24C36 34 26 50 26 66h28z" fill="#FFE3EE" opacity=".92"/><path d="M14 72h92l-14 18H30z" fill="#2B2250" stroke="#FFB3CF" stroke-width="2.4" stroke-linejoin="round"/><path d="M58 8l14 6-14 6z" fill="#FFC857"/></g><path class="ship-w" d="M0 93c10-6 20-6 30 0s20 6 30 0 20-6 30 0 20 6 30 0" fill="none" stroke="#9FB4EE" stroke-width="2.4" stroke-linecap="round" opacity=".85"/></svg>`;
  };
  fx.sea = label => {
    const u = 'is' + (++uid);
    return `<div class="sea" role="img" aria-label="船が島へ向かって出航する絵"><i class="st a"></i><i class="st b"></i><i class="st c"></i><i class="st d"></i><i class="moon"></i><i class="shim"></i>
      <svg class="sea-isl" viewBox="0 0 90 70" aria-hidden="true"><defs><linearGradient id="${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC9DE"/><stop offset=".55" stop-color="#FF8DB7"/><stop offset="1" stop-color="#B5497A"/></linearGradient></defs><path d="M6 56c8-22 20-34 36-34s30 12 42 34z" fill="url(#${u})" stroke="#24103F" stroke-width="2" stroke-linejoin="round"/><path d="M52 22V6" stroke="#F4EEF6" stroke-width="2.4" stroke-linecap="round"/><path d="M52 6l16 5-16 6z" fill="#FFC857"/></svg>
      <svg class="sea-route" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true"><path d="M10 30C80 6 150 40 230 14" fill="none" stroke="#FFB3CF" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/></svg>
      ${fx.ship('sea-ship')}${label ? `<span class="sea-lb">${Q.esc(label)}</span>` : ''}</div>`;
  };

  /* 提出したとき：船が島へ進み、着いたら島が光って星が灯る */
  fx.arrive = box => {
    const e = box && box.querySelector('.sea'); if (!e) return;
    setTimeout(() => e.classList.add('go'), 80);
    setTimeout(() => {
      e.classList.add('arrived');
      const i = e.querySelector('.sea-isl'), r = i && i.getBoundingClientRect();
      const pop = document.createElement('span'); pop.className = 'sea-pop'; pop.setAttribute('aria-hidden', 'true'); pop.innerHTML = Q.starSvg ? Q.starSvg() : '★'; e.appendChild(pop);
      if (r) fx.spark(r.left + r.width / 2, r.top + r.height * .3, 12);
      if (fx.lanterns) fx.lanterns(3, r ? r.left + r.width / 2 : null);
    }, Q.reduced ? 100 : 2700);
  };

  /* ---- 流れ星 ---- */
  fx.sky = (host, n, fixed) => {
    if (Q.reduced || !host || host.querySelector(':scope > .fxsky')) return;
    const s = document.createElement('div'); s.className = 'fxsky' + (fixed ? ' fixed' : ''); s.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < (n || 3); i++) {
      const m = document.createElement('i');
      m.style.setProperty('--x', (18 + Math.random() * 78).toFixed(0) + '%'); m.style.setProperty('--d', (i * 6 + Math.random() * 5).toFixed(1) + 's'); m.style.setProperty('--t', (9 + Math.random() * 6).toFixed(1) + 's');
      s.appendChild(m);
    }
    host.appendChild(s);
  };

  /* ---- きらめき（選んだ瞬間の小さな演出） ---- */
  fx.spark = (x, y, n) => {
    if (Q.reduced) return;
    const b = document.createElement('div'); b.className = 'burst small'; document.body.appendChild(b);
    for (let i = 0; i < (n || 7); i++) {
      const s = document.createElement('i'), a = Math.random() * 6.28, r = 16 + Math.random() * 34, d = 2 + Math.random() * 2.4;
      s.style.left = x + 'px'; s.style.top = y + 'px'; s.style.width = s.style.height = d + 'px';
      s.style.setProperty('--x', Math.cos(a) * r + 'px'); s.style.setProperty('--y', Math.sin(a) * r - 10 + 'px');
      s.style.animationDelay = Math.random() * 80 + 'ms'; b.appendChild(s);
    }
    setTimeout(() => b.remove(), 1400);
  };

  /* ---- ボタンを押したときの波紋 ＋ 選択のきらめき ---- */
  document.addEventListener('pointerdown', e => {
    if (Q.reduced || !e.target.closest) return;
    const t = e.target.closest('.btn,.chip,.topt,.tile,.seg button'); if (!t || t.disabled) return;
    const r = t.getBoundingClientRect(), d = Math.max(r.width, r.height) * 1.7, s = document.createElement('span'); s.className = 'rip';
    s.style.width = s.style.height = d + 'px'; s.style.left = (e.clientX - r.left - d / 2) + 'px'; s.style.top = (e.clientY - r.top - d / 2) + 'px';
    t.appendChild(s); setTimeout(() => s.remove(), 700);
  }, { passive: true });
  document.addEventListener('click', e => {
    const c = e.target.closest && e.target.closest('.chip,.topt'); if (!c || c.disabled) return;
    const r = c.getBoundingClientRect(); fx.spark(e.detail ? e.clientX : r.left + r.width / 2, e.detail ? e.clientY : r.top + r.height / 2, 6);
  });

  /* ---- 儚い光：ゆっくり昇って、すっと消える ---- */
  fx.motes = (host, n, fixed) => {
    if (Q.reduced || !host || host.querySelector(':scope > .fxmotes')) return;
    const w = document.createElement('div'); w.className = 'fxmotes' + (fixed ? ' fixed' : ''); w.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < n; i++) {
      const m = document.createElement('i'), sz = 4 + Math.random() * 10;
      if (i % 5 === 4) m.className = 'p'; else if (i % 7 === 3) m.className = 'g';
      m.style.setProperty('--x', (Math.random() * 100).toFixed(1) + '%'); m.style.setProperty('--s', sz.toFixed(1) + 'px');
      m.style.setProperty('--dx', ((Math.random() - .5) * 140).toFixed(0) + 'px'); m.style.setProperty('--t', (14 + Math.random() * 14).toFixed(1) + 's');
      m.style.setProperty('--d', (-Math.random() * 22).toFixed(1) + 's');
      w.appendChild(m);
    }
    host.appendChild(w);
  };

  /* ---- 天灯：願いをのせて、ゆっくり空へ ---- */
  fx.lanterns = (n, cx) => {
    if (Q.reduced) return;
    const w = document.createElement('div'); w.className = 'fxlan'; w.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < n; i++) {
      const l = document.createElement('i'), sz = 16 + Math.random() * 12;
      const x = cx != null ? cx + (Math.random() - .5) * 180 : innerWidth * (.12 + Math.random() * .76);
      l.style.left = Math.max(16, Math.min(innerWidth - 16, x)).toFixed(0) + 'px'; l.style.setProperty('--s', sz.toFixed(0) + 'px');
      l.style.setProperty('--h', (innerHeight * (.7 + Math.random() * .25)).toFixed(0) + 'px'); l.style.setProperty('--dx', ((Math.random() - .5) * 90).toFixed(0) + 'px');
      l.style.setProperty('--t', (7 + Math.random() * 4).toFixed(1) + 's'); l.style.setProperty('--d', (i * .28 + Math.random() * .3).toFixed(2) + 's');
      w.appendChild(l);
    }
    document.body.appendChild(w); setTimeout(() => w.remove(), 12500);
  };

  /* ---- 光がふわっと広がる（節目の一瞬） ---- */
  fx.flash = (x, y) => {
    if (Q.reduced) return;
    const f = document.createElement('div'); f.className = 'fxflash'; f.setAttribute('aria-hidden', 'true');
    f.style.setProperty('--fx', (x == null ? innerWidth / 2 : x) + 'px'); f.style.setProperty('--fy', (y == null ? innerHeight / 2 : y) + 'px');
    document.body.appendChild(f); setTimeout(() => f.remove(), 1500);
  };

  /* ---- 一文字ずつ、書かれるように入る ---- */
  fx.type = (el, text, done) => {
    clearInterval(el._ty);
    const fin = () => { el.value = text; if (done) done(); };
    if (Q.reduced) return fin();
    const a = Array.from(text); let i = 0; el.value = '';
    const stop = () => { clearInterval(el._ty); el.removeEventListener('keydown', stop); };
    el.addEventListener('keydown', stop);
    el._ty = setInterval(() => {
      el.value += a[i++];
      if (i >= a.length) { stop(); fin(); const r = el.getBoundingClientRect(); fx.spark(r.right - 24, r.bottom - 18, 6); }
    }, Math.max(16, Math.min(40, 900 / a.length)));
  };

  /* ---- 航海図にふれると、水面に波紋 ／ マウスの動きで光の粒がずれる ---- */
  document.addEventListener('pointerdown', e => {
    if (Q.reduced || !e.target.closest) return;
    const m = e.target.closest('.hm-map'); if (!m || m.classList.contains('tree') || e.target.closest('.node,button,a')) return;
    const r = m.getBoundingClientRect();
    ['', 'b', 'c'].forEach(k => { const d = document.createElement('i'); d.className = 'wring ' + k; d.style.left = (e.clientX - r.left) + 'px'; d.style.top = (e.clientY - r.top) + 'px'; m.appendChild(d); setTimeout(() => d.remove(), 2400); });
  }, { passive: true });
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || Q.reduced || !e.target.closest) return;
    const m = e.target.closest('.hm-map'); if (!m) return;
    const r = m.getBoundingClientRect(); m.style.setProperty('--px', ((e.clientX - r.left) / r.width - .5).toFixed(3)); m.style.setProperty('--py', ((e.clientY - r.top) / r.height - .5).toFixed(3));
  }, { passive: true });

  /* ---- 目標の島をさわると、光が広がる ---- */
  document.addEventListener('click', e => {
    if (Q.reduced || !e.target.closest) return; const n = e.target.closest('.hm-tree .node'); if (!n) return;
    const r = n.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 40);
    fx.flash(x, y); fx.spark(x, y, 14); setTimeout(() => fx.spark(x - 20, y + 8, 7), 150);
  });

  /* ---- 夜空（全ページの背景に、流れ星を少し） ---- */
  const calm = /^\/coach/.test(location.pathname); if (calm && document.body) document.body.classList.add('calm');
  const go = () => { if (!calm) return fx.motes(document.body, 7, true); fx.sky(document.body, 3, true); fx.motes(document.body, 6, true); if (!calm && !Q.reduced) { const a = document.createElement('div'); a.className = 'fxaur'; a.setAttribute('aria-hidden', 'true'); a.innerHTML = '<i></i><i></i><i></i>'; document.body.appendChild(a); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  /* ---- 画面に出てきたものを、見える位置に来たら順にふわっと見せる／数字を数え上げる ---- */
  (function () {
    if (Q.reduced) return;
    const root = document.getElementById('root'); if (!root || !('IntersectionObserver' in window) || !('MutationObserver' in window)) return;
    const SEL = '.page .card, .page .sec, .page .set-r, .page .letter, .page .judge, .page .empty, .page .pr, .page .tg-total, .page .tcard';
    const io = new IntersectionObserver(es => {
      let n = 0;
      es.forEach(e => {
        if (!e.isIntersecting) return;
        const t = e.target; io.unobserve(t);
        if (t.classList.contains('num')) { countUp(t, n++ * 70); return; }
        t.style.setProperty('--d', Math.min(n++, 7) * 55 + 'ms'); t.classList.add('rv-in');
        t.addEventListener('animationend', ev => { if (ev.target !== t) return; t.classList.remove('rv', 'rv-in'); t.style.removeProperty('--d'); });
      });
    }, { rootMargin: '0px 0px -5% 0px', threshold: 0.01 });
    const countUp = (el, delay) => {
      const tn = el._tn, to = el._to; if (!tn) return;
      const t0 = performance.now() + delay, dur = 800 + Math.min(to, 60) * 6;
      const f = now => { const p = Math.max(0, Math.min(1, (now - t0) / dur)); tn.nodeValue = String(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    };
    const prep = el => {
      if (el.nodeType !== 1) return;
      const list = [];
      if (el.matches(SEL)) list.push(el);
      el.querySelectorAll(SEL).forEach(x => list.push(x));
      list.forEach(t => {
        if (t.classList.contains('rv') || (t.parentElement && t.parentElement.closest(SEL))) return;
        if (getComputedStyle(t).animationName !== 'none') return;
        t.classList.add('rv'); io.observe(t);
      });
      const nums = []; if (el.matches('.num')) nums.push(el); el.querySelectorAll('.num').forEach(x => nums.push(x));
      nums.forEach(t => {
        if (t._tn || !t.closest('.page')) return;
        const tn = t.firstChild; if (!tn || tn.nodeType !== 3) return;
        const m = /^\d{1,6}$/.exec(tn.nodeValue.trim()); if (!m) return;
        const to = +m[0]; if (to < 2) return;
        t._tn = tn; t._to = to; t.setAttribute('aria-live', 'off'); tn.nodeValue = '0'; io.observe(t);
      });
    };
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(prep))).observe(root, { childList: true, subtree: true });
  })();

  /* ---- 少し下へ動かしたら、上の帯に影をつける ---- */
  (function () {
    let on = false;
    window.addEventListener('scroll', () => { const s = window.scrollY > 6; if (s !== on) { on = s; document.body.classList.toggle('scrolled', s); } }, { passive: true });
  })();
})();
