/* ProtaNyx — 幻想と情熱の背景：極光・光の柱・舞い上がる火の粉・はじける光。タイトル／ガイド／目標の言葉で共通 */
(function () {
  'use strict';
  const Q = window.Q; if (!Q || !Q.fx) return;
  const R = Math.random;
  const glow = (r, g, b) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), v = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(.16, `rgba(${r},${g},${b},.95)`); v.addColorStop(.48, `rgba(${r},${g},${b},.28)`); v.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = v; x.fillRect(0, 0, 64, 64); return c;
  };
  let SP = null;
  /* host の中に canvas を敷く。host が画面から消えたら自分で止まる。o.aurora=false で火の粉と光だけ */
  Q.fx.dream = (host, o = {}) => {
    if (!host) return;
    const cv = document.createElement('canvas'); cv.className = 'fxdream'; cv.setAttribute('aria-hidden', 'true'); host.prepend(cv);
    const x = cv.getContext('2d'); if (!x) return cv.remove();
    SP = SP || [glow(255, 196, 92), glow(255, 110, 150), glow(255, 92, 70), glow(178, 136, 255)];
    const low = (navigator.hardwareConcurrency || 4) <= 2 || innerWidth < 600, power = o.power || 1;
    let W = 0, H = 0, em = [], burst = [], last = performance.now(), next = 0;
    const ember = first => ({ x: R() * W, y: first ? R() * H : H + 20, v: 26 + R() * 90, sw: 12 + R() * 34, ph: R() * 6.28, z: R() < .08 ? 16 + R() * 18 : 3 + R() * 9, c: R() < .4 ? 0 : R() < .65 ? 1 : R() < .85 ? 2 : 3 });
    const size = () => {
      const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight; if (w === W && h === H) return;
      const d = Math.min(devicePixelRatio || 1, 1.5); W = w; H = h; cv.width = w * d; cv.height = h * d; x.setTransform(d, 0, 0, d, 0, 0);
      em = Array.from({ length: Math.round((low ? 46 : 100) * power) }, () => ember(true));
    };
    const AUR = [['255,70,120', .30, .78, .0042, .34], ['170,90,255', .30, .22, .0033, .25], ['255,150,70', .20, .92, .0058, .42]];
    const draw = (t, dt) => {
      x.clearRect(0, 0, W, H); x.globalCompositeOperation = 'lighter';
      // 下から立ちのぼる情熱の光（ゆっくり脈打つ）
      const beat = .5 + .5 * Math.sin(t * 1.7);
      let g = x.createRadialGradient(W / 2, H * 1.08, 0, W / 2, H * 1.08, Math.max(W, H) * .75);
      g.addColorStop(0, `rgba(255,80,110,${.34 + beat * .12})`); g.addColorStop(.45, 'rgba(190,50,160,.14)'); g.addColorStop(1, 'rgba(190,50,160,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      // 光の柱
      x.save(); x.translate(W / 2, H * 1.05);
      for (let i = 0; i < 7; i++) {
        x.save(); x.rotate((i - 3) * .27 + Math.sin(t * .23 + i * 1.9) * .09);
        const L = H * 1.2, a = .045 + .045 * Math.sin(t * .8 + i * 2.3);
        g = x.createLinearGradient(0, 0, 0, -L); g.addColorStop(0, `rgba(255,190,150,${Math.max(0, a) * 2})`); g.addColorStop(1, 'rgba(255,190,220,0)');
        x.fillStyle = g; x.beginPath(); x.moveTo(-6, 0); x.lineTo(-L * .07, -L); x.lineTo(L * .07, -L); x.lineTo(6, 0); x.fill(); x.restore();
      }
      x.restore();
      // 極光
      if (o.aurora !== false) AUR.forEach(([c, a, y, f, s], k) => {
        for (let i = 0; i <= W + 10; i += 10) {
          const yy = H * y + Math.sin(i * f + t * s * 2 + k * 2) * H * .07 + Math.sin(i * f * 2.7 - t * s) * H * .03, hh = H * (.2 + .06 * Math.sin(i * f * 3 + t));
          g = x.createLinearGradient(0, yy - hh, 0, yy + hh * .5); g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(.66, `rgba(${c},${a * (.6 + .4 * Math.sin(i * .013 + t * 1.3 + k))})`); g.addColorStop(1, `rgba(${c},0)`);
          x.fillStyle = g; x.fillRect(i, yy - hh, 10, hh * 1.5);
        }
      });
      // 火の粉
      em.forEach((e, i) => {
        e.y -= e.v * dt; if (e.y < -30) em[i] = e = ember(false);
        const px = e.x + Math.sin(t * .9 + e.ph) * e.sw, a = Math.min(1, .25 + e.y / H) * (.6 + .4 * Math.sin(t * 5 + e.ph * 7));
        x.globalAlpha = Math.max(0, a) * (e.z > 15 ? .5 : .95); x.drawImage(SP[e.c], px - e.z, e.y - e.z, e.z * 2, e.z * 2);
      });
      // ときどき、光がはじける
      if (t > next) { if (next) { const bx = W * (.1 + R() * .8), by = H * (.08 + R() * .4), c = R() * 4 | 0; for (let i = 0; i < (low ? 22 : 40); i++) { const a = R() * 6.28, v = 30 + R() * 130; burst.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0, m: 1 + R(), c }); } } next = t + 1.6 + R() * 2.2; }
      burst = burst.filter(b => { b.l += dt; if (b.l > b.m) return false; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= .96; b.vy = b.vy * .96 + 26 * dt; x.globalAlpha = 1 - b.l / b.m; x.drawImage(SP[b.c], b.x - 5, b.y - 5, 10, 10); return true; });
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    };
    size(); if (Q.reduced) return draw(2, 0);
    let seen = false, n = 0;
    const tick = now => {
      if (cv.isConnected) seen = true; else if (seen || n > 60) return;
      requestAnimationFrame(tick); if (++n % 30 === 0) size();
      const dt = Math.min(.05, (now - last) / 1000); last = now; draw(now / 1000, dt);
    };
    requestAnimationFrame(tick);
  };
})();
