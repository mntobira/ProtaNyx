/* ProtaNyx — 開幕の映像（約11秒・文字なし。画像や動画は使わず canvas で描く）
   静かな星の海に、ひとすじの光が落ちる → 細い波紋 → 灯りがのぼる → 星が細い線で結ばれる
   → 光の糸がひとつに集まり、静かに夜が明ける
   さわれば（キーでも）いつでも飛ばせる。title.js と boot.js より先に読み込む */
(function () {
  'use strict';
  const Q = window.Q; if (!Q || !Q.fx) return;
  const R = Math.random, TAU = Math.PI * 2;
  const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const ease = k => k * k * (3 - 2 * k);
  const out = k => 1 - Math.pow(1 - k, 3);
  const END = 11.4;

  const sprite = (r, g, b) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), v = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(.06, `rgba(${r},${g},${b},.8)`); v.addColorStop(.28, `rgba(${r},${g},${b},.14)`); v.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = v; x.fillRect(0, 0, 64, 64); return c;
  };

  let open = null;
  /* done は、終わった時と飛ばした時に1回だけ呼ぶ */
  Q.fx.opening = done => {
    if (open) return;
    const o = document.createElement('div'); open = o; o.className = 'op'; o.setAttribute('aria-hidden', 'true');
    o.innerHTML = '<canvas></canvas>';
    document.body.appendChild(o);
    const cv = o.querySelector('canvas'), x = cv.getContext('2d');
    let over = false, raf = 0, guard = 0;
    const off = () => { removeEventListener('pointerdown', skip, true); removeEventListener('keydown', skip, true); removeEventListener('resize', size); };
    const finish = quick => {
      if (over) return; over = true; off(); clearTimeout(guard); o.classList.add(quick ? 'skip' : 'end');
      if (done) done();
      setTimeout(() => { cancelAnimationFrame(raf); o.remove(); open = null; }, quick ? 650 : 1300);
    };
    const skip = e => {
      if (e && e.type === 'pointerdown') { const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 450); }
      finish(true);
    };
    if (!x) return finish(true);

    const low = (navigator.hardwareConcurrency || 4) <= 2 || innerWidth < 600;
    const SP = { w: sprite(214, 222, 255), p: sprite(246, 176, 206), g: sprite(255, 214, 160) };
    let W = 0, H = 0, hz = 0, fx = 0, fy = 0, stars = [], dust = [], glint = [], lamps = [], nodes = [], threads = [];
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2); W = o.clientWidth || innerWidth; H = o.clientHeight || innerHeight; hz = H * .68; fx = W / 2; fy = H * .4;
      cv.width = Math.round(W * d); cv.height = Math.round(H * d); x.setTransform(d, 0, 0, d, 0, 0);
      const area = Math.min(1.6, W * H / 700000);
      stars = Array.from({ length: Math.round(420 * area) + 160 }, () => ({ x: R() * W, y: R() * hz, r: .25 + Math.pow(R(), 5) * 1.1, born: R() * 3, ph: R() * TAU, s: .4 + R() * 1.4, warm: R() < .2 }));
      /* 天の川のような、斜めの細かい粒 */
      dust = Array.from({ length: Math.round(700 * area) + 300 }, () => { const u = R(), n = (R() + R() + R() - 1.5) * H * .11; return { x: u * W, y: hz * .72 - u * hz * .6 + n, a: .08 + R() * .28, born: 1 + R() * 3 }; });
      glint = Array.from({ length: low ? 130 : 260 }, () => ({ x: R() * W, d: Math.pow(R(), 1.7), ph: R() * TAU, s: .4 + R() * 1.1, l: 3 + R() * 18 }));
      lamps = Array.from({ length: low ? 26 : 48 }, () => ({ x: W * (.5 + (R() - .5) * (R() + .5)), born: 2.8 + R() * 4.6, v: 8 + R() * 22, ph: R() * TAU, z: R() }));
      nodes = [[.5, .68], [.32, .56], [.39, .45], [.27, .31], [.46, .34], [.6, .21], [.7, .28]].map(n => [n[0] * W, n[1] * H]);
      /* 一点へ集まる光の糸 */
      const far = Math.max(W, H);
      threads = Array.from({ length: low ? 90 : 160 }, (_, i) => { const a = i / (low ? 90 : 160) * TAU + R() * .2, d = far * (.34 + R() * .4), b = a + .9 + R() * .5;
        return { p0: [fx + Math.cos(a) * d, fy + Math.sin(a) * d], p1: [fx + Math.cos(b) * d * .55, fy + Math.sin(b) * d * .55], p2: [fx + Math.cos(b + 1.1) * d * .16, fy + Math.sin(b + 1.1) * d * .16], w: R() * 1.1, c: R() < .5 ? '222,228,255' : R() < .6 ? '248,190,214' : '255,220,172' }; });
    };
    const glow = (s, cx, cy, z, a) => { if (a <= 0) return; x.globalAlpha = Math.min(1, a); x.drawImage(SP[s], cx - z, cy - z, z * 2, z * 2); };
    const line = (color, a, w) => { x.globalAlpha = clamp(a); x.strokeStyle = color; x.lineWidth = w; };
    const flare = (cx, cy, len, a) => {
      if (a <= 0) return;
      [[1, 0], [0, 1]].forEach(([ux, uy]) => { const g = x.createLinearGradient(cx - ux * len, cy - uy * len, cx + ux * len, cy + uy * len); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,248,250,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); line(g, a, .7); x.beginPath(); x.moveTo(cx - ux * len, cy - uy * len); x.lineTo(cx + ux * len, cy + uy * len); x.stroke(); });
    };

    const sky = t => {
      const dawn = ease(span(t, 8.2, 11.2));
      x.globalAlpha = 1; let g = x.createLinearGradient(0, 0, 0, hz);
      g.addColorStop(0, '#03040D'); g.addColorStop(.6, `rgb(${9 + dawn * 22},${10 + dawn * 12},${30 + dawn * 30})`); g.addColorStop(1, `rgb(${18 + dawn * 112},${18 + dawn * 62},${48 + dawn * 56})`);
      x.fillStyle = g; x.fillRect(0, 0, W, hz + 1);
      g = x.createLinearGradient(0, hz, 0, H);
      g.addColorStop(0, `rgb(${14 + dawn * 62},${14 + dawn * 34},${40 + dawn * 36})`); g.addColorStop(.45, '#080A1E'); g.addColorStop(1, '#03040D');
      x.fillStyle = g; x.fillRect(0, hz, W, H - hz);
      if (dawn > 0) {
        g = x.createRadialGradient(fx, hz, 0, fx, hz, Math.max(W, H) * .6); g.addColorStop(0, `rgba(255,226,206,${.55 * dawn})`); g.addColorStop(.12, `rgba(246,178,180,${.26 * dawn})`); g.addColorStop(1, 'rgba(200,140,200,0)');
        x.fillStyle = g; x.fillRect(0, 0, W, hz);
      }
      return dawn;
    };
    const heaven = (t, dawn) => {
      const rise = t * 1.1;
      dust.forEach(s => { const a = s.a * span(t, s.born, s.born + 2.4) * (1 - dawn * .7); if (a <= 0 || s.y > hz - 3) return; x.globalAlpha = a; x.fillStyle = '#C9CFF5'; x.fillRect(s.x, s.y - rise * .4, .7, .7); });
      stars.forEach(s => {
        const a = span(t, s.born, s.born + 1.8) * (.3 + .7 * Math.sin(t * s.s + s.ph) ** 2) * (1 - dawn * .55), y = s.y - rise * s.r; if (a <= 0 || y > hz - 3) return;
        x.globalAlpha = a; x.fillStyle = s.warm ? '#FFD9E6' : '#F4F6FF'; x.beginPath(); x.arc(s.x, y, s.r, 0, TAU); x.fill();
        if (s.r > 1) glow('w', s.x, y, s.r * 9, a * .55);
      });
      /* ごく淡い極光。細い光の筋を並べる */
      const k = ease(span(t, 2.4, 5.5)) * (1 - dawn * .6); if (k <= 0) return;
      [['132,214,206', .19, .004], ['188,150,240', .26, .0031]].forEach(([c, y, f], n) => {
        for (let i = 0; i < W; i += 4) {
          const yy = H * y + Math.sin(i * f + t * .35 + n * 2) * H * .05 + Math.sin(i * f * 2.7 - t * .25) * H * .02, hh = H * (.07 + .05 * Math.sin(i * f * 5 + t * .5 + n));
          const a = .085 * k * (.35 + .65 * Math.sin(i * .045 + t * .7 + n * 3) ** 2);
          const g = x.createLinearGradient(0, yy - hh, 0, yy + hh * .3); g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(.8, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`);
          x.globalAlpha = 1; x.fillStyle = g; x.fillRect(i, yy - hh, 2.4, hh * 1.3);
        }
      });
    };
    const sea = (t, dawn) => {
      const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(220,214,255,0)'); g.addColorStop(.5, `rgba(255,232,236,${.22 + dawn * .5})`); g.addColorStop(1, 'rgba(220,214,255,0)');
      x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, hz, W, .8);
      const lit = ease(span(t, 2.3, 3.4));
      glint.forEach(q => {
        const y = hz + 3 + q.d * (H - hz), near = Math.max(0, 1 - Math.abs(q.x - fx) / (W * (.04 + q.d * .24)));
        x.globalAlpha = clamp((.05 + near * (lit * .42 + dawn * .4)) * Math.sin(t * q.s * 1.6 + q.ph) ** 2);
        const l = q.l * (.35 + q.d); x.fillStyle = near > .1 ? '#FFE1D6' : '#9AA0DC'; x.fillRect(q.x + Math.sin(t * q.s + q.ph) * 5 - l / 2, y, l, .7);
      });
    };
    /* ひとすじの光が落ちて、水面にふれる */
    const drop = t => {
      const k = span(t, .7, 2.5), at = q => H * .08 + (hz - H * .08) * q * q * (1.6 - .6 * q);
      if (t > .5 && t < 2.7) {
        const a = span(t, .5, 1.2) * (1 - span(t, 2.5, 2.7)), cy = at(k), top = at(Math.max(0, k - .3));
        const g = x.createLinearGradient(0, top, 0, cy); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,244,248,.95)');
        line(g, a, .9); x.beginPath(); x.moveTo(fx, top); x.lineTo(fx, cy); x.stroke();
        glow('w', fx, cy, 20, a); flare(fx, cy, 14 + Math.sin(t * 7) * 2, a * .8);
      }
      if (t < 2.5) return;
      const fade = 1 - span(t, 7.6, 8.6);
      glow('p', fx, hz, 26 + 60 * (1 - out(span(t, 2.5, 4))), fade * .8); glow('w', fx, hz, 9, fade);
      for (let i = 0; i < 9; i++) {
        const q = span(t, 2.5 + i * .27, 6 + i * .27); if (q <= 0 || q >= 1) continue;
        const r = out(q) * Math.max(W, 460) * .5; line(i % 3 === 2 ? '#FFD9B0' : '#DCD6FF', (1 - q) * (1 - q) * .7, .6);
        x.beginPath(); x.ellipse(fx, hz + 2, r, r * .11, 0, 0, TAU); x.stroke();
      }
    };
    /* 小さな灯りが、ゆっくりのぼる */
    const lights = t => {
      const fade = 1 - span(t, 9.2, 11) * .7;
      lamps.forEach(l => {
        const age = t - l.born; if (age <= 0) return;
        const y = hz + (H - hz) * .5 * l.z - age * l.v * (H / 700), px = l.x + Math.sin(t * .5 + l.ph) * 8, a = span(age, 0, 1.8) * fade * (.7 + .3 * Math.sin(t * 2.4 + l.ph)), r = .7 + l.z * 1.3;
        if (y < -10) return;
        glow('g', px, y, r * 8, a * .7); x.globalAlpha = clamp(a); x.fillStyle = '#FFF1DA'; x.beginPath(); x.arc(px, y, r, 0, TAU); x.fill();
        if (y < hz) { x.globalAlpha = clamp(a * .22); x.fillStyle = '#FFDDB0'; x.fillRect(px - r * 2, hz + (hz - y) * .18, r * 4, .7); }
      });
    };
    /* 星が、髪の毛ほどの線で結ばれる */
    const route = t => {
      const fade = 1 - ease(span(t, 7.4, 8.4)); if (t < 4.6 || fade <= 0) return;
      const n = nodes.length - 1, head = ease(span(t, 4.7, 7.2)) * n;
      for (let i = 0; i < n; i++) {
        const k = clamp(head - i); if (k <= 0) break;
        const a = nodes[i], b = nodes[i + 1], ex = a[0] + (b[0] - a[0]) * k, ey = a[1] + (b[1] - a[1]) * k;
        line('#E9DCFF', .55 * fade, .6); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(ex, ey); x.stroke();
        if (k < 1) glow('w', ex, ey, 11, fade);
      }
      nodes.forEach((p, i) => {
        if (!i || head < i - .04) return;
        const born = span(head, i - .04, i + .9);
        glow(i === n ? 'g' : 'p', p[0], p[1], 14, fade * .9); flare(p[0], p[1], 9 + (1 - born) * 16 + Math.sin(t * 2.6 + i) * 2, fade * .75);
        line('#FFE6D6', (1 - born) * fade * .7, .5); x.beginPath(); x.arc(p[0], p[1], 3 + born * 26, 0, TAU); x.stroke();
      });
    };
    /* 水平線の遠くを、小さな舟影が進む */
    const boat = (t, dawn) => {
      const a = span(t, 5.2, 7); if (a <= 0) return;
      const px = W * (.14 + .22 * span(t, 5.2, END)), y = hz - 1 + Math.sin(t * 1.4) * .6;
      x.globalAlpha = a; x.fillStyle = '#05061A'; x.beginPath(); x.moveTo(px - 9, y - 2); x.quadraticCurveTo(px, y + 3, px + 10, y - 2); x.fill();
      x.beginPath(); x.moveTo(px + 1, y - 19); x.quadraticCurveTo(px + 10, y - 11, px + 8, y - 3); x.lineTo(px + 1, y - 3); x.fill();
      line('#FFE6E0', a * (.45 + dawn * .4), .6); x.beginPath(); x.moveTo(px + 1, y - 19); x.quadraticCurveTo(px + 10, y - 11, px + 8, y - 3); x.moveTo(px, y - 22); x.lineTo(px, y - 2); x.stroke();
      glow('g', px, y - 22, 6, a);
    };
    /* 光の糸が集まって、ひとつの星になる */
    const silk = t => {
      if (t < 6.8) return;
      const bez = (h, u) => { const v = 1 - u; return [0, 1].map(j => v * v * v * h.p0[j] + 3 * v * v * u * h.p1[j] + 3 * v * u * u * h.p2[j] + u * u * u * (j ? fy : fx)); };
      threads.forEach(h => {
        const k = span(t, 6.8 + h.w, 8.9 + h.w); if (k <= 0 || k >= 1) return;
        const head = ease(clamp(k * 1.3)), tail = ease(clamp(k * 1.3 - .3)); if (head - tail < .002) return;
        let prev = bez(h, tail);
        for (let i = 1; i <= 14; i++) { const p = bez(h, tail + (head - tail) * i / 14); line(`rgb(${h.c})`, i / 14 * .55, .6); x.beginPath(); x.moveTo(prev[0], prev[1]); x.lineTo(p[0], p[1]); x.stroke(); prev = p; }
        glow('w', prev[0], prev[1], 4, .8);
      });
      const born = ease(span(t, 7.8, 9.8));
      if (born > 0) {
        const breathe = 1 + Math.sin(t * 2) * .05;
        glow('p', fx, fy, 90 * born * breathe, born * .55); glow('w', fx, fy, 26 * born, born);
        flare(fx, fy, Math.min(W, H) * .2 * born * breathe, born * .9);
        for (let i = 0; i < 3; i++) { const q = span(t, 9.1 + i * .35, 11.3 + i * .35); if (q <= 0 || q >= 1) continue; line('#FFEDF2', (1 - q) * .55, .5); x.beginPath(); x.arc(fx, fy, out(q) * Math.min(W, H) * (.22 + i * .12), 0, TAU); x.stroke(); }
      }
    };

    let t = 0, last = 0;
    const frame = now => {
      raf = requestAnimationFrame(frame);
      t += last ? Math.min(.1, (now - last) / 1000) : 0; last = now;
      x.globalCompositeOperation = 'source-over';
      const dawn = sky(t);
      x.globalCompositeOperation = 'lighter';
      heaven(t, dawn); sea(t, dawn); drop(t); lights(t); route(t); silk(t);
      x.globalCompositeOperation = 'source-over';
      boat(t, dawn);
      x.globalAlpha = 1;
      if (t >= END) finish(false);
    };

    addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true); addEventListener('resize', size);
    size();
    raf = requestAnimationFrame(frame);
    guard = setTimeout(() => finish(false), 40000);
  };
})();
