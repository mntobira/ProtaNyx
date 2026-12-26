/* ProtaNyx — 開幕（約4.5秒・文字なし）。光の糸がひとつに集まり、夜が明けて舟が現れ、そのままタイトルの海へつながる
   さわれば（キーでも）いつでも飛ばせる。sea.js のあと、title.js と boot.js より先に読み込む */
(function () {
  'use strict';
  const Q = window.Q; if (!Q || !Q.fx || !Q.sea) return;
  const R = Math.random, TAU = Math.PI * 2;
  const span = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const ease = k => k * k * (3 - 2 * k);
  const END = 4.2;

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
      setTimeout(() => { cancelAnimationFrame(raf); o.remove(); open = null; }, quick ? 450 : 1000);
    };
    const skip = e => {
      if (e && e.type === 'pointerdown') { const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 450); }
      finish(true);
    };
    if (!x) return finish(true);

    let W = 0, H = 0, fx = 0, fy = 0, threads = [];
    const size = () => {
      const r = Math.min(devicePixelRatio || 1, 2); W = o.clientWidth || innerWidth; H = o.clientHeight || innerHeight; fx = W / 2; fy = H * .36;
      cv.width = Math.round(W * r); cv.height = Math.round(H * r); x.setTransform(r, 0, 0, r, 0, 0);
      const n = W < 600 ? 60 : 100, far = Math.max(W, H);
      threads = Array.from({ length: n }, (_, i) => { const a = i / n * TAU + R() * .2, d = far * (.3 + R() * .35), b = a + .9 + R() * .5;
        return { p: [[fx + Math.cos(a) * d, fy + Math.sin(a) * d], [fx + Math.cos(b) * d * .55, fy + Math.sin(b) * d * .55], [fx + Math.cos(b + 1.1) * d * .16, fy + Math.sin(b + 1.1) * d * .16], [fx, fy]], w: R() * .5 }; });
    };
    const bez = (p, u) => { const v = 1 - u; return [0, 1].map(j => v * v * v * p[0][j] + 3 * v * v * u * p[1][j] + 3 * v * u * u * p[2][j] + u * u * u * p[3][j]); };
    const silk = t => {
      x.lineWidth = .6; x.strokeStyle = '#E6DEF8';
      threads.forEach(h => {
        const k = span(t, h.w, 1.5 + h.w); if (k <= 0 || k >= 1) return;
        const head = ease(Math.min(1, k * 1.3)), tail = ease(Math.max(0, Math.min(1, k * 1.3 - .3)));
        let prev = bez(h.p, tail);
        for (let i = 1; i <= 12; i++) { const p = bez(h.p, tail + (head - tail) * i / 12); x.globalAlpha = i / 12 * .45; x.beginPath(); x.moveTo(prev[0], prev[1]); x.lineTo(p[0], p[1]); x.stroke(); prev = p; }
      });
    };
    const star = t => {
      const a = ease(span(t, .9, 2.2)) * (1 - ease(span(t, 3.4, END))); if (a <= 0) return;
      let g = x.createRadialGradient(fx, fy, 0, fx, fy, 44); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.12, 'rgba(246,190,224,.45)'); g.addColorStop(1, 'rgba(200,160,240,0)');
      x.globalAlpha = a; x.fillStyle = g; x.fillRect(fx - 44, fy - 44, 88, 88);
      const len = Math.min(W, H) * .16;
      g = x.createLinearGradient(fx - len, fy, fx + len, fy); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, '#FFF8FA'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(fx - len, fy - .35, len * 2, .7);
      g = x.createLinearGradient(fx, fy - len, fx, fy + len); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, '#FFF8FA'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(fx - .35, fy - len, .7, len * 2);
      const q = span(t, 1.8, END); if (q > 0 && q < 1) { x.globalAlpha = (1 - q) * .5; x.strokeStyle = '#FFEDF2'; x.lineWidth = .5; x.beginPath(); x.arc(fx, fy, (1 - (1 - q) * (1 - q)) * Math.min(W, H) * .34, 0, TAU); x.stroke(); }
    };

    let t = 0, last = 0;
    const frame = now => {
      raf = requestAnimationFrame(frame);
      t += last ? Math.min(.25, (now - last) / 1000) : 0; /* 重い端末でも長引かせない */ last = now;
      const goal = Q.sea.target(H), k = ease(span(t, .7, 3.2));
      Q.sea.draw(x, W, H, goal.hz, k * goal.d, Q.sea.now());
      silk(t); star(t); x.globalAlpha = 1;
      if (t >= END) finish(false);
    };

    addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true); addEventListener('resize', size);
    size(); raf = requestAnimationFrame(frame);
    guard = setTimeout(() => finish(true), 12000);
  };
})();
