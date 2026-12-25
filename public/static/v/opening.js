/* ProtaNyx — 開幕の映像（約14秒・画像や動画は使わず canvas で描く）
   一、まだ地図のない夜に、ひとつの星が落ちる
   二、海に波紋がひろがり、天灯がのぼる
   三、星がつながって航路になり、船が進む
   四、星くずが集まって ProtaNyx になり、夜が明ける
   さわれば（キーでも）いつでも飛ばせる。title.js と boot.js より先に読み込む */
(function () {
  'use strict';
  const Q = window.Q; if (!Q || !Q.fx) return;
  const R = Math.random, TAU = Math.PI * 2;
  const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const ease = k => k * k * (3 - 2 * k);
  const out = k => 1 - Math.pow(1 - k, 3);
  const END = 14.6;
  const LINES = [[0.7, 3.5, 'まだ、地図のない夜。'], [3.8, 6.6, 'それでも胸の奥に、灯りがひとつ。'], [6.9, 9.6, '一歩ずつ、星をつないでいこう。']];

  const sprite = (r, g, b) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), v = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(.14, `rgba(${r},${g},${b},.95)`); v.addColorStop(.45, `rgba(${r},${g},${b},.26)`); v.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = v; x.fillRect(0, 0, 64, 64); return c;
  };

  let open = null;
  /* done は、終わった時と飛ばした時に1回だけ呼ぶ */
  Q.fx.opening = done => {
    if (open) return;
    const o = document.createElement('div'); open = o; o.className = 'op'; o.setAttribute('role', 'presentation');
    o.innerHTML = '<canvas aria-hidden="true"></canvas>' + LINES.map(l => '<p class="op-line">' + [...l[2]].map((ch, i) => '<span style="--i:' + i + '">' + ch + '</span>').join('') + '</p>').join('') +
      '<p class="op-sub">目標から、今週の一歩まで。</p><small class="op-tap">タップで進む</small>';
    document.body.appendChild(o);
    const cv = o.querySelector('canvas'), x = cv.getContext('2d'), lines = [...o.querySelectorAll('.op-line')], sub = o.querySelector('.op-sub');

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
    const SP = { w: sprite(226, 226, 255), p: sprite(255, 130, 176), g: sprite(255, 196, 96), v: sprite(170, 130, 255) };
    let W = 0, H = 0, hz = 0, stars = [], glint = [], lamps = [], nodes = [], parts = [], word = null, flashed = false;

    /* 名前の形を点にする（星くずが集まる行き先） */
    const makeWord = () => {
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H;
      let fs = Math.min(150, W * .22); const font = () => `700 ${fs}px "Cormorant Garamond", "Shippori Mincho B1", serif`;
      g.font = font(); const w = g.measureText('ProtaNyx').width; if (w > W * .86) fs *= W * .86 / w;
      g.font = font(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('ProtaNyx', W / 2, H * .4);
      const step = Math.max(3, Math.round(fs / 30)), y0 = Math.max(0, Math.floor(H * .4 - fs)), h = Math.ceil(fs * 2), data = g.getImageData(0, y0, W, h).data, pts = [];
      for (let j = 0; j < h; j += step) for (let i = 0; i < W; i += step) if (data[(j * W + i) * 4 + 3] > 140) pts.push([i, j + y0]);
      const max = low ? 700 : 1400; while (pts.length > max) pts.splice(R() * pts.length | 0, 1);
      parts = pts.map(p => { const a = R() * TAU, d = Math.max(W, H) * (.2 + R() * .55); return { tx: p[0], ty: p[1], sx: W / 2 + Math.cos(a) * d, sy: H * .4 + Math.sin(a) * d * .8, w: R() * .7, sw: (R() - .5) * 260, c: p[0] < W * .38 ? 'g' : p[0] < W * .66 ? 'p' : 'v', ph: R() * TAU }; });
      word = { fs, width: g.measureText('ProtaNyx').width };
    };
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, low ? 1.5 : 2); W = o.clientWidth || innerWidth; H = o.clientHeight || innerHeight; hz = H * .66;
      cv.width = Math.round(W * d); cv.height = Math.round(H * d); x.setTransform(d, 0, 0, d, 0, 0);
      stars = Array.from({ length: low ? 150 : 300 }, () => ({ x: R() * 2 - 1, y: R() * 2 - 1, r: .3 + Math.pow(R(), 3) * 1.8, born: R() * 3.2, ph: R() * TAU, s: .7 + R() * 2.4, pink: R() < .18 }));
      glint = Array.from({ length: low ? 70 : 150 }, () => ({ x: R() * W, d: Math.pow(R(), 1.5), ph: R() * TAU, s: .5 + R() * 1.6, l: 6 + R() * 30 }));
      lamps = Array.from({ length: low ? 16 : 34 }, () => ({ x: R() * W, born: 3.5 + R() * 5.5, v: 14 + R() * 34, ph: R() * TAU, z: .4 + R() }));
      nodes = [[.5, .66], [.22, .55], [.34, .37], [.19, .2], [.47, .27], [.66, .13], [.8, .31]].map(n => [n[0] * W, n[1] * H]);
      if (word || t > 8) makeWord();
    };

    const glow = (s, cx, cy, z, a) => { if (a <= 0) return; x.globalAlpha = Math.min(1, a); x.drawImage(SP[s], cx - z, cy - z, z * 2, z * 2); };

    const sky = t => {
      const dawn = ease(span(t, 10.6, 14));
      const g = x.createLinearGradient(0, 0, 0, hz);
      g.addColorStop(0, '#02030C'); g.addColorStop(.55, `rgb(${10 + dawn * 24},${9 + dawn * 6},${34 + dawn * 30})`);
      g.addColorStop(1, `rgb(${24 + dawn * 180},${14 + dawn * 66},${58 + dawn * 46})`);
      x.fillStyle = g; x.fillRect(0, 0, W, hz + 1);
      const s = x.createLinearGradient(0, hz, 0, H);
      s.addColorStop(0, `rgb(${18 + dawn * 100},${12 + dawn * 34},${48 + dawn * 38})`); s.addColorStop(.35, '#0A0A28'); s.addColorStop(1, '#02030C');
      x.fillStyle = s; x.fillRect(0, hz, W, H - hz);
      return dawn;
    };
    const starfield = (t, dawn) => {
      const push = 1 + t * .016, warp = Math.sin(span(t, 9.3, 11.2) * Math.PI), m = Math.max(W, H) * .62;
      stars.forEach(s => {
        const sx = W / 2 + s.x * m * push, sy = H * .34 + s.y * m * .62 * push; if (sy > hz - 4 || sy < -10 || sx < -10 || sx > W + 10) return;
        const a = span(t, s.born, s.born + 1.2) * (.45 + .55 * Math.sin(t * s.s + s.ph) ** 2) * (1 - dawn * .45); if (a <= 0) return;
        x.globalAlpha = a; x.fillStyle = s.pink ? '#FFC2DA' : '#FFFFFF';
        if (warp > .05) { x.strokeStyle = x.fillStyle; x.lineWidth = s.r; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + (sx - W / 2) * warp * .09, sy + (sy - H * .4) * warp * .09); x.stroke(); }
        x.beginPath(); x.arc(sx, sy, s.r, 0, TAU); x.fill();
        if (s.r > 1.35) glow('w', sx, sy, s.r * 7, a * .5);
      });
    };
    const aurora = (t, dawn) => {
      const k = ease(span(t, 3, 6)) * (1 - dawn * .5); if (k <= 0) return;
      [['95,224,190', .13, .16, .006], ['170,100,255', .2, .25, .0042], ['255,90,150', .15, .34, .0051]].forEach(([c, a, y, f], n) => {
        const step = low ? 9 : 7;
        for (let i = 0; i < W; i += step) {
          const yy = H * y + Math.sin(i * f + t * .7 + n * 2) * H * .055 + Math.sin(i * f * 2.6 - t * .5) * H * .025, hh = H * (.14 + .07 * Math.sin(i * f * 4 + t * .9 + n));
          const g = x.createLinearGradient(0, yy - hh, 0, yy + hh * .35); g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(.75, `rgba(${c},${a * k * (.6 + .4 * Math.sin(i * .021 + t * 1.6 + n))})`); g.addColorStop(1, `rgba(${c},0)`);
          x.globalAlpha = 1; x.fillStyle = g; x.fillRect(i, yy - hh, step, hh * 1.35);
        }
      });
    };
    /* 夜明け：水平線からのぼる光と光の筋 */
    const sunrise = (t, dawn) => {
      if (dawn <= 0) return;
      const r = Math.max(W, H) * (.25 + dawn * .55), g = x.createRadialGradient(W / 2, hz, 0, W / 2, hz, r);
      g.addColorStop(0, `rgba(255,236,200,${.9 * dawn})`); g.addColorStop(.1, `rgba(255,170,120,${.55 * dawn})`); g.addColorStop(.4, `rgba(255,90,140,${.2 * dawn})`); g.addColorStop(1, 'rgba(255,90,140,0)');
      x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, 0, W, hz);
      x.save(); x.translate(W / 2, hz);
      for (let i = 0; i < 13; i++) {
        x.save(); x.rotate((i - 6) * .24 + Math.sin(t * .4 + i) * .05); const L = hz * 1.1, a = dawn * (.05 + .05 * Math.sin(t * 1.4 + i * 2.1));
        const q = x.createLinearGradient(0, 0, 0, -L); q.addColorStop(0, `rgba(255,220,180,${Math.max(0, a) * 2.4})`); q.addColorStop(1, 'rgba(255,200,220,0)');
        x.fillStyle = q; x.beginPath(); x.moveTo(-3, 0); x.lineTo(-L * .045, -L); x.lineTo(L * .045, -L); x.lineTo(3, 0); x.fill(); x.restore();
      }
      x.restore();
    };
    const sea = (t, dawn) => {
      const light = ease(span(t, 2.9, 3.6));
      x.globalAlpha = 1; const h = x.createLinearGradient(0, 0, W, 0); h.addColorStop(0, 'rgba(255,170,200,0)'); h.addColorStop(.5, `rgba(255,214,222,${.18 + light * .4 + dawn * .4})`); h.addColorStop(1, 'rgba(255,170,200,0)');
      x.fillStyle = h; x.fillRect(0, hz - 1, W, 2);
      glint.forEach(q => {
        const y = hz + 4 + q.d * (H - hz), near = Math.max(0, 1 - Math.abs(q.x - W / 2) / (W * (.08 + q.d * .34)));
        const a = (.08 + .1 * light + near * (light * .6 + dawn * .5)) * (.35 + .65 * Math.sin(t * q.s * 2 + q.ph) ** 2);
        const l = q.l * (.4 + q.d), dx = Math.sin(t * q.s + q.ph) * 9;
        x.globalAlpha = Math.min(1, a); x.fillStyle = near > .15 ? (dawn > .4 ? '#FFD9A8' : '#FFC4DA') : '#8D8BE0'; x.fillRect(q.x + dx - l / 2, y, l, 1 + q.d * 1.4);
      });
    };
    /* ひとつの星が落ちて、海にふれる */
    const drop = t => {
      const k = span(t, 1, 3);
      const cx = W / 2 + Math.sin(k * 3.4) * W * .05 * (1 - k), cy = H * .06 + (hz - H * .06) * k * k;
      if (t > .8 && t < 3) {
        const a = span(t, .8, 1.5);
        for (let i = 1; i < 26; i++) { const q = Math.max(0, k - i * .012); glow(i % 3 ? 'p' : 'g', W / 2 + Math.sin(q * 3.4) * W * .05 * (1 - q), H * .06 + (hz - H * .06) * q * q, 11 - i * .34, a * (1 - i / 26)); }
        glow('w', cx, cy, 34 + Math.sin(t * 9) * 4, a);
      }
      if (t >= 3) {
        const a = 1 - span(t, 9.4, 10.6), pulse = 1 + Math.sin(t * 2.4) * .12;
        glow('p', W / 2, hz, (60 + 160 * (1 - out(span(t, 3, 4.4)))) * pulse, a); glow('w', W / 2, hz, 22 * pulse, a);
        x.lineWidth = 1.4;
        for (let i = 0; i < 7; i++) {
          const q = span(t, 3 + i * .34, 6.2 + i * .34); if (q <= 0 || q >= 1) continue;
          const r = out(q) * Math.max(W, 520) * .62; x.globalAlpha = (1 - q) * .75; x.strokeStyle = i % 2 ? '#FFD089' : '#FF9CC4';
          x.beginPath(); x.ellipse(W / 2, hz + 3, r, r * .13, 0, 0, TAU); x.stroke();
        }
      }
    };
    const lanterns = t => {
      const fade = 1 - span(t, 12.4, 14.4) * .6;
      lamps.forEach(l => {
        const age = t - l.born; if (age <= 0) return;
        const y = H * (.99 - l.z * .12) - age * l.v * (H / 700), px = l.x + Math.sin(t * .7 + l.ph) * 14, a = span(age, 0, 1.4) * fade * (.75 + .25 * Math.sin(t * 6 + l.ph)), w = 4 + l.z * 5;
        if (y < -30) return;
        glow('g', px, y, w * 4.2, a * .75);
        x.globalAlpha = a; x.fillStyle = '#FFE3AE'; x.beginPath(); x.moveTo(px - w * .55, y - w * .8); x.quadraticCurveTo(px, y - w * 1.25, px + w * .55, y - w * .8); x.lineTo(px + w * .4, y + w * .7); x.lineTo(px - w * .4, y + w * .7); x.fill();
        if (y < hz) glow('g', px, hz + (hz - y) * .22, w * 1.6, a * .3);
      });
    };
    /* 星がつながって航路になる */
    const route = t => {
      const fade = 1 - ease(span(t, 9.4, 10.4)); if (t < 6.2 || fade <= 0) return;
      const n = nodes.length - 1, head = ease(span(t, 6.3, 9.1)) * n;
      x.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const k = clamp(head - i); if (k <= 0) break;
        const a = nodes[i], b = nodes[i + 1], ex = a[0] + (b[0] - a[0]) * k, ey = a[1] + (b[1] - a[1]) * k;
        x.globalAlpha = .22 * fade; x.strokeStyle = '#FF7FAE'; x.lineWidth = 7; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(ex, ey); x.stroke();
        x.globalAlpha = .9 * fade; x.strokeStyle = '#FFE8F1'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(ex, ey); x.stroke();
        if (k < 1) glow('w', ex, ey, 20, fade);
      }
      nodes.forEach((p, i) => {
        if (!i || head < i - .04) return;
        const born = span(head, i - .04, i + .8), tw = 1 + Math.sin(t * 4 + i) * .15, big = i === n;
        glow(big ? 'g' : 'p', p[0], p[1], (big ? 54 : 30) * tw * (1 + (1 - born) * 1.2), fade);
        x.globalAlpha = (1 - born) * fade; x.strokeStyle = '#FFE0A0'; x.lineWidth = 1.2; x.beginPath(); x.arc(p[0], p[1], 6 + born * 46, 0, TAU); x.stroke();
        const L = (big ? 24 : 12) * tw; x.globalAlpha = .85 * fade; x.strokeStyle = '#FFFFFF'; x.lineWidth = 1; x.beginPath(); x.moveTo(p[0] - L, p[1]); x.lineTo(p[0] + L, p[1]); x.moveTo(p[0], p[1] - L); x.lineTo(p[0], p[1] + L); x.stroke();
      });
    };
    /* 水平線を進む船 */
    const ship = (t, dawn) => {
      if (t < 6.4) return;
      const k = span(t, 6.4, 14.6), px = W * (.04 + .56 * out(k)), s = Math.min(1.5, Math.max(.8, W / 800)), bob = Math.sin(t * 2.1) * 2;
      x.save(); x.translate(px, hz + 2 + bob); x.scale(s, s); x.rotate(Math.sin(t * 1.6) * .025);
      const a = span(t, 6.4, 7.6);
      glow('g', 0, -22, 52, a * (.35 + dawn * .2));
      x.globalAlpha = a; x.fillStyle = '#0B0720'; x.strokeStyle = 'rgba(255,214,190,.95)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(-28, -6); x.lineTo(30, -6); x.quadraticCurveTo(22, 6, 6, 6); x.lineTo(-14, 6); x.quadraticCurveTo(-24, 4, -28, -6); x.fill(); x.stroke();
      x.fillStyle = '#FFE9F0'; x.beginPath(); x.moveTo(2, -52); x.quadraticCurveTo(30, -34, 24, -10); x.lineTo(2, -10); x.closePath(); x.fill();
      x.fillStyle = '#FFB3CD'; x.beginPath(); x.moveTo(-2, -42); x.quadraticCurveTo(-18, -26, -22, -10); x.lineTo(-2, -10); x.closePath(); x.fill();
      x.strokeStyle = '#FFD089'; x.beginPath(); x.moveTo(0, -56); x.lineTo(0, -6); x.stroke();
      x.restore();
      for (let i = 1; i < 14; i++) { x.globalAlpha = a * (1 - i / 14) * .6; x.fillStyle = '#FFD6E6'; x.fillRect(px - 30 * s - i * 11, hz + 9 + Math.sin(t * 5 - i) * 2, 10, 1.2); }
    };
    /* 星くずが名前になる */
    const name = t => {
      if (t < 9.3) return;
      if (!word) makeWord();
      const solid = ease(span(t, 11.5, 12.3));
      x.globalCompositeOperation = 'lighter';
      parts.forEach(p => {
        const k = ease(span(t, 9.4 + p.w, 10.9 + p.w)), bend = Math.sin(k * Math.PI) * p.sw;
        const px = p.sx + (p.tx - p.sx) * k + bend * .5 + Math.sin(t * 2 + p.ph) * (1 - solid) * 1.2, py = p.sy + (p.ty - p.sy) * k - bend * .35;
        glow(p.c, px, py, 4.6 - k * 1.2, span(t, 9.3 + p.w, 9.9 + p.w) * (1 - solid * .72) * (.75 + .25 * Math.sin(t * 7 + p.ph)));
      });
      x.globalCompositeOperation = 'source-over';
      if (solid > 0) {
        const fs = word.fs, w = word.width, shift = ((t - 11.5) * .28) % 1;
        x.save(); x.font = `700 ${fs}px "Cormorant Garamond", "Shippori Mincho B1", serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
        const g = x.createLinearGradient(W / 2 - w / 2 - w * shift, 0, W / 2 + w * 1.5 - w * shift, 0);
        ['#FFFFFF', '#FFE29A', '#FF86A8', '#FFFFFF', '#C9A2FF', '#FFFFFF', '#FFE29A', '#FF86A8', '#FFFFFF'].forEach((c, i) => g.addColorStop(i / 8, c));
        x.globalAlpha = solid; x.shadowColor = 'rgba(255,80,140,.95)'; x.shadowBlur = 34; x.fillStyle = g; x.fillText('ProtaNyx', W / 2, H * .4);
        x.shadowColor = 'rgba(30,6,50,.8)'; x.shadowBlur = 12; x.fillText('ProtaNyx', W / 2, H * .4); x.restore();
      }
      const f = t - 11.5;
      if (f > 0 && f < 1.6) {
        x.globalCompositeOperation = 'lighter';
        x.globalAlpha = 1; const a = Math.max(0, 1 - f / 1.1); const g = x.createRadialGradient(W / 2, H * .4, 0, W / 2, H * .4, Math.max(W, H) * .7);
        g.addColorStop(0, `rgba(255,240,230,${.7 * a})`); g.addColorStop(.3, `rgba(255,130,170,${.28 * a})`); g.addColorStop(1, 'rgba(255,130,170,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
        x.globalAlpha = Math.max(0, 1 - f / 1.6); x.strokeStyle = '#FFE3EE'; x.lineWidth = 1.6; x.beginPath(); x.arc(W / 2, H * .4, out(f / 1.6) * Math.max(W, H) * .65, 0, TAU); x.stroke();
        glow('w', W / 2, H * .4, word.width * .75, a * .35);
        x.globalCompositeOperation = 'source-over';
      }
    };

    let t = 0, last = 0, shown = -1;
    const words = () => {
      const i = LINES.findIndex(l => t >= l[0] && t < l[1]);
      if (i !== shown) { if (shown >= 0) lines[shown].classList.replace('on', 'off'); if (i >= 0) lines[i].classList.add('on'); shown = i; }
      if (t >= 12.1) sub.classList.add('on');
      if (t >= 2) o.classList.add('hint');
      if (t >= 11.5 && !flashed) { flashed = true; o.classList.add('dawn'); }
    };
    const frame = now => {
      raf = requestAnimationFrame(frame);
      t += last ? Math.min(.1, (now - last) / 1000) : 0; last = now;
      words();
      x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
      const dawn = sky(t);
      x.globalCompositeOperation = 'lighter';
      aurora(t, dawn); starfield(t, dawn); sunrise(t, dawn);
      x.globalCompositeOperation = 'source-over';
      sea(t, dawn);
      x.globalCompositeOperation = 'lighter';
      drop(t); lanterns(t); route(t);
      x.globalCompositeOperation = 'source-over';
      ship(t, dawn); name(t);
      x.globalAlpha = 1;
      if (t >= END) finish(false);
    };

    addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true); addEventListener('resize', size);
    size();
    const go = () => { if (!over && !raf) raf = requestAnimationFrame(frame); };
    if (document.fonts && document.fonts.load) document.fonts.load('700 80px "Cormorant Garamond"', 'ProtaNyx').then(go, go);
    setTimeout(go, 900);
    guard = setTimeout(() => finish(false), 40000);
  };
})();
