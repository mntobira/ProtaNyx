/* ProtaNyx — 共通ランタイム（CSP: script-src 'self'） */
(function () {
  'use strict';
  const Q = (window.Q = {});
  Q.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 安全なテンプレート: 埋め込み値は自動エスケープ */
  class Raw { constructor(s) { this.s = s; } }
  Q.raw = s => new Raw(s);
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  Q.esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ESC[c]);
  const part = v => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(part).join('') : Q.esc(v));
  Q.h = (strs, ...vals) => { let o = strs[0]; vals.forEach((v, i) => { o += part(v) + strs[i + 1]; }); return new Raw(o); };
  Q.mount = (el, r) => { el.innerHTML = r instanceof Raw ? r.s : Array.isArray(r) ? part(r) : Q.esc(r); return el; };
  Q.$ = (s, r) => (r || document).querySelector(s);
  Q.$$ = (s, r) => [...(r || document).querySelectorAll(s)];

  /* API */
  Q.api = (method, path, body) => {
    const opt = { method, headers: { 'X-QC': '1' }, credentials: 'same-origin' };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const once = () => fetch('/api' + path, opt).then(r => r.json().catch(() => ({ ok: false, error: 'server' })).then(j => {
      j.status = r.status;
      if (r.status === 401 && !/^\/(auth\/|me$)/.test(path) && Q.authLost) Q.authLost();
      return j;
    }));
    // 読むだけの通信は、つながらなかったときに1回だけ自動でやり直す（書き込みは二重にならないよう、やり直さない）
    return once().catch(() => (method === 'GET' ? new Promise(res => setTimeout(res, 700)).then(once) : Promise.reject())).catch(() => ({ ok: false, error: 'network', status: 0 }));
  };
  Q.get = p => Q.api('GET', p);
  Q.post = (p, b) => Q.api('POST', p, b || {});
  Q.put = (p, b) => Q.api('PUT', p, b || {});
  Q.del = p => Q.api('DELETE', p);

  /* 日付 */
  const DOW = ['月', '火', '水', '木', '金', '土', '日'];
  Q.DOW = DOW;
  const pd = s => { const p = s.slice(0, 10).split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); };
  Q.dowOf = s => (pd(s).getUTCDay() + 6) % 7;
  Q.addDays = (s, n) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  Q.md = s => { const d = pd(s); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${DOW[Q.dowOf(s)]})`; };
  Q.at = s => (s ? `${Q.md(s)} ${s.slice(11, 16)}` : '');
  Q.rel = iso => {
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'たった今'; if (m < 60) return m + '分前'; if (m < 1440) return Math.floor(m / 60) + '時間前';
    if (m < 10080) return Math.floor(m / 1440) + '日前'; const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}`;
  };

  /* アイコン（class="ic" をCSSでサイズ指定） */
  const ic = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const STAR = 'M12.00 1.40L14.53 8.52L22.08 8.72L16.09 13.33L18.23 20.58L12.00 16.30L5.77 20.58L7.91 13.33L1.92 8.72L9.47 8.52z';
  Q.ic = {
    sail: ic('<path d="M12 3v13M12 4c4 2 6 6 6 10h-6M10.5 7C7.5 9 6 12 6 15h4.5"/><path d="M3.5 18h17l-2.5 3h-12z"/>'),
    map: ic('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>'),
    book: ic('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M8 8h7M8 12h7"/>'),
    people: ic('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14.2c2.6.2 4.5 2.3 4.5 5"/>'),
    me: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>'),
    chat: ic('<path d="M4 5h16v11H9l-5 4z"/>'),
    cal: ic('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    clock: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    pin: ic('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>'),
    x: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
    plus: ic('<path d="M12 5v14M5 12h14"/>'),
    arrow: ic('<path d="M4 12h15M13 6l6 6-6 6"/>'),
    back: ic('<path d="M20 12H5M11 6l-6 6 6 6"/>'),
    cam: ic('<path d="M4 8h3l1.6-2h6.8L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>'),
    lock: ic('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    check: ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    flag: ic('<path d="M6 21V4M6 5h11l-2 4 2 4H6"/>'),
    edit: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    out: ic('<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>'),
    heart: ic('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
    inbox: ic('<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/>'),
    users: ic('<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M17 5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 5"/>'),
    ticket: ic('<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 0 0 4v2h18v-2a2 2 0 0 1 0-4v0a2 2 0 0 1 0-4V6H3z"/><path d="M14 6v12" stroke-dasharray="2 2"/>'),
    mail: ic('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
    home: ic('<path d="M4 11l8-7l8 7v9H4z"/><path d="M10 20v-6h4v6"/>'),
    alert: ic('<path d="M12 3L2.5 20h19z"/><path d="M12 10v5M12 17.6v.4"/>'),
    yen: ic('<circle cx="12" cy="12" r="9"/><path d="M8.5 7l3.5 5l3.5-5M12 12v6M9 13h6M9 15.5h6"/>'),
    doc: ic('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>'),
    send: ic('<path d="M3 11L21 3l-6 18l-3.6-7.4z"/>'),
    brain: ic('<circle cx="12" cy="12" r="2.4"/><circle cx="5" cy="6" r="1.8"/><circle cx="19" cy="6" r="1.8"/><circle cx="5" cy="18" r="1.8"/><circle cx="19" cy="18" r="1.8"/><path d="M10 10.5L6.4 7.2M14 10.5l3.6-3.3M10 13.5l-3.6 3.3M14 13.5l3.6 3.3"/>'),
    bell: ic('<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21h4"/>'),
    chart: ic('<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-7"/>'),
    star: `<svg class="ic is-fill" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg>`,
  };
  Q.starSvg = cls => `<svg class="${cls || ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg>`;
  /* 旗の記号（地図・今週の欄・凡例で同じ形）。state: ok 承認 / wt 確認待ち / pl 予定 */
  Q.flagSvg = (state, cls) => `<svg class="flg ${state || 'pl'} ${cls || ''}" viewBox="0 0 16 18" aria-hidden="true"><path class="fp" d="M3 17V1.5"/><path class="ff" d="M3 2L14 6L3 10z"/></svg>`;
  Q.STAR = STAR;

  /* トースト */
  Q.toast = (msg, kind) => {
    let box = Q.$('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast' + (kind === 'error' ? ' error' : ''); t.textContent = msg; box.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 2800);
  };
  Q.errMsg = (j, map) => {
    const m = Object.assign({ network: '通信できませんでした。電波をご確認ください', server: '一時的なエラーです。少し待ってからもう一度', too_many: '操作が続きました。少し待ってからお試しください', forbidden: '権限がありません', db_not_configured: 'データの保存先がまだ設定されていません。管理する人にお知らせください', db_setup: 'サーバーを準備しています。少し待ってからもう一度お試しください' }, map || {});
    return m[j && j.error] || 'うまくいきませんでした。もう一度お試しください';
  };

  /* ボトムシート */
  Q.sheet = render => {
    const prev = document.activeElement;
    const wrap = document.createElement('div'); wrap.className = 'sheet-wrap'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
    const sh = document.createElement('div'); sh.className = 'sheet'; wrap.appendChild(sh); document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    const close = () => {
      document.removeEventListener('keydown', key); wrap.classList.add('out');
      setTimeout(() => { wrap.remove(); if (!Q.$('.sheet-wrap')) document.body.style.overflow = ''; if (prev && prev.focus) prev.focus(); }, 220);
    };
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    wrap.addEventListener('mousedown', e => { if (e.target === wrap) close(); });
    const api = { el: sh, close, set(r) { Q.mount(sh, r); const x = Q.$('[data-x]', sh); if (x) x.onclick = close; const f = Q.$('[autofocus]', sh); if (f && !('ontouchstart' in window)) f.focus(); } };
    api.set(render(api));
    return api;
  };
  Q.closeSheets = () => { Q.$$('.sheet-wrap').forEach(w => w.remove()); document.body.style.overflow = ''; };

  /* 灯りがひとつ、立ちのぼる */
  Q.burst = (x, y) => {
    if (Q.reduced) return;
    const b = document.createElement('div'); b.className = 'burst'; document.body.appendChild(b);
    x = x == null ? innerWidth / 2 : x; y = y == null ? innerHeight / 2 : y;
    const ring = document.createElement('u'); ring.style.left = x + 'px'; ring.style.top = y + 'px'; b.appendChild(ring);
    for (let i = 0; i < 12; i++) {
      const s = document.createElement('i'), a = -Math.PI / 2 + (Math.random() - .5) * 2.6, r = 36 + Math.random() * 90, d = 2 + Math.random() * 2.4;
      s.style.left = x + 'px'; s.style.top = y + 'px'; s.style.width = s.style.height = d + 'px';
      s.style.setProperty('--x', Math.cos(a) * r + 'px'); s.style.setProperty('--y', Math.sin(a) * r - 24 + 'px');
      s.style.animationDelay = Math.random() * 160 + 'ms'; b.appendChild(s);
    }
    setTimeout(() => b.remove(), 2100);
  };

  /* 画像を端末側で縮小（最大辺1100px / JPEG 0.72） */
  Q.shrink = file => new Promise((res, rej) => {
    if (file.type && !/^image\/(jpeg|png|webp|heic|heif)/.test(file.type)) return rej(new Error('type'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1100 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); const d = c.toDataURL('image/jpeg', .72); d.length > 690000 ? rej(new Error('big')) : res(d);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('read')); }; img.src = url;
  });

  Q.busy = (btn, on) => { if (!btn) return; btn.disabled = !!on; btn.classList.toggle('is-busy', !!on); };
  Q.count = (el, to, ms) => { // 数字のカウントアップ
    if (Q.reduced || !to) { el.textContent = to; return; }
    const t0 = performance.now(); const f = n => { const p = Math.min(1, (n - t0) / (ms || 700)); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
  };

  /* 通信が切れたときの帯（つながったら自動で消える） */
  (function () {
    let bar = null, t = null;
    const show = (on, msg) => {
      if (!bar) { bar = document.createElement('div'); bar.className = 'netbar'; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite'); document.body.appendChild(bar); }
      clearTimeout(t); if (msg) bar.textContent = msg; bar.classList.toggle('on', on);
      if (!on) t = setTimeout(() => { if (bar && !bar.classList.contains('on')) bar.textContent = ''; }, 400);
    };
    window.addEventListener('offline', () => show(true, '電波がつながっていません。つながると自動で戻ります'));
    window.addEventListener('online', () => { show(true, 'つながりました'); setTimeout(() => show(false), 1800); });
    if (!navigator.onLine) document.addEventListener('DOMContentLoaded', () => show(true, '電波がつながっていません。つながると自動で戻ります'));
  })();
})();
