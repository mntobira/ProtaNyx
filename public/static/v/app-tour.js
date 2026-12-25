/* ProtaNyx — はじめのガイド（目標→一歩→星 の流れを、4枚で見せる）。初回だけ自動で出る。あとから「使い方」で見られる */
(function () {
  'use strict';
  const { h, raw, $ } = Q;
  const KEY = 'qtour1';
  const store = () => (Q.demo && Q.demo.on ? window.sessionStorage : window.localStorage);
  const seen = () => { try { return !!store().getItem(KEY); } catch (e) { return true; } };
  const mark = () => { try { store().setItem(KEY, '1'); } catch (e) {} };
  App.tourSeen = mark;
  App.tourDue = () => !seen() && !!App.S && !App.S.actions.length;

  const isl = (lit) => `<svg class="tr-isl${lit ? ' lit' : ''}" viewBox="0 0 160 110" aria-hidden="true"><defs><linearGradient id="tg${lit ? 1 : 0}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC9DE"/><stop offset=".55" stop-color="#FF8DB7"/><stop offset="1" stop-color="#B5497A"/></linearGradient></defs>
    <path d="M12 84c12-34 36-54 68-54s56 20 68 54z" fill="url(#tg${lit ? 1 : 0})" stroke="#24103F" stroke-width="2.4" stroke-linejoin="round" ${lit ? '' : 'opacity=".45" stroke-dasharray="5 5"'}/>
    <path d="M90 32V10" stroke="#F4EEF6" stroke-width="3" stroke-linecap="round"/><path d="M90 10l22 7-22 8z" fill="#FFC857"/>
    ${lit ? '<path class="tr-st a" d="M40 20l3 7 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1z" fill="#FFC857"/><path class="tr-st b" d="M126 40l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill="#FFB3CF"/><path class="tr-st c" d="M20 52l2 4 4 1-3 3 1 4-4-2-3 2 1-4-3-3 4-1z" fill="#A98BFF"/>' : '<text x="80" y="70" text-anchor="middle" fill="#FFB3CF" style="font:600 26px var(--latin)">?</text>'}</svg>`;

  const SL = [
    { k: '1 / 4', t: '行きたい島を決める', b: 'なりたい姿が あなたの目的地です。大きな夢でなくて大丈夫です。「英語で友だちと話したい」くらいで始められます。', art: () => Q.fx.sea('目的地の島') },
    { k: '2 / 4', t: '決めるのは2つだけ', b: '「何をするか」と「いつやるか」。この2つで行動が決まります。ほかは あとから変えられます。', art: () => `<div class="tr-form" aria-hidden="true"><p><i>1</i><b>やること</b><span>英単語を20個、声に出して覚える</span></p><p><i>2</i><b>いつ</b><span>今夜 21:00</span></p></div>` },
    { k: '3 / 4', t: 'やったら出して、星を灯す', b: 'やったあとは 写真か一言を出します。コーチが承認したら 島に星が灯ります。決めた行動は カレンダーにも入ります。', art: () => isl(true) },
    { k: '4 / 4', t: 'さあ、最初の一歩へ', b: '1分で決められます。まずは今日できる小さなことで大丈夫です。', art: () => Q.fx.ship('tr-ship') },
  ];

  let cur = 0;
  const draw = box => {
    const s = SL[cur], last = cur === SL.length - 1;
    Q.mount(box, h`<div class="tr-art">${raw(s.art())}</div>
      <p class="eyebrow" style="justify-content:center">${s.k}</p>
      <h2 class="tr-t" id="tr-t">${s.t}</h2><p class="tr-b">${s.b}</p>
      <div class="tr-dots" aria-hidden="true">${SL.map((_, i) => h`<i class="${i === cur ? 'on' : ''}"></i>`)}</div>
      <div class="tr-foot">${last ? h`<button class="btn pri block" data-do="tourGo">${raw(Q.ic.plus)} 最初の行動を決める</button><button class="btn ghost block" data-do="tourSkip">あとで</button>`
        : h`<button class="btn pri block" data-do="tourNext">次へ ${raw(Q.ic.arrow)}</button><button class="btn ghost block" data-do="tourSkip">スキップ</button>`}</div>`);
    if (Q.fx && s.k === '1 / 4') { const e = box.querySelector('.sea'); if (e) setTimeout(() => e.classList.add('go'), 80); }
    const f = box.querySelector('.btn.pri'); if (f && !('ontouchstart' in window)) f.focus();
  };
  const close = () => { const o = $('.tour'); if (o) { o.classList.add('out'); setTimeout(() => o.remove(), 260); } document.removeEventListener('keydown', key); mark(); };
  const key = e => { if (e.key === 'Escape') close(); };
  App.tour = () => {
    if ($('.tour')) return; cur = 0;
    const o = document.createElement('div'); o.className = 'tour'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'tr-t');
    o.innerHTML = '<div class="tour-in"></div>'; document.body.appendChild(o); Q.fx.sky(o, 5); Q.fx.dream && Q.fx.dream(o);
    draw(o.querySelector('.tour-in')); document.addEventListener('keydown', key);
  };
  App.acts.tour = () => App.tour();
  App.acts.tourNext = () => { cur = Math.min(SL.length - 1, cur + 1); draw($('.tour-in')); };
  App.acts.tourSkip = () => close();
  App.acts.tourGo = () => { close(); setTimeout(() => App.acts.addAction(null), 280); };

  /* 初回だけ、ホームの上に出す（初期設定の直後は、行動を決める画面を優先するので出さない） */
  const hv = App.views.home;
  App.views.home = function () {
    hv.apply(this, arguments);
    if (!seen() && App.S && !App.S.actions.length && !$('.sheet-wrap')) setTimeout(() => { if (!seen() && !$('.sheet-wrap')) App.tour(); }, 700);
  };
})();
