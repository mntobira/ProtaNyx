/* ProtaNyx — 節目の演出（承認で島が光る／週が変わると新しい海へ）。app-home.js のあとに読み込む */
(function () {
  'use strict';
  const { h, raw, $ } = Q;
  const store = () => (Q.demo && Q.demo.on ? window.sessionStorage : window.localStorage);
  const get = k => { try { return store().getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { store().setItem(k, v); } catch (e) {} };
  const who = () => (App.S && App.S.user ? App.S.user.id : 'x');

  /* ---- 承認：島が光って、星がひとつ増える ---- */
  const lightUp = (nodeId, title) => {
    const map = $('#hm-map'); if (!map) return;
    let el = nodeId != null ? map.querySelector('[data-do="mapNode"][data-id="' + nodeId + '"],[data-do="isle"][data-id="' + nodeId + '"]') : null;
    const m = map.getBoundingClientRect(), r = el ? el.getBoundingClientRect() : { left: m.left + m.width / 2 - 40, top: m.top + m.height / 2 - 40, width: 80, height: 80 };
    const cx = r.left + r.width / 2, cy = r.top + Math.min(r.height * .35, 70);
    const g = document.createElement('div'); g.className = 'isl-glow'; g.setAttribute('aria-hidden', 'true');
    g.style.left = cx + 'px'; g.style.top = cy + 'px'; document.body.appendChild(g);
    const s = document.createElement('div'); s.className = 'star-up'; s.setAttribute('aria-hidden', 'true'); s.style.left = cx + 'px'; s.style.top = cy + 'px'; s.innerHTML = Q.starSvg(); document.body.appendChild(s);
    if (Q.fx) { Q.fx.flash(cx, cy); setTimeout(() => Q.fx.lanterns(4, cx), 1300); Q.fx.spark(cx, cy, 16); setTimeout(() => Q.fx.spark(cx - 24, cy + 6, 8), 260); setTimeout(() => Q.fx.spark(cx + 26, cy - 6, 8), 480); }
    setTimeout(() => { g.remove(); s.remove(); }, 3200);
  };
  const approvedCheck = () => {
    const S = App.S; if (!S || !S.actions) return;
    const key = 'qappr:' + who(), now = S.actions.filter(a => a.status === 'approved').map(a => a.id), prev = get(key);
    set(key, JSON.stringify(now));
    if (prev == null) return;
    let old; try { old = new Set(JSON.parse(prev)); } catch (e) { return; }
    const fresh = S.actions.filter(a => a.status === 'approved' && !old.has(a.id));
    if (!fresh.length) return;
    const a = fresh[0];
    setTimeout(() => {
      lightUp(a.node_id, a.title);
      Q.toast(fresh.length > 1 ? fresh.length + '件が承認されました。島に星が灯ります' : '承認されました。「' + (a.node_title || '島') + '」に星が灯ります');
    }, 900);
  };

  /* ---- 週が変わった：新しい海へ（幕が上がって、新しい週の名前が出る） ---- */
  const newSea = S => {
    const o = document.createElement('div'); o.className = 'newsea'; o.setAttribute('role', 'status');
    o.innerHTML = '<div class="ns-in"><p class="eyebrow" style="justify-content:center">新しい週がはじまりました</p><h2 class="ns-t">新しい海へ</h2><p class="ns-d">' + Q.esc(Q.md(S.weekStart) + ' 〜 ' + Q.md(S.weekEnd)) + '</p>' + (Q.fx ? Q.fx.ship('ns-ship') : '') + '</div><i class="ns-w a"></i><i class="ns-w b"></i>';
    document.body.appendChild(o); if (Q.fx) { Q.fx.sky(o, 4); Q.fx.motes(o, 30); }
    const end = () => { o.classList.add('out'); setTimeout(() => o.remove(), 700); };
    o.addEventListener('click', end); setTimeout(end, Q.reduced ? 1800 : 3400);
  };
  const weekCheck = () => {
    const S = App.S; if (!S || !S.weekStart) return;
    const key = 'qwk:' + who(), prev = get(key); set(key, S.weekStart);
    if (prev && prev < S.weekStart && !$('.tour') && !$('.sheet-wrap')) setTimeout(() => newSea(S), 500);
  };

  /* ---- 開いたとき：目標の言葉が、ひとときだけ浮かぶ（セッションごとに1回。さわれば消える） ---- */
  const intro = () => {
    const S = App.S, box = $('#hm-map'); if (!S || !box || Q.reduced || !S.goal || (App.tourDue && App.tourDue())) return;
    if ($('.op')) return void setTimeout(intro, 700); // 開幕の映像が終わってから
    const key = 'qintro:' + who(); if (window.sessionStorage.getItem(key)) return;
    if ($('.tour') || $('.sheet-wrap') || $('.newsea') || $('.ob')) return;
    try { window.sessionStorage.setItem(key, '1'); } catch (e) {}
    const o = document.createElement('div'); o.className = 'hm-intro'; o.setAttribute('aria-hidden', 'true');
    o.innerHTML = '<small>あなたの航海</small><p>' + Q.esc(S.goal) + '</p>'; document.body.appendChild(o); Q.fx.dream && Q.fx.dream(o);
    const t = setTimeout(() => o.remove(), 5200);
    o.addEventListener('click', () => { clearTimeout(t); o.remove(); });
  };

  const hv = App.views.home;
  App.views.home = function () {
    hv.apply(this, arguments);
    setTimeout(intro, 350);
    if (!App._fxDone || App._fxDone !== JSON.stringify([App.S.weekStart, (App.S.actions || []).filter(a => a.status === 'approved').length])) {
      App._fxDone = JSON.stringify([App.S.weekStart, (App.S.actions || []).filter(a => a.status === 'approved').length]);
      const later = () => ($('.op') ? setTimeout(later, 700) : (weekCheck(), approvedCheck()));
      later();
    }
  };
  App.fx = { lightUp, newSea };
})();
