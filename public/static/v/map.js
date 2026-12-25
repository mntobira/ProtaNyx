/* ProtaNyx — 2D 古地図レンダラー
   すべてのクエスト（テーマ＝陸地 / 行動＝旗）を、羊皮紙の海図1枚に描く。物語はこの地図の中だけで起こる。
   16世紀の海図（羊皮紙・コンパスローズ・航路・手描きの地形）の上に、グレー/ブルーの現代的な幾何学を重ねる。 */
(function () {
  'use strict';
  const M = (Q.map = {});
  let uidn = 0;
  const INK = '#F4EEF6', SEP = '#8E94BA', PAR = '#171E3F', BLU = '#FFC1D9', PK2 = '#FF8DB7', OR = '#FFB84D', YL = '#FFC857', PU = '#8A63D2', SLT = '#5F6A9E', DK = '#24103F', VER = YL;
  const rng = seed => { let s = (seed * 9301 + 49297) % 233280 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
  const f1 = n => (+n).toFixed(1);
  const esc = Q.esc;

  /* ---- 手描きの塊（閉じたカトマル曲線） ---- */
  const blob = (cx, cy, rx, ry, r, n) => {
    const ph = r() * 6.28, pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832, k = (0.8 + r() * 0.34) * (1 + 0.13 * Math.sin(3 * a + ph) + 0.07 * Math.sin(5 * a + ph * 2));
      pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
    }
    return d + 'z';
  };

  /* ---- 部品 ---- */
  const hill = (x, y, s) => `<path d="M${f1(x - 6 * s)} ${f1(y + 3.5 * s)}L${f1(x)} ${f1(y - 5 * s)}L${f1(x + 6 * s)} ${f1(y + 3.5 * s)}" fill="none" stroke="${DK}" stroke-width=".9" stroke-linejoin="round"/><path d="M${f1(x)} ${f1(y - 5 * s)}L${f1(x + 6 * s)} ${f1(y + 3.5 * s)}L${f1(x + 1.5 * s)} ${f1(y + 3.5 * s)}z" fill="${DK}" opacity=".5"/>`;
  const tree = (x, y) => `<circle cx="${f1(x)}" cy="${f1(y - 2.4)}" r="2.3" fill="none" stroke="${DK}" stroke-width=".8"/><path d="M${f1(x)} ${f1(y - .1)}V${f1(y + 3)}" stroke="${DK}" stroke-width=".8"/>`;
  const pole = (x, y) => `<path d="M${f1(x)} ${f1(y)}V${f1(y - 10)}" stroke="${DK}" stroke-width="2.4" stroke-linecap="round"/><path d="M${f1(x)} ${f1(y)}V${f1(y - 10)}" stroke="#FFF4F8" stroke-width="1"/>`;
  const flag = (x, y, state, i, aid) => {
    const d = `style="animation-delay:${(0.35 + i * 0.06).toFixed(2)}s"`, g = aid ? `<g class="pin node" ${d} tabindex="0" role="button" aria-label="この行動を開く" data-do="mapAct" data-id="${aid}"><circle cx="${f1(x)}" cy="${f1(y - 5)}" r="12" fill="transparent"/>` : `<g class="pin" ${d}>`;
    if (state === 'approved') return `${g}${pole(x, y)}<path d="M${f1(x)} ${f1(y - 10)}L${f1(x + 7.4)} ${f1(y - 7.6)}L${f1(x)} ${f1(y - 5)}z" fill="${YL}" stroke="${DK}" stroke-width=".8" stroke-linejoin="round"/></g>`;
    if (state === 'submitted') return `${g}${pole(x, y)}<path d="M${f1(x)} ${f1(y - 10)}L${f1(x + 7.4)} ${f1(y - 7.6)}L${f1(x)} ${f1(y - 5)}z" fill="#FFF4F8" stroke="${DK}" stroke-width="1" stroke-linejoin="round"/></g>`;
    return `${g}${pole(x, y)}<path d="M${f1(x)} ${f1(y - 10)}L${f1(x + 7.4)} ${f1(y - 7.6)}L${f1(x)} ${f1(y - 5)}z" fill="${PAR}" fill-opacity=".6" stroke="${YL}" stroke-width="1" stroke-dasharray="1.8 1.5" stroke-linejoin="round"/></g>`;
  };
  const ship = s => `<g class="shipg" transform="scale(${s || 1})"><g class="shipb">
    <path d="M0 -26V-1" stroke="${INK}" stroke-width="1.3"/><path d="M12 -23Q27 -12 25 -2H1z" fill="#FFEAF2" stroke="${DK}" stroke-width="1"/><path d="M-1.5 -20Q-17 -11 -17 -2H-1.5z" fill="#FFD3E2" stroke="${DK}" stroke-width="1"/>
    <path d="M17.5 -12.5v6M14.5 -9.5h6" stroke="${PK2}" stroke-width="1.5"/><path d="M0 -26l8 2.2L0 -21.5z" fill="${YL}"/>
    <path d="M-23 0H27Q22 9 12 10H-12Q-19 8 -23 0z" fill="${PU}" stroke="${INK}" stroke-width="1"/><path d="M-19 3.5H23" stroke="${INK}" stroke-width=".7" opacity=".6"/></g>
    <path d="M-30 13q5 -3 10 0t10 0t10 0t10 0t10 0" fill="none" stroke="${BLU}" stroke-width=".9" opacity=".8"/><ellipse class="wk" cx="0" cy="12" rx="16" ry="2.6"/><ellipse class="wk b" cx="0" cy="12" rx="16" ry="2.6"/></g>`;
  const monster = (x, y, s) => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})" opacity=".5" fill="none" stroke="${SEP}" stroke-width="1" stroke-linecap="round">
    <path d="M0 0q6 -15 14 -1t14 -1t14 -1" /><path d="M0 0q-4 -8 -2 -16q1 -6 7 -7q6 0 6 5q0 4 -4 4" /><circle cx="3" cy="-17" r=".9" fill="${SEP}" stroke="none"/><path d="M-6 -14l-5 -2M-6 -12l-5 1" /><path d="M-6 2q10 5 20 0t20 0t20 0" stroke="${BLU}" /></g>`;
  const compass = (cx, cy, R) => {
    let s = `<g transform="translate(${f1(cx)} ${f1(cy)})" fill="none" stroke="${INK}" stroke-opacity=".8">`;
    s += `<circle r="${R}" stroke-width=".9"/><circle r="${f1(R * .84)}" stroke-width=".5" stroke-dasharray="1 2.6"/><circle r="${f1(R * .5)}" stroke-width=".5" stroke="${SLT}"/>`;
    for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16, l = i % 4 === 0 ? 5.5 : i % 2 === 0 ? 3.6 : 2; s += `<path d="M${f1(Math.cos(a) * R)} ${f1(Math.sin(a) * R)}L${f1(Math.cos(a) * (R + l))} ${f1(Math.sin(a) * (R + l))}" stroke-width=".7"/>`; }
    const kite = (a, len, w, fillA, fillB) => { const c = Math.cos(a), sn = Math.sin(a), px = -sn, py = c; const tip = [c * len, sn * len], m = [c * len * .22, sn * len * .22], l = [m[0] + px * w, m[1] + py * w], r = [m[0] - px * w, m[1] - py * w]; return `<path d="M0 0L${f1(l[0])} ${f1(l[1])}L${f1(tip[0])} ${f1(tip[1])}z" fill="${fillA}" stroke-width=".7"/><path d="M0 0L${f1(r[0])} ${f1(r[1])}L${f1(tip[0])} ${f1(tip[1])}z" fill="${fillB}" stroke-width=".7"/>`; };
    for (let i = 0; i < 4; i++) s += kite(-Math.PI / 2 + i * Math.PI / 2, R * .92, R * .13, i === 0 ? PK2 : PU, i === 0 ? YL : PAR);
    for (let i = 0; i < 4; i++) s += kite(-Math.PI / 4 + i * Math.PI / 2, R * .6, R * .09, SLT, PAR);
    s += `<circle r="${f1(R * .07)}" fill="${YL}" stroke-width=".8"/><text y="${f1(-R - 9)}" text-anchor="middle" fill="${YL}" stroke="none" style="font:700 12px var(--latin)">N</text></g>`;
    return s;
  };
  const spark = (x, y, s) => `M${f1(x)} ${f1(y - s)}L${f1(x + s * .28)} ${f1(y - s * .28)}L${f1(x + s)} ${f1(y)}L${f1(x + s * .28)} ${f1(y + s * .28)}L${f1(x)} ${f1(y + s)}L${f1(x - s * .28)} ${f1(y + s * .28)}L${f1(x - s)} ${f1(y)}L${f1(x - s * .28)} ${f1(y - s * .28)}z`;
  /* 筆の質感フィルタ（縁のゆらぎ + かすれ） */
  const brushDefs = (id, k) => `<filter id="${id}-br" x="-12%" y="-12%" width="124%" height="124%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="${k || 2}" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".7 .05" numOctaves="2" seed="${(k || 2) + 3}" result="s"/><feColorMatrix in="s" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.7 1.62" result="m"/><feComposite in="d" in2="m" operator="in"/></filter>
      <filter id="${id}-bs" x="-20%" y="-60%" width="140%" height="220%"><feTurbulence type="fractalNoise" baseFrequency=".02 .09" numOctaves="3" seed="${(k || 2) + 6}" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="9" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".5 .03" numOctaves="2" seed="${(k || 2) + 9}" result="s"/><feColorMatrix in="s" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.3 1.75" result="m"/><feComposite in="d" in2="m" operator="in"/></filter>`;

  /* ---- 章（物語は、この地図の中だけ） ---- */
  const CH = [[0, '序章', '白紙の地図'], [1, '第一章', '最初の一歩'], [3, '第二章', '道がひらく'], [6, '第三章', '風をつかむ'], [10, '第四章', '遠くの岸へ'], [15, '第五章', '霧が晴れる'], [25, '終章', '宝のありか']];
  M.chapter = total => { let c = CH[0], i = 0; CH.forEach((x, k) => { if (total >= x[0]) { c = x; i = k; } }); const nx = CH[i + 1]; return { no: c[1], name: c[2], index: i, next: nx ? nx[0] - total : 0 }; };
  M.story = (goal, nodes, recent) => {
    const nm = id => { const n = nodes.find(x => x.id === id); return n ? n.title : ''; };
    const items = recent.slice().sort((a, b) => (a.done_at || '').localeCompare(b.done_at || ''));
    const out = [{ kind: 'open', text: `目標「${goal || '未設定'}」を掲げ、白紙の地図が広げられた。` }];
    let n = 0, seen = {};
    items.forEach(r => {
      n++; const first = !seen[r.node_id]; seen[r.node_id] = 1;
      const c = M.chapter(n), pc = M.chapter(n - 1);
      if (c.index !== pc.index) out.push({ kind: 'chapter', no: c.no, name: c.name });
      const d = r.done_at ? Q.md(new Date(new Date(r.done_at).getTime() + 9 * 3600e3).toISOString().slice(0, 10)) : '';
      out.push({ kind: first ? 'first' : 'step', d, text: first ? `「${r.title}」を終えた。「${nm(r.node_id)}」の岸に最初の旗が立った。` : `「${r.title}」を終えた。「${nm(r.node_id)}」にまた旗が立った。`, minutes: r.minutes });
    });
    return out;
  };

  /* ---- 配置：スタート（左下）→ 各テーマ → 目標（右上）を、うねる航路で結ぶ ---- */
  const layout = (n, W, H, pad, safeB, safeT) => {
    pad = pad || 0; H = H - (safeB || 0); const wide = W > 500, span = W - pad;
    const port = { x: pad + span * (wide ? .15 : .17), y: H - (wide ? Math.max(92, H * .13) : (safeT ? 96 : 112)) }, goal = { x: W - (wide ? Math.max(120, span * .1) : 92), y: safeT && !wide ? safeT + 48 : Math.max(safeT ? safeT + 60 : 0, wide ? Math.max(128, H * .2) : 124) };
    const dx = goal.x - port.x, dy = goal.y - port.y, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len, off = wide ? Math.min(120, 50 + span * .05) : 62;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = (i + 1) / (n + 1) * (0.94) + 0.03, sgn = i % 2 ? 1 : -1;
      pts.push({ x: port.x + dx * t + nx * off * sgn * (n < 3 ? 1.1 : 1), y: port.y + dy * t + ny * off * sgn * (n < 3 ? 1.1 : 1) });
    }
    if (safeT) pts.forEach(q => { q.y = Math.max(q.y, safeT + 62); });
    return { port, goal, pts };
  };
  M.layout = layout;

  /* ---- 本体 ----
     o: { goal, nodes:[{id,kind,title,stars}], acts:[{id,node_id,status,title}], W,H, pad?, bare?, view?:[x,y,w,h]|'ship', week?:{done,total}, interactive } */
  M.render = o => {
    const id = 'm' + ++uidn, W = o.W || 400, H = o.H || 600, wide = W > 500, pad = o.pad || 0, bare = !!o.bare;
    const branches = o.nodes.filter(n => n.kind === 'branch'), gnode = o.nodes.find(n => n.kind === 'goal') || { stars: 0 };
    const total = gnode.stars || 0, L = layout(branches.length, W, H, pad, o.safeB, o.safeT), inter = o.interactive !== false;
    const k = wide ? Math.min(1.45, Math.max(1, (W - pad) / 760)) : 1;
    const litIdx = branches.map(b => b.stars > 0);
    let shipAt = L.port, lastLit = -1;
    litIdx.forEach((v, i) => { if (v && litIdx.slice(0, i).every(Boolean)) lastLit = i; });
    if (lastLit >= 0) shipAt = L.pts[lastLit];
    const allLit = litIdx.length && litIdx.every(Boolean);
    const goalR = (wide ? 44 : 40) * k;
    const isl = branches.map((b, i) => ({ b, p: L.pts[i], r0: (27 + Math.min(b.stars, 14) * 1.35) * k }));
    const rn = q => rng(q * 131 + 7), rr0 = rng(11);

    /* defs */
    const FR = `filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"`;
    let s = `<defs>
      <radialGradient id="${id}-bg" cx=".55" cy=".4" r=".95"><stop offset="0" stop-color="#1B2354"/><stop offset=".55" stop-color="#0E1334"/><stop offset="1" stop-color="#060919"/></radialGradient>
      <linearGradient id="${id}-iw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC9DE"/><stop offset=".55" stop-color="#FF8DB7"/><stop offset="1" stop-color="#B5497A"/></linearGradient><linearGradient id="${id}-iw0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC9DE"/><stop offset=".55" stop-color="#FF8DB7"/><stop offset="1" stop-color="#B5497A"/></linearGradient><linearGradient id="${id}-iw1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#DCCBFF"/><stop offset=".55" stop-color="#A98BFF"/><stop offset="1" stop-color="#5B3FA8"/></linearGradient><linearGradient id="${id}-iw2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C2F6E3"/><stop offset=".55" stop-color="#5FD6A6"/><stop offset="1" stop-color="#1F7F6B"/></linearGradient><linearGradient id="${id}-iw3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#CDE3FF"/><stop offset=".55" stop-color="#7FB2FF"/><stop offset="1" stop-color="#3A5FB5"/></linearGradient>
      <linearGradient id="${id}-gw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE48F"/><stop offset=".5" stop-color="#FFB04F"/><stop offset="1" stop-color="#FFC857"/></linearGradient>
      <radialGradient id="${id}-gl"><stop offset="0" stop-color="#FF8DB7" stop-opacity=".42"/><stop offset="1" stop-color="#FF8DB7" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}-yl"><stop offset="0" stop-color="#FFC857" stop-opacity=".5"/><stop offset="1" stop-color="#FFC857" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}-vg" cx=".5" cy=".5" r=".72"><stop offset=".6" stop-color="#03050F" stop-opacity="0"/><stop offset="1" stop-color="#03050F" stop-opacity=".62"/></radialGradient>
      <filter id="${id}-br" ${FR}><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="2" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="4.5" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".7 .06" numOctaves="2" seed="5" result="s"/><feColorMatrix in="s" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 1.55" result="m"/><feComposite in="d" in2="m" operator="in"/></filter>
      <filter id="${id}-bs" ${FR}><feTurbulence type="fractalNoise" baseFrequency=".02 .08" numOctaves="3" seed="8" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="8" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".5 .035" numOctaves="2" seed="11" result="s"/><feColorMatrix in="s" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.1 1.7" result="m"/><feComposite in="d" in2="m" operator="in"/></filter>
      <pattern id="${id}-ht" width="4.4" height="4.4" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 0V4.4" stroke="${DK}" stroke-width=".6" opacity=".5"/></pattern>
      <pattern id="${id}-dt" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1.6" cy="1.6" r=".6" fill="${BLU}" opacity=".35"/></pattern>
    </defs>`;

    /* 1 夜の海 */
    s += `<rect width="${W}" height="${H}" fill="url(#${id}-bg)"/>`;
    s += `<circle cx="${f1(L.goal.x)}" cy="${f1(L.goal.y)}" r="${f1(Math.min(W, H) * .5)}" class="gl" fill="url(#${id}-gl)" opacity=".7"/><circle cx="${f1(L.port.x)}" cy="${f1(L.port.y)}" r="${f1(Math.min(W, H) * .42)}" fill="url(#${id}-yl)" opacity=".28"/>`;
    let stars = ''; for (let i = 0; i < (wide ? 46 : 30); i++) { const x = rr0() * W, y = rr0() * H, r = .5 + rr0() * 1.3; stars += `<circle class="${i % 5 === 0 ? 'tw' : ''}" cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${i % 3 ? '#FFFFFF' : YL}" opacity="${(.25 + rr0() * .5).toFixed(2)}" style="animation-delay:${(rr0() * 4).toFixed(1)}s"/>`; }
    s += stars;

    /* 2 幾何学のグリッド（システマティックな骨格） */
    let g = '';
    for (let x = 60; x < W; x += 60) g += `M${x} 0V${H}`;
    for (let y = 60; y < H; y += 60) g += `M0 ${y}H${W}`;
    let cr = ''; for (let x = 120; x < W; x += 120) for (let y = 120; y < H; y += 120) cr += `M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}`;
    s += `<path d="${g}" stroke="${SLT}" stroke-width=".5" opacity=".2" fill="none"/><path d="${cr}" stroke="${BLU}" stroke-width=".9" opacity=".5" fill="none"/>`;
    const gc = L.goal;
    [62, 118, 184, 262].forEach((r, i) => { s += `<circle cx="${f1(gc.x)}" cy="${f1(gc.y)}" r="${f1(r * k)}" fill="none" stroke="${i % 2 ? SLT : BLU}" stroke-width="${i % 2 ? .6 : .9}" stroke-dasharray="${i % 2 ? '1 5' : '14 6 2 6'}" opacity="${(.5 - i * .08).toFixed(2)}"/>`; });
    const pp = L.port; s += `<rect x="${f1(pp.x - 22)}" y="${f1(pp.y - 22)}" width="44" height="44" transform="rotate(45 ${f1(pp.x)} ${f1(pp.y)})" fill="none" stroke="${BLU}" stroke-width=".8" opacity=".6"/><rect x="${f1(pp.x - 12)}" y="${f1(pp.y - 12)}" width="24" height="24" transform="rotate(45 ${f1(pp.x)} ${f1(pp.y)})" fill="${BLU}" fill-opacity=".12" stroke="${BLU}" stroke-width=".6" opacity=".8"/>`;

    /* 3 筆の潮流（大きく掠れたストローク） */
    const cu = [[-30, H * .74, W * .28, H * .5, W * .56, H * .86, W + 30, H * .6, PU, 40, .22], [-30, H * .36, W * .3, H * .18, W * .62, H * .5, W + 30, H * .3, PK2, 30, .15], [W * .2, H + 20, W * .38, H * .72, W * .7, H * .96, W + 30, H * .86, OR, 26, .13], [-30, H * .92, W * .24, H * .86, W * .5, H * 1.02, W * .8, H * .9, YL, 14, .12]];
    s += `<g filter="url(#${id}-bs)">${cu.map((c, i) => `<path class="brush" d="M${f1(c[0])} ${f1(c[1])}C${f1(c[2])} ${f1(c[3])} ${f1(c[4])} ${f1(c[5])} ${f1(c[6])} ${f1(c[7])}" pathLength="1" fill="none" stroke="${c[8]}" stroke-width="${c[9] * (wide ? 1.2 : 1)}" stroke-linecap="round" opacity="${c[10]}" style="animation-delay:${(i * .25).toFixed(2)}s"/>`).join('')}</g>`;

    /* 4 陸地（筆で塗った島） */
    const gr = rn(77), gblob = blob(gc.x, gc.y, goalR, goalR * .8, gr, 16);
    let islLit = '', islDim = '', inkLayer = '', pinLayer = '', lblLayer = '';
    isl.forEach((it, i) => {
      const { b, p } = it, r = rn(b.id || i + 1), lit = b.stars > 0, rx = it.r0, ry = it.r0 * .78;
      const path = blob(p.x, p.y, rx, ry, r, 14);
      if (lit) {
        islLit += `<g class="isl lit" style="animation-delay:${(i * .12).toFixed(2)}s"><path d="${path}" fill="url(#${id}-iw${i % 4})" stroke="${DK}" stroke-width="1.4" stroke-linejoin="round"/><path d="M${f1(p.x - rx * .55)} ${f1(p.y - ry * .35)}Q${f1(p.x)} ${f1(p.y - ry * .85)} ${f1(p.x + rx * .55)} ${f1(p.y - ry * .3)}" fill="none" stroke="${YL}" stroke-width="${f1(3 + Math.min(b.stars, 10) * .5)}" stroke-linecap="round" opacity=".6"/></g>`;
        inkLayer += `<circle cx="${f1(p.x)}" cy="${f1(p.y)}" r="${f1(rx * 2)}" class="gl" fill="url(#${id}-gl)"/>`;
      } else {
        islDim += `<g class="isl" style="animation-delay:${(i * .12).toFixed(2)}s"><path d="${path}" fill="url(#${id}-dt)" stroke="${BLU}" stroke-opacity=".75" stroke-width="1.2" stroke-dasharray="3 4"/></g>`;
        inkLayer += `<text x="${f1(p.x)}" y="${f1(p.y + 7)}" text-anchor="middle" fill="${BLU}" opacity=".8" style="font:600 22px var(--latin)">?</text>`;
      }
      const nH = lit ? Math.min(7, 2 + Math.floor(b.stars / 2)) : 0, nT = lit ? Math.min(8, 1 + b.stars) : 0, rr = rn((b.id || i) + 400);
      let dec = '';
      for (let j = 0; j < nH; j++) { const a = rr() * 6.28, d = Math.sqrt(rr()) * .72; dec += hill(p.x + Math.cos(a) * rx * d, p.y + Math.sin(a) * ry * d - 2, .8 + rr() * .5); }
      for (let j = 0; j < nT; j++) { const a = rr() * 6.28, d = .35 + rr() * .45; dec += tree(p.x + Math.cos(a) * rx * d, p.y + Math.sin(a) * ry * d + 3); }
      inkLayer += `<g class="isl dec">${dec}</g>`;
      /* 旗：承認=黄 / 確認待ち=白 / 予定=点線の丸（押すと行動を開く） */
      const acts = (o.acts || []).filter(a => a.node_id === b.id && a.status !== 'approved');
      const list = []; for (let j = 0; j < Math.min(b.stars, 9); j++) list.push(['approved', 0]); acts.slice(0, 5).forEach(a => list.push([a.status === 'submitted' ? 'submitted' : 'planned', inter ? a.id : 0]));
      const pr = rn((b.id || i) + 900);
      list.forEach((st, j) => { const a = j * 2.399 + pr() * .6, d = Math.sqrt((j + .6) / Math.max(list.length, 4)) * .74; pinLayer += flag(p.x + Math.cos(a) * rx * d, p.y + Math.sin(a) * ry * d + 5, st[0], j + i * 3, st[1]); });
      const ly = p.y + ry * 1.12 + 17, tx = Math.max(54, Math.min(W - 54, p.x)), t = b.title.length > 10 ? b.title.slice(0, 10) + '…' : b.title;
      const hit = inter ? ` class="node" tabindex="0" role="button" aria-label="${esc(b.title)}（完了${b.stars}件）" data-do="mapNode" data-id="${b.id}"` : '';
      lblLayer += `<g${hit}><rect x="${f1(p.x - rx * 1.25)}" y="${f1(p.y - ry * 1.35)}" width="${f1(rx * 2.5)}" height="${f1(ry * 2.7 + 36)}" fill="transparent"/>
        <text x="${f1(tx)}" y="${f1(ly)}" text-anchor="middle" class="mp-t" style="font:700 13px var(--sans)" fill="${INK}">${esc(t)}</text>
        <text x="${f1(tx)}" y="${f1(ly + 14)}" text-anchor="middle" class="mp-s" style="font:600 11px var(--sans);letter-spacing:.06em" fill="${lit ? YL : SEP}">${lit ? '完了 ' + b.stars : '未着手'}</text></g>`;
    });
    /* 目標＝きらめく島 */
    const gp = L.goal, gl = total > 0;
    const gIsl = gl ? `<g class="isl goal lit"><path d="${gblob}" fill="url(#${id}-gw)" stroke="${DK}" stroke-width="1.4" stroke-linejoin="round"/><path d="M${f1(gp.x - goalR * .6)} ${f1(gp.y - goalR * .35)}Q${f1(gp.x)} ${f1(gp.y - goalR * .85)} ${f1(gp.x + goalR * .6)} ${f1(gp.y - goalR * .3)}" fill="none" stroke="#FFF4F8" stroke-width="4" stroke-linecap="round" opacity=".55"/></g>`
      : `<g class="isl goal"><path d="${gblob}" fill="url(#${id}-dt)" stroke="${YL}" stroke-opacity=".85" stroke-width="1.4" stroke-dasharray="3 4"/></g>`;
    if (gl) islLit += gIsl; else islDim += gIsl;
    inkLayer += `<circle cx="${f1(gp.x)}" cy="${f1(gp.y)}" r="${f1(goalR + 15)}" fill="none" stroke="${YL}" stroke-width=".9" stroke-dasharray="1 4" opacity=".7"/>
      <path class="xmark" d="${spark(gp.x, gp.y, 15)}" fill="${YL}" stroke="${DK}" stroke-width="1" stroke-linejoin="round"/>`;
    const ghit = inter ? ` class="node" tabindex="0" role="button" aria-label="目標" data-do="mapGoal"` : '';
    lblLayer += `<g${ghit}><rect x="${f1(gp.x - goalR - 8)}" y="${f1(gp.y - goalR)}" width="${(goalR + 8) * 2}" height="${goalR * 2 + 32}" fill="transparent"/><text x="${f1(Math.min(W - 52, gp.x))}" y="${f1(gp.y + goalR * .8 + 22)}" text-anchor="middle" style="font:700 13px var(--sans)" class="mp-t" fill="${YL}">目標</text><text x="${f1(Math.min(W - 52, gp.x))}" y="${f1(gp.y + goalR * .8 + 36)}" text-anchor="middle" class="mp-s" style="font:600 11px var(--sans);letter-spacing:.06em" fill="${SEP}">累計 ${total} 件</text></g>`;

    /* 5 航路（筆で引いた線） */
    let rBrush = '', rThin = '';
    const stops = [{ p: L.port, r: 16 }].concat(isl.map(it => ({ p: it.p, r: it.r0 * .95 + 4 }))).concat([{ p: L.goal, r: goalR + 6 }]);
    for (let i = 0; i < stops.length - 1; i++) {
      const A = stops[i], B = stops[i + 1], dx = B.p.x - A.p.x, dy = B.p.y - A.p.y, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
      const sx = A.p.x + ux * A.r, sy = A.p.y + uy * A.r, ex = B.p.x - ux * B.r, ey = B.p.y - uy * B.r, bow = (i % 2 ? 1 : -1) * Math.min(26, d * .16);
      const mx = (sx + ex) / 2 - uy * bow, my = (sy + ey) / 2 + ux * bow, dd = `M${f1(sx)} ${f1(sy)}Q${f1(mx)} ${f1(my)} ${f1(ex)} ${f1(ey)}`;
      const lit = i < stops.length - 2 ? isl[i].b.stars > 0 : allLit && total > 0;
      if (lit) { rBrush += `<path class="brush" d="${dd}" pathLength="1" fill="none" stroke="${PK2}" stroke-width="7" stroke-linecap="round" style="animation-delay:${(i * .2).toFixed(2)}s"/><path class="brush" d="${dd}" pathLength="1" fill="none" stroke="${YL}" stroke-width="2.4" stroke-linecap="round" opacity=".85" transform="translate(0 -1.6)" style="animation-delay:${(i * .2 + .12).toFixed(2)}s"/>`; }
      else rThin += `<path d="${dd}" fill="none" stroke="${SEP}" stroke-width="1.6" stroke-dasharray="1.5 7" stroke-linecap="round" opacity=".9"/>`;
      const ang = Math.atan2(ey - my, ex - mx) * 57.3; rThin += `<path d="M-4 -3.4L2.6 0L-4 3.4" transform="translate(${f1((sx + 2 * mx + ex) / 4)} ${f1((sy + 2 * my + ey) / 4)}) rotate(${f1(ang)})" fill="none" stroke="${lit ? '#FFF4F8' : SEP}" stroke-width="1.3" opacity=".9"/>`;
    }

    /* 6 スタート港 */
    const portG = `<g transform="translate(${f1(L.port.x)} ${f1(L.port.y)})"><circle r="15" fill="${DK}" stroke="${BLU}" stroke-width="1.4"/><path d="M0 -8V7M-5 -3H5M-7 2Q0 11 7 2" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/><circle cy="-9.5" r="1.8" fill="none" stroke="${INK}" stroke-width="1"/><text y="31" text-anchor="middle" style="font:700 12px var(--sans)" fill="${INK}" class="mp-t">スタート</text></g>`;

    /* 組み立て */
    s += `<g filter="url(#${id}-br)">${islDim}${islLit}</g>${inkLayer}<g filter="url(#${id}-bs)">${rBrush}</g>${rThin}${portG}${pinLayer}`;
    if (!bare && (litIdx.some(v => !v) || !total)) s += monster(W * (wide ? .5 : .74), H * (wide ? .8 : .86), (wide ? 1.05 : .95) * k) + `<text x="${f1(W * (wide ? .5 : .15))}" y="${f1(H * (wide ? .8 : .56) + 24)}" style="font:600 11px var(--sans);letter-spacing:.2em" fill="${SEP}" opacity=".8">未踏の海</text>`;
    s += lblLayer;

    /* 7 船と今週の札 */
    const sp = shipAt, wk = o.week;
    s += `<g class="shipw" transform="translate(${f1(sp.x)} ${f1(sp.y - (lastLit >= 0 ? (isl[lastLit].r0 * .78 + 14) : 22))})">${ship(.78 * Math.min(k, 1.2))}</g>`;
    if (wk && wk.total && !bare) {
      const px = Math.max(20, Math.min(W - 108, sp.x + 22)), py = Math.max((o.safeT || 0) + 96, sp.y - (lastLit >= 0 ? isl[lastLit].r0 * .78 + 46 : 52));
      s += `<g transform="translate(${f1(px)} ${f1(py)})"><rect width="92" height="24" rx="12" fill="${DK}" stroke="${YL}" stroke-width="1"/><text x="46" y="16" text-anchor="middle" style="font:700 11.5px var(--sans)" fill="${YL}">今週 ${wk.done}/${wk.total}</text></g>`;
    }

    /* 8 縁取り・コンパス・題字・章 */
    const sb = o.safeB || 0, st0 = o.safeT || 0, cc = { x: W - (wide ? 84 : 70), y: H - sb - (wide ? 84 : 92) };
    if (!bare) {
      s += `<rect x="${pad + 8}" y="8" width="${W - 16 - pad}" height="${H - 16}" rx="10" fill="none" stroke="${BLU}" stroke-opacity=".35" stroke-width="1"/>`;
      const cp = !wide && st0 > 0; if (!cp) s += compass(cc.x, cc.y, wide ? 36 : 32);
      const gt = o.goal || '目標が未設定です', lines = [], per = cp ? 13 : 11, mx = cp ? 2 : 3; for (let i = 0; i < gt.length && lines.length < mx; i += per) lines.push(gt.slice(i, i + per));
      if (gt.length > per * mx) lines[mx - 1] = lines[mx - 1].slice(0, per - 1) + '…';
      const cw = Math.max(...lines.map(l => l.length)) * (cp ? 12 : 13.5) + 40, ch = (cp ? 8 : 24) + lines.length * (cp ? 17 : 18) + 12;
      s += `<g class="goalcard" transform="translate(${pad + 26} ${cp ? 12 : st0 + 22})"><rect width="${f1(cw)}" height="${ch}" rx="8" fill="${DK}" fill-opacity=".82" stroke="${BLU}" stroke-opacity=".6" stroke-width="1"/><path d="M0 8Q0 0 8 0H12V${ch}H8Q0 ${ch} 0 ${ch - 8}z" fill="${PK2}"/>
        ${cp ? '' : `<text x="${f1(cw / 2 + 6)}" y="17" text-anchor="middle" style="font:700 10.5px var(--sans);letter-spacing:.3em" fill="${YL}">航海図</text>`}${lines.map((l, i) => `<text x="${f1(cw / 2 + 6)}" y="${(cp ? 22 : 38) + i * (cp ? 17 : 18)}" text-anchor="middle" style="font:700 ${cp ? 12 : 13}px var(--serif);letter-spacing:.05em" fill="${INK}">${esc(l)}</text>`).join('')}</g>`;
      const chp = M.chapter(total), rib = `${chp.no}　${chp.name}`, rw = rib.length * 14 + 40;
      const rhit = inter ? ` class="node" tabindex="0" role="button" aria-label="この地図の記録を開く" data-do="mapStory"` : '';
      if (!cp || H - sb > 400) s += `<g${rhit} transform="translate(${pad + 26} ${H - sb - 54})"><g filter="url(#${id}-bs)" opacity=".55"><path d="M-4 0H${rw + 4}L${rw - 8} 15L${rw + 4} 30H-4L8 15z" fill="${PK2}"/></g><path d="M0 2H${rw}L${rw - 10} 15L${rw} 28H0L10 15z" fill="${PK2}"/><text x="${f1(rw / 2)}" y="19.5" text-anchor="middle" style="font:700 12.5px var(--serif);letter-spacing:.1em" fill="#2A1030">${esc(rib)}</text></g>`;
    }
    s += `<rect width="${W}" height="${H}" fill="url(#${id}-vg)" pointer-events="none"/>`;

    let vb = `0 0 ${W} ${H}`;
    if (o.view) {
      let [vw, vh] = o.view === 'ship' ? [W, W * .74] : o.view.slice(2);
      let vx = o.view === 'ship' ? 0 : o.view[0], vy = o.view === 'ship' ? Math.max(0, Math.min(H - vh, sp.y - vh * .62)) : o.view[1];
      vb = `${f1(vx)} ${f1(vy)} ${f1(vw)} ${f1(vh)}`;
    }
    return `<svg class="mapsvg" viewBox="${vb}" role="group" aria-label="航海図" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">${s}</svg>`;
  };


  /* ---- 島のロジックツリー：最終 → 中長期 → 今年 → 今月 → 今週 → テーマ。すべて島で表す ----
     o: { vision:{title,due,progress}, items:[{id,level,title,parent_id,progress,due_eff}], themes:[{id,title,stars}], actions:[{goal_id,node_id,status}], W, interactive } */
  const ROWS = [['vision', '最終'], ['mid', '中長期'], ['year', '今年'], ['month', '今月'], ['week', '今週'], ['theme', 'テーマ']];
  M.renderTree = o => {
    const id = 'm' + ++uidn, W = o.W || 400, wide = W > 500, inter = o.interactive !== false;
    const byLevel = { vision: [{ id: 'v', title: o.vision.title || '最終的な姿', pr: o.vision.progress || { t: 0, o: 0 }, due: o.vision.due }], theme: (o.themes || []).map(t => ({ id: t.id, title: t.title, pr: { t: t.t || 0, o: t.stars || 0 }, theme: true })) };
    ['mid', 'year', 'month', 'week'].forEach(k => { byLevel[k] = (o.items || []).filter(i => i.level === k).map(i => ({ id: i.id, title: i.title, pr: i.progress || { t: 0, o: 0 }, due: i.due_eff, parent: i.parent_id })); });
    /* 文字は切らずに折り返す（句読点が行頭に来ないようにする）。島は、1段に並べる数を決めて、多ければ次の段へ */
    const FS = 15, LH = 21, GX = 18, perRow = wide ? 4 : 3;
    const wrapT = (t, n) => { const a = Array.from(t), k = Math.max(1, Math.ceil(a.length / n)), per = Math.ceil(a.length / k), out = []; let i = 0; while (i < a.length) { let j = Math.min(a.length, i + per); while (j < a.length && '、。，．）」』！？'.includes(a[j])) j++; out.push(a.slice(i, j).join('')); i = j; } return out; };
    const pos = {}, rows = []; let yy = 40;
    ROWS.forEach(([k], ri) => {
      const list = byLevel[k], chunks = [];
      if (k === 'vision') chunks.push(list); else for (let i = 0; i < list.length; i += perRow) chunks.push(list.slice(i, i + perRow));
      if (!chunks.length) chunks.push([]);
      const r = { k, ri, list, y0: yy, cw: k === 'vision' ? Math.min(W - GX * 2, 320) : (W - GX * 2) / perRow }; rows.push(r); yy += 28;
      chunks.forEach(ch => {
        const cwc = r.k === 'vision' ? r.cw : (ch.length >= perRow ? r.cw : Math.min(300, (W - GX * 2) / Math.max(1, ch.length))), maxChars = Math.max(4, Math.floor((cwc - 8) / FS)), top0 = yy, cy = top0 + 32; let ml = 1;
        ch.forEach((it, i) => {
          it.lines = wrapT(it.title, maxChars); ml = Math.max(ml, it.lines.length);
          it.x = W / 2 + (i - (ch.length - 1) / 2) * cwc; it.cwc = cwc; it.y = cy; it.ri = ri;
          it.r = r.k === 'vision' ? (wide ? 34 : 31) : Math.min(wide ? 27 : 25, 17 + Math.min(it.pr.o, 8) * 1.2); pos[(it.theme ? 't' : '') + it.id] = it;
        });
        yy = ch.length ? cy + 28 + ml * LH + 18 + 14 : cy + 8;
        if (!ch.length) { r.empty = cy; yy = cy + 20; }
      });
    });
    const H = yy + 10;
    let s = `<defs>
      <radialGradient id="${id}-bg" cx=".5" cy=".3" r=".95"><stop offset="0" stop-color="#1B2354"/><stop offset=".6" stop-color="#0E1334"/><stop offset="1" stop-color="#070A1D"/></radialGradient>
      <linearGradient id="${id}-iw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC9DE"/><stop offset=".55" stop-color="#FF8DB7"/><stop offset="1" stop-color="#B5497A"/></linearGradient><linearGradient id="${id}-iw0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC9DE"/><stop offset=".55" stop-color="#FF8DB7"/><stop offset="1" stop-color="#B5497A"/></linearGradient><linearGradient id="${id}-iw1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#DCCBFF"/><stop offset=".55" stop-color="#A98BFF"/><stop offset="1" stop-color="#5B3FA8"/></linearGradient><linearGradient id="${id}-iw2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C2F6E3"/><stop offset=".55" stop-color="#5FD6A6"/><stop offset="1" stop-color="#1F7F6B"/></linearGradient><linearGradient id="${id}-iw3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#CDE3FF"/><stop offset=".55" stop-color="#7FB2FF"/><stop offset="1" stop-color="#3A5FB5"/></linearGradient>
      <radialGradient id="${id}-gl"><stop offset="0" stop-color="#FF8DB7" stop-opacity=".4"/><stop offset="1" stop-color="#FF8DB7" stop-opacity="0"/></radialGradient>
      <filter id="${id}-wb" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="2" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="4" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".7 .06" numOctaves="2" seed="5" result="s"/><feColorMatrix in="s" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 1.55" result="m"/><feComposite in="d" in2="m" operator="in"/></filter>
      <pattern id="${id}-dt" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1.6" cy="1.6" r=".6" fill="${BLU}" opacity=".35"/></pattern></defs>`;
    s += `<rect width="${W}" height="${H}" fill="url(#${id}-bg)"/>`;
    let g = ''; for (let x = 50; x < W; x += 50) g += `M${x} 17V${H - 17}`; for (let y = 50; y < H; y += 50) g += `M17 ${y}H${W - 17}`;
    s += `<path d="${g}" stroke="${SLT}" stroke-width=".5" opacity=".22" fill="none"/>`;
    /* 夜空：ゆっくり流れる極光・またたく星 */
    const sr = rng(11); let stars = '';
    for (let i = 0; i < (wide ? 52 : 38); i++) { const x = 14 + sr() * (W - 28), y = 14 + sr() * (H - 28), r0 = .5 + sr() * 1.5, dd = sr() * 6, du = 3 + sr() * 4; stars += `<circle class="tstar" cx="${f1(x)}" cy="${f1(y)}" r="${f1(r0)}" fill="#FFF3F8" style="animation-delay:${dd.toFixed(1)}s;animation-duration:${du.toFixed(1)}s"/>`; }
    s += `<defs><radialGradient id="${id}-ag"><stop offset="0" stop-color="#FF8DB7" stop-opacity=".30"/><stop offset="1" stop-color="#FF8DB7" stop-opacity="0"/></radialGradient><radialGradient id="${id}-ag2"><stop offset="0" stop-color="#8A63D2" stop-opacity=".38"/><stop offset="1" stop-color="#8A63D2" stop-opacity="0"/></radialGradient><radialGradient id="${id}-ag3"><stop offset="0" stop-color="#5FD6A6" stop-opacity=".16"/><stop offset="1" stop-color="#5FD6A6" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}-vg"><stop offset="0" stop-color="#FFE9A8" stop-opacity=".75"/><stop offset=".35" stop-color="#FFC857" stop-opacity=".32"/><stop offset="1" stop-color="#FFC857" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}-fg"><stop offset="0" stop-color="#FFF6CF" stop-opacity=".95"/><stop offset=".4" stop-color="#FFD98A" stop-opacity=".4"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient>
      <linearGradient id="${id}-bm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE9A8" stop-opacity="0"/><stop offset=".5" stop-color="#FFC9DE" stop-opacity=".05"/><stop offset=".85" stop-color="#FFC9DE" stop-opacity=".14"/><stop offset=".97" stop-color="#FFF3C4" stop-opacity=".22"/><stop offset="1" stop-color="#FFF3C4" stop-opacity="0"/></linearGradient></defs>`;
    s += `<ellipse class="aurA" cx="${f1(W * .2)}" cy="${f1(H * .16)}" rx="${f1(W * .62)}" ry="${f1(Math.min(H * .15, 190))}" fill="url(#${id}-ag)"/><ellipse class="aurB" cx="${f1(W * .86)}" cy="${f1(H * .52)}" rx="${f1(W * .58)}" ry="${f1(Math.min(H * .2, 240))}" fill="url(#${id}-ag2)"/><ellipse class="aurC" cx="${f1(W * .3)}" cy="${f1(H * .88)}" rx="${f1(W * .6)}" ry="${f1(Math.min(H * .15, 200))}" fill="url(#${id}-ag3)"/>${stars}`;
    /* 行の区切りと階層名 */
    rows.forEach(r => { const y = r.y0 - 6; if (r.ri) s += `<path d="M18 ${f1(y)}H${W - 18}" stroke="${SEP}" stroke-width=".6" stroke-dasharray="2 5" opacity=".5"/>`; s += `<text x="22" y="${f1(y + 19)}" style="font:700 13px var(--sans);letter-spacing:.08em" fill="${YL}">${ROWS[r.ri][1]}</text>`; if (r.empty) s += `<text x="${W / 2}" y="${f1(r.empty)}" text-anchor="middle" style="font:500 13px var(--sans)" fill="${SEP}">まだありません</text>`; });
    /* 航路（上位 → 下位） */
    let route = '', flows = '';
    const edge = (A, B, lit) => { const my = (A.y + B.y) / 2, bow = (A.x < B.x ? 1 : -1) * 6, d = `M${f1(A.x)} ${f1(A.y + A.r * .85)}C${f1(A.x + bow)} ${f1(my)} ${f1(B.x - bow)} ${f1(my)} ${f1(B.x)} ${f1(B.y - B.r * .9 - 4)}`; const dl = (B.ri * .5 + .3).toFixed(2); if (lit) flows += `<path class="flow" d="${d}" fill="none" stroke="#FFF3C4" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="1.5 17" style="animation-delay:${(+dl + 1.6).toFixed(2)}s"/>`; route += lit ? `<path class="brush" pathLength="1" d="${d}" fill="none" stroke="${PK2}" stroke-width="3.4" stroke-linecap="round" opacity=".9" filter="url(#${id}-wb)" style="animation-delay:${dl}s"/><path class="brush b2" pathLength="1" d="${d}" fill="none" stroke="${YL}" stroke-width="1.1" stroke-linecap="round" opacity=".85" transform="translate(0 1.5)" style="animation-delay:${(+dl + .25).toFixed(2)}s"/>` : `<path d="${d}" fill="none" stroke="${SEP}" stroke-width="1.3" stroke-dasharray="1.5 6" stroke-linecap="round" opacity=".85"/>`; };
    const V = byLevel.vision[0];
    ['mid', 'year', 'month', 'week'].forEach(k => byLevel[k].forEach(it => { const P = it.parent ? pos[it.parent] : (k === 'mid' ? V : null); if (P) edge(P, it, it.pr.o > 0); }));
    /* 島 */
    let ink = '', pins = '', lbl = '', glows = '', marks = '', rings = '', fire = '';
    rows.forEach(r => r.list.forEach((it, j) => {
      const sd = (typeof it.id === 'number' ? it.id : 1) * 7 + r.ri * 31, rr = rng(sd), lit = it.pr.o > 0, rx = it.r, ry = it.r * .78;
      const path = blob(it.x, it.y, rx, ry, rr, 13);
      const dly = (r.ri * .5 + j * .08).toFixed(2);
      ink += `<g class="isl${lit ? ' lit' : ''}" style="animation-delay:${dly}s">`;
      if (lit) { glows += `<g class="glw" style="animation-delay:${dly}s"><circle cx="${f1(it.x)}" cy="${f1(it.y)}" r="${f1(rx * 1.9)}" class="gl" fill="url(#${id}-gl)"/></g>`; ink += `<path class="isl lit" d="${path}" fill="url(#${id}-iw${((typeof it.id === 'number' ? it.id : j) + r.ri) % 4})" stroke="${DK}" stroke-width="1.3" stroke-linejoin="round"/>`; const nh = Math.min(4, 1 + Math.floor(it.pr.o / 2)); for (let q = 0; q < nh; q++) { const a = rr() * 6.28, d = Math.sqrt(rr()) * .6; ink += hill(it.x + Math.cos(a) * rx * d, it.y + Math.sin(a) * ry * d - 1, .7 + rr() * .3); } }
      else ink += `<path d="${path}" fill="url(#${id}-dt)" stroke="${SEP}" stroke-width=".9" stroke-dasharray="2.5 3.5" opacity=".8"/>`;
      if (r.k === 'vision') {
        marks += `<path class="xmark" d="M${f1(it.x - 6)} ${f1(it.y - 5)}L${f1(it.x + 6)} ${f1(it.y + 6)}M${f1(it.x + 6)} ${f1(it.y - 6)}L${f1(it.x - 6)} ${f1(it.y + 5)}" stroke="${VER}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;
        /* 最終的な姿：金色の光・回る光の筋・広がる輪・きらめき */
        let rays = ''; for (let q = 0; q < 16; q++) { const a = q / 16 * 6.2832, w = .09, R1 = rx * 1.1, R2 = rx * (q % 2 ? 3.4 : 4.6); rays += `M${f1(it.x + Math.cos(a - w) * R1)} ${f1(it.y + Math.sin(a - w) * R1)}L${f1(it.x + Math.cos(a) * R2)} ${f1(it.y + Math.sin(a) * R2)}L${f1(it.x + Math.cos(a + w) * R1)} ${f1(it.y + Math.sin(a + w) * R1)}z`; }
        glows += `<circle class="vglow" cx="${f1(it.x)}" cy="${f1(it.y)}" r="${f1(rx * 3.6)}" fill="url(#${id}-vg)"/><path class="vrays" d="${rays}" fill="#FFD98A" fill-opacity=".1" style="transform-origin:${f1(it.x)}px ${f1(it.y)}px"/>`;
        [0, 1.7, 3.4].forEach(dd => { glows += `<circle class="vring" cx="${f1(it.x)}" cy="${f1(it.y)}" r="${f1(rx * 1.05)}" fill="none" stroke="#FFD98A" stroke-width="1.2" style="animation-delay:${dd}s"/>`; });
        [[-1.9, -1.3, 7], [1.8, -1.0, 5], [-1.4, 1.5, 4.5], [2.1, 1.2, 6], [0, -2.1, 5]].forEach((q, n) => { marks += `<path class="twk" d="${spark(it.x + q[0] * rx, it.y + q[1] * rx, q[2])}" fill="#FFF3C4" style="animation-delay:${(n * .7).toFixed(1)}s;transform-origin:${f1(it.x + q[0] * rx)}px ${f1(it.y + q[1] * rx)}px"/>`; });
      }
      /* 進み具合の輪（承認 / 登録）と、島のまわりを回る蛍 */
      if (it.pr.t) { const rr2 = rx * 1.32, fr = Math.min(1, it.pr.o / it.pr.t); rings += `<g class="rg" style="animation-delay:${dly}s"><circle cx="${f1(it.x)}" cy="${f1(it.y)}" r="${f1(rr2)}" fill="none" stroke="${SEP}" stroke-opacity=".4" stroke-width="1" stroke-dasharray="1.5 5"/>${fr > 0 ? `<circle class="arc" cx="${f1(it.x)}" cy="${f1(it.y)}" r="${f1(rr2)}" pathLength="1" fill="none" stroke="${YL}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="${fr.toFixed(3)} 2" transform="rotate(-90 ${f1(it.x)} ${f1(it.y)})" style="--f:${fr.toFixed(3)};animation-delay:${(+dly + .6).toFixed(2)}s"/>` : ''}</g>`; }
      if (lit) { const fq = rng(sd + 3), nf = 2 + Math.min(2, Math.floor(it.pr.o / 3)); for (let q = 0; q < nf; q++) { const R = rx * (1.2 + fq() * .55), du = 7 + fq() * 8; fire += `<g class="orb" style="transform-origin:${f1(it.x)}px ${f1(it.y)}px;animation-duration:${du.toFixed(1)}s;animation-delay:-${(fq() * du).toFixed(1)}s"><circle cx="${f1(it.x + R)}" cy="${f1(it.y)}" r="5" fill="url(#${id}-fg)"/><circle cx="${f1(it.x + R)}" cy="${f1(it.y)}" r="1.5" fill="#FFF6CF"/></g>`; } }
      ink += `</g>`;
      /* 旗：この島に紐づく行動（承認＝塗り／確認待ち＝白抜き／予定＝点線） */
      const acts = (o.actions || []).filter(a => (it.theme ? a.node_id === it.id : r.k === 'week' || r.k === 'month' || r.k === 'year' || r.k === 'mid' ? a.goal_id === it.id : false));
      acts.slice(0, 4).forEach((a, q) => { const ang = -2.4 + q * .8; pins += flag(it.x + Math.cos(ang + 1.6) * rx * .5, it.y + Math.sin(ang + 1.6) * ry * .4 + 5, a.status, q + j); });
      const ly = it.y + ry + 18;
      const sub = it.pr.t ? `${it.pr.o}/${it.pr.t}` : (r.k === 'vision' ? '' : '未着手');
      const key = (it.theme ? 't' : '') + it.id;
      const hit = inter ? ` class="node" tabindex="0" role="button" aria-label="${esc(it.title)}（${it.pr.t ? '承認' + it.pr.o + '件／全' + it.pr.t + '件' : '行動なし'}）" data-do="${it.theme ? 'mapNode' : 'isle'}" data-id="${it.id}"` : '';
      const tx = f1(it.x), nl = it.lines.length;
      lbl += `<g class="lbw" style="animation-delay:${(r.ri * .5 + .25).toFixed(2)}s"><g${hit}><rect x="${f1(it.x - it.cwc / 2)}" y="${f1(it.y - ry - 6)}" width="${f1(it.cwc)}" height="${f1(ry * 2 + 30 + nl * LH)}" fill="transparent"/><text x="${tx}" y="${f1(ly)}" text-anchor="middle" class="mp-t${r.k === 'vision' ? ' vt' : ''}" style="font:600 ${FS}px var(--serif)" fill="${r.k === 'vision' ? VER : INK}">${it.lines.map((ln, q) => `<tspan x="${tx}" dy="${q ? LH : 0}">${esc(ln)}</tspan>`).join('')}</text>${sub ? `<text x="${tx}" y="${f1(ly + (nl - 1) * LH + 17)}" text-anchor="middle" class="mp-s" style="font:600 12px var(--sans)" fill="${lit ? BLU : SEP}">${sub}</text>` : ''}</g></g>`;
    }));
    s += `${glows}<g filter="url(#${id}-wb)">${ink}${route}</g>${flows}${marks}${rings}${fire}${pins}${lbl}<rect class="beam" x="0" y="-90" width="${W}" height="90" fill="url(#${id}-bm)"/>`;
    s += `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="10" fill="none" stroke="${BLU}" stroke-opacity=".3" stroke-width="1"/>`;
    return `<svg class="mapsvg tree" viewBox="0 0 ${W} ${H}" role="group" aria-label="目標の島の図" xmlns="http://www.w3.org/2000/svg" style="aspect-ratio:${W} / ${H}">${s}</svg>`;
  };

  /* 画面幅に応じた縦横 */
  M.size = () => (innerWidth >= 760 ? { W: 760, H: 470 } : { W: 400, H: 600 });
  M.sheetStory = (goal, nodes, recent) => {
    const st = M.story(goal, nodes, recent).reverse();
    return Q.h`<div class="chron">${st.map(e => e.kind === 'chapter' ? Q.h`<h4 class="ch-h"><span>${e.no}</span>${e.name}</h4>` : Q.h`<p class="ch-p${e.kind === 'open' ? ' open' : ''}">${e.d ? Q.h`<time>${e.d}</time>` : ''}${e.text}</p>`)}</div>`;
  };
})();
