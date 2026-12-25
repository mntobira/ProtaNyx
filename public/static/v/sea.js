/* ProtaNyx — 明け方の海と、ゆっくり横切る舟。開幕・タイトル・ログイン後の画面で同じ景色を使う */
(function () {
  'use strict';
  const Q = window.Q; if (!Q) return;
  const TAU = Math.PI * 2;
  const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
  let cache = null;
  /* 星の位置は画面の大きさから決まる（開幕と背景で同じ星になる） */
  const stars = (W, H) => {
    const key = W + 'x' + H; if (cache && cache.key === key) return cache.list;
    let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const n = Math.round(Math.min(220, 70 + W * H / 6000));
    cache = { key, list: Array.from({ length: n }, () => ({ x: R() * W, y: Math.pow(R(), 1.5), r: .25 + Math.pow(R(), 4) * .9, ph: R() * TAU, v: .3 + R(), warm: R() < .25 })) };
    return cache.list;
  };
  /* d: 夜(0)〜明け方(1)。hz: 水平線の高さ(px)。sec: 共通の時計 */
  const draw = (x, W, H, hz, d, sec) => {
    x.globalAlpha = 1;
    let g = x.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, '#04050F'); g.addColorStop(.55, mix([9, 10, 30], [34, 24, 62], d)); g.addColorStop(1, mix([18, 18, 48], [138, 84, 106], d));
    x.fillStyle = g; x.fillRect(0, 0, W, hz + 1);
    g = x.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, mix([14, 14, 40], [78, 50, 78], d)); g.addColorStop(.4, mix([8, 10, 30], [20, 17, 44], d)); g.addColorStop(1, '#04050F');
    x.fillStyle = g; x.fillRect(0, hz, W, H - hz);
    g = x.createRadialGradient(W / 2, hz, 0, W / 2, hz, Math.max(W * .42, 230));
    g.addColorStop(0, `rgba(255,228,208,${.5 * d})`); g.addColorStop(.18, `rgba(246,180,182,${.2 * d})`); g.addColorStop(1, 'rgba(200,140,200,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, hz);
    stars(W, H).forEach(s => {
      const y = s.y * (hz - 8); x.globalAlpha = (.2 + .65 * Math.sin(sec * s.v + s.ph) ** 2) * (1 - d * .7 * (y / hz));
      x.fillStyle = s.warm ? '#FFD9E6' : '#EEF0FF'; x.beginPath(); x.arc(s.x, y, s.r, 0, TAU); x.fill();
    });
    x.globalAlpha = 1; g = x.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(235,220,255,0)'); g.addColorStop(.5, `rgba(255,232,230,${.2 + .45 * d})`); g.addColorStop(1, 'rgba(235,220,255,0)');
    x.fillStyle = g; x.fillRect(0, hz, W, .8);
    /* 水面のきらめき */
    for (let i = 0; i < 60; i++) {
      const k = ((i * 37) % 60) / 60, y = hz + 4 + k * k * (H - hz), l = 3 + k * 16, off = Math.sin(i * 12.9) * W * (.03 + k * .2);
      x.globalAlpha = (.08 + .32 * d) * Math.sin(sec * (.5 + (i % 5) * .13) + i) ** 2; x.fillStyle = '#FFE1D8';
      x.fillRect(W / 2 + off + Math.sin(sec * .7 + i) * 4 - l / 2, y, l, .7);
    }
    /* 舟：50秒かけて左から右へ */
    const bx = ((sec / 50 + .2) % 1) * (W + 60) - 30, by = hz - 1 + Math.sin(sec * 1.2) * .6;
    x.globalAlpha = 1; x.fillStyle = '#070718';
    x.beginPath(); x.moveTo(bx - 10, by - 2); x.quadraticCurveTo(bx, by + 3, bx + 11, by - 2); x.fill();
    x.beginPath(); x.moveTo(bx + 1, by - 21); x.quadraticCurveTo(bx + 11, by - 12, bx + 9, by - 3); x.lineTo(bx + 1, by - 3); x.fill();
    x.strokeStyle = `rgba(255,230,224,${.3 + .4 * d})`; x.lineWidth = .6;
    x.beginPath(); x.moveTo(bx + 1, by - 21); x.quadraticCurveTo(bx + 11, by - 12, bx + 9, by - 3); x.moveTo(bx, by - 24); x.lineTo(bx, by - 2); x.stroke();
    g = x.createRadialGradient(bx, by - 24, 0, bx, by - 24, 6); g.addColorStop(0, 'rgba(255,230,180,.95)'); g.addColorStop(1, 'rgba(255,220,170,0)');
    x.fillStyle = g; x.fillRect(bx - 6, by - 30, 12, 12);
    x.globalAlpha = .28; x.fillStyle = '#070718'; x.fillRect(bx - 8, by + 4, 17, .8); x.fillRect(bx - 5, by + 7, 11, .7); x.globalAlpha = 1;
  };
  /* いまの画面で、水平線と明るさをどこに置くか。タイトルは明るく、ログイン後は控えめ */
  const target = H => {
    if (document.querySelector('.welcome-wrap')) {
      const gap = document.querySelector('.sea-gap'), r = gap && gap.getBoundingClientRect();
      return { d: 1, hz: r && r.height ? Math.round(r.top + r.height * .7 + window.scrollY) : Math.round(H * .7) };
    }
    return { d: .6, hz: Math.round(H * .76) };
  };
  Q.sea = { draw, target, now: () => Date.now() / 1000 };

  if (/^\/coach/.test(location.pathname)) return;
  const mount = () => {
    const cv = document.createElement('canvas'); cv.className = 'sea-bg'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv); document.body.classList.add('has-sea');
    const x = cv.getContext('2d'); if (!x) { document.body.classList.remove('has-sea'); return cv.remove(); }
    let W = 0, H = 0, hz = 0, d = -1, last = 0;
    const paint = now => {
      const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      if (w !== W || h !== H) { const r = Math.min(devicePixelRatio || 1, 2); W = w; H = h; cv.width = Math.round(w * r); cv.height = Math.round(h * r); x.setTransform(r, 0, 0, r, 0, 0); hz = 0; }
      const t = target(H), k = Q.reduced || d < 0 || !hz ? 1 : Math.min(1, (now - last) / 400);
      d = d < 0 ? t.d : d + (t.d - d) * k; hz = hz ? hz + (t.hz - hz) * k : t.hz; last = now;
      draw(x, W, H, hz, d, Q.reduced ? 12 : Q.sea.now());
    };
    if (Q.reduced) { paint(0); new MutationObserver(() => paint(0)).observe(document.getElementById('root') || document.body, { childList: true }); addEventListener('resize', () => paint(0)); return; }
    /* 1秒に約30回。地図の画面（全面が地図で隠れる）では休む */
    const tick = now => { requestAnimationFrame(tick); if (now - last < 32 || document.querySelector('.app.hmx')) return; paint(now); };
    requestAnimationFrame(tick);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
