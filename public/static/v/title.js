/* ProtaNyx — タイトル画面の演出：幕開け・夜空・極光・ほたる・流れ星・指先の光・文字の光。app-fx.js のあと、boot.js の前に読み込む */
(function () {
  'use strict';
  if (!window.App || !App.welcome || !window.Q) return;
  const orig = App.welcome; let opened = false, scene = null;
  const R = Math.random;

  const sprite = (r, g, b) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, `rgba(${r},${g},${b},.9)`); gr.addColorStop(.5, `rgba(${r},${g},${b},.24)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return c;
  };

  /* ---- 夜空：星・極光・ほたる・流れ星・指先の光 ---- */
  const stop = () => {
    if (!scene) return; const S = scene; scene = null; cancelAnimationFrame(S.raf);
    removeEventListener('resize', S.size); removeEventListener('pointermove', S.move); removeEventListener('pointerdown', S.down); S.cv.remove();
  };
  const start = () => {
    if (scene) return;
    const cv = document.createElement('canvas'); cv.className = 't-cv'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv);
    const ctx = cv.getContext('2d'); if (!ctx) { cv.remove(); return; }
    const S = scene = { cv, raf: 0 };
    const low = (navigator.hardwareConcurrency || 4) <= 2 || innerWidth < 600;
    const sp = { pk: sprite(255, 160, 200), gd: sprite(255, 214, 120), wh: sprite(235, 230, 255) };
    let W = 0, H = 0, px = 0, py = 0, tx = 0, ty = 0, stars = [], flies = [], met = [], dust = [], last = performance.now(), nextM = last + 2600 + R() * 2200, fr = 0, lastSp = 0;
    const rib = [
      { y: .12, amp: 42, f: .0055, s: .30, c: '255,141,183', a: .16, h: .32 },
      { y: .27, amp: 58, f: .0038, s: .21, c: '138,99,210', a: .2, h: .36 },
      { y: .05, amp: 30, f: .009, s: .46, c: '95,214,166', a: .09, h: .22 },
    ];
    const size = S.size = () => {
      const dpr = Math.min(devicePixelRatio || 1, low ? 1.5 : 2); W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(150, Math.max(55, W * H / 9000)) * (low ? .6 : 1));
      stars = []; for (let i = 0; i < n; i++) stars.push({ x: R() * W, y: R() * H, r: .4 + R() * 1.3, d: .15 + R() * .85, ph: R() * 6.28, s: .6 + R() * 1.8, p: R() < .2 });
      flies = []; for (let i = 0; i < (low ? 14 : 28); i++) flies.push({ x: R() * W, y: R() * H, v: 6 + R() * 14, ph: R() * 6.28, s: 10 + R() * 22, g: R() < .45, z: 10 + R() * 14 });
    };
    size();
    const add = (x, y, n) => {
      for (let i = 0; i < n; i++) { const a = R() * 6.28, v = n > 3 ? 30 + R() * 90 : 8 + R() * 24; dust.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 12, l: 0, m: .8 + R() * .9, s: 12 + R() * 18, g: R() < .4 }); }
      if (dust.length > 140) dust.splice(0, dust.length - 140);
    };
    S.move = e => { tx = e.clientX / W - .5; ty = e.clientY / H - .5; const n = performance.now(); if ((e.pointerType === 'mouse' || e.buttons) && n - lastSp > 28) { lastSp = n; add(e.clientX, e.clientY, 1); } };
    S.down = e => add(e.clientX, e.clientY, 10);

    const draw = (t, dt) => {
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      rib.forEach(r => {
        const y0 = r.y * H, hh = r.h * H; ctx.beginPath();
        for (let x = 0; x <= W + 30; x += 30) { const y = y0 + Math.sin(x * r.f + t * r.s) * r.amp + Math.sin(x * r.f * 2.3 - t * r.s * 1.4) * r.amp * .4; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.lineTo(W + 30, y0 + hh); ctx.lineTo(0, y0 + hh); ctx.closePath();
        const g = ctx.createLinearGradient(0, y0 - r.amp, 0, y0 + hh); g.addColorStop(0, `rgba(${r.c},0)`); g.addColorStop(.25, `rgba(${r.c},${r.a * (.75 + .25 * Math.sin(t * .5 + r.y * 9))})`); g.addColorStop(1, `rgba(${r.c},0)`);
        ctx.fillStyle = g; ctx.fill();
      });
      stars.forEach(s => {
        const a = .25 + .75 * (.5 + .5 * Math.sin(t * s.s + s.ph)), x = s.x + px * s.d * 26, y = s.y + py * s.d * 18;
        ctx.globalAlpha = a; ctx.fillStyle = s.p ? '#FFC9DE' : '#FFFFFF'; ctx.beginPath(); ctx.arc(x, y, s.r, 0, 6.283); ctx.fill();
        if (s.r > 1.25) { ctx.globalAlpha = a * .5; const z = s.r * 11; ctx.drawImage(sp.wh, x - z / 2, y - z / 2, z, z); }
      });
      flies.forEach(f => {
        f.y -= f.v * dt; if (f.y < -30) { f.y = H + 30; f.x = R() * W; }
        const x = f.x + Math.sin(t * .6 + f.ph) * f.s + px * 30, a = .35 + .65 * (.5 + .5 * Math.sin(t * 1.3 + f.ph * 3));
        ctx.globalAlpha = a; ctx.drawImage(f.g ? sp.gd : sp.pk, x - f.z, f.y - f.z, f.z * 2, f.z * 2);
      });
      if (t * 1000 > nextM) { const v = 520 + R() * 260; met.push({ x: W * (.35 + R() * .65), y: -20, vx: -.53 * v, vy: .85 * v }); nextM = t * 1000 + 3800 + R() * 4600; }
      met = met.filter(m => { m.x += m.vx * dt; m.y += m.vy * dt; if (m.y > H + 80 || m.x < -120) return false;
        const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * .16, m.y - m.vy * .16); g.addColorStop(0, 'rgba(255,240,246,.95)'); g.addColorStop(1, 'rgba(255,200,226,0)');
        ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * .16, m.y - m.vy * .16); ctx.stroke();
        ctx.drawImage(sp.wh, m.x - 9, m.y - 9, 18, 18); return true; });
      dust = dust.filter(d => { d.l += dt; if (d.l > d.m) return false; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= .97; d.vy = d.vy * .97 + 14 * dt;
        const k = 1 - d.l / d.m, z = d.s * (.5 + k * .6); ctx.globalAlpha = k * .9; ctx.drawImage(d.g ? sp.gd : sp.pk, d.x - z / 2, d.y - z / 2, z, z); return true; });
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    };
    if (Q.reduced) { draw(0, 0); return; }
    addEventListener('resize', size); addEventListener('pointermove', S.move, { passive: true }); addEventListener('pointerdown', S.down, { passive: true });
    const tick = now => {
      S.raf = requestAnimationFrame(tick);
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      if (++fr % 90 === 0 && !document.querySelector('.welcome-wrap')) { stop(); return; }
      px += (tx - px) * .05; py += (ty - py) * .05; draw(now / 1000, dt);
    };
    S.raf = requestAnimationFrame(tick);
  };

  /* ---- 一文字ずつ、ぼやけた光から浮かび上がる ---- */
  const split = el => {
    if (!el || el.classList.contains('chs')) return;
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, '')); el.classList.add('chs'); let i = 0;
    const walk = n => [...n.childNodes].forEach(c => {
      if (c.nodeType === 3) {
        const f = document.createDocumentFragment();
        [...c.textContent].forEach(ch => { if (/\s/.test(ch)) { f.appendChild(document.createTextNode(ch)); return; } const s = document.createElement('span'); s.className = 'ch'; s.setAttribute('aria-hidden', 'true'); s.style.setProperty('--i', i++); s.textContent = ch; f.appendChild(s); });
        c.replaceWith(f);
      } else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c);
    });
    walk(el);
  };

  /* ---- 幕開け：ひとつの光 → 輪 → 名前 → 言葉。さわれば飛ばせる ---- */
  const opening = wrap => {
    wrap.classList.add('t-seq');
    const o = document.createElement('div'); o.className = 't-open'; o.setAttribute('aria-hidden', 'true');
    o.innerHTML = '<div class="t-in"><i class="t-dot"></i><i class="t-ring"></i><i class="t-ring b"></i><i class="t-ring c"></i><p class="t-logo">ProtaNyx</p><p class="t-sub">目標から、今週の一歩まで。</p></div>';
    document.body.appendChild(o);
    let done = false; const timers = [];
    const off = () => { removeEventListener('pointerdown', skip, true); removeEventListener('keydown', skip, true); };
    const skip = e => { if (done) return; done = true; off(); if (e && e.type === 'pointerdown') { const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 450); } timers.forEach(clearTimeout); o.classList.add('skip'); wrap.classList.add('t-skip'); setTimeout(() => o.remove(), 700); Q.fx && Q.fx.lanterns(3); };
    addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true);
    timers.push(setTimeout(() => { if (Q.fx) Q.fx.flash(innerWidth / 2, innerHeight * .46); }, 2300));
    timers.push(setTimeout(() => { if (Q.fx) Q.fx.lanterns(5); }, 2900));
    timers.push(setTimeout(() => { done = true; off(); o.remove(); }, 4500));
  };

  const enhance = () => {
    const wrap = document.querySelector('.welcome-wrap'); if (!wrap) return;
    const again = opened; if (again) wrap.classList.add('t-again');
    split(wrap.querySelector('.welcome .h1')); split(wrap.querySelector('.art-t'));
    start();
    if (!opened) { opened = true; let seen = false; try { seen = !!sessionStorage.getItem('qtitle'); sessionStorage.setItem('qtitle', '1'); } catch (e) {} if (!Q.reduced && !seen) opening(wrap); else wrap.classList.add('t-again'); }
  };
  App.welcome = function () { const r = orig.apply(this, arguments); try { enhance(); } catch (e) { if (window.console) console.error(e); } return r; };

  /* ---- 入口を押すと、光が広がって天灯がのぼる（画面が替わっても続く） ---- */
  document.addEventListener('click', e => {
    if (Q.reduced || !e.target.closest || !document.querySelector('.welcome-wrap')) return;
    const b = e.target.closest('.tcard,#w-f button[type=submit]'); if (!b) return;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    Q.fx.flash(x, y); Q.fx.spark(x, y, 14); setTimeout(() => Q.fx.lanterns(4, x), 500);
  });
})();
