/* ProtaNyx — ロゴと空状態の小さな絵（細線・ピンク） */
(function () {
  'use strict';
  const A = (Q.art = {});
  const INK = '#E9E6F4', BLU = '#FFD98A', SLT = '#8F96B6';
  A.logo = () => '<img class="logo" src="/static/v/logo-128.png" width="30" height="30" alt="">';
  const wrap = d => `<svg viewBox="0 0 104 84" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const E = {
    star: wrap(`<path d="M52 8L62 32L88 34L68 51L74 76L52 62L30 76L36 51L16 34L42 32z" stroke-opacity=".85"/><path d="M52 18L58 34L74 35L62 45" stroke="${BLU}"/><path d="M12 70H92" stroke="${SLT}" stroke-dasharray="2 4"/>`),
    note: wrap(`<rect x="24" y="10" width="56" height="64" rx="4"/><path d="M34 26H70M34 38H70M34 50H58" stroke="${SLT}"/><path d="M62 56l14 -14l6 6l-14 14l-8 2z" stroke="${BLU}"/>`),
    people: wrap(`<circle cx="38" cy="30" r="10"/><path d="M18 70c0-12 9-20 20-20s20 8 20 20"/><circle cx="68" cy="34" r="8" stroke="${BLU}"/><path d="M60 62c2-8 8-12 14-12c8 0 14 6 14 14" stroke="${BLU}"/>`),
    chat: wrap(`<path d="M16 16H88V56H44L28 70V56H16z"/><path d="M28 30H76M28 42H60" stroke="${SLT}"/>`),
    lock: wrap(`<rect x="28" y="38" width="48" height="34" rx="5"/><path d="M38 38V28a14 14 0 0 1 28 0v10"/><circle cx="52" cy="55" r="3.4" stroke="${BLU}"/>`),
  };
  A.empty = kind => E[kind] || E.star;
})();
