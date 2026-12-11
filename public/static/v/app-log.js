/* ProtaNyx 記録: 提出・フィードバック・ノート・セッション記録が1本の時系列に積み上がる */
(function () {
  'use strict';
  const { h, raw, $ } = Q, root = $('#root'), App = window.App; if (!App) return;
  const utc = s => (/Z$/.test(s) ? s : s.replace(' ', 'T') + 'Z');
  const jday = ts => new Date(new Date(utc(ts)).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
  const jtime = ts => new Date(new Date(utc(ts)).getTime() + 9 * 3600e3).toISOString().slice(11, 16);
  const KIND = { action: ['行動', 'sun'], note: ['週のノート', ''], report: ['月次レポート', ''], session: ['セッション', 'sea'], memo: ['メモ', ''] };

  const entry = it => {
    const k = KIND[it.kind] || KIND.memo, lit = it.kind === 'action' && it.decision === 'approved';
    return h`<article class="lg-i k-${it.kind}${lit ? ' lit' : ''}">
      <i class="lg-dot" aria-hidden="true">${lit ? raw(Q.starSvg()) : ''}</i>
      <div class="lg-c">
        <p class="lg-meta"><span class="tag ${k[1]}">${k[0]}</span><span>${jtime(it.ts)}</span>${it.node ? h`<span>・${it.node}</span>` : ''}${it.minutes ? h`<span>・${it.minutes}分</span>` : ''}</p>
        <h3 class="lg-t">${it.kind === 'note' ? it.title.slice(5).replace('-', '/') + ' 週のふり返り' : it.kind === 'report' ? +it.title.slice(5) + '月のふり返り' : it.title}</h3>
        ${it.body ? h`<p class="lg-b">${it.body}</p>` : ''}
        ${/^https?:\/\/[^\s]+$/i.test(it.url || '') ? h`<p class="lg-b"><a class="link" href="${it.url}" target="_blank" rel="noopener noreferrer">${it.url}</a></p>` : ''}
        ${it.img ? h`<button class="thumb" data-do="logImg" data-k="${it.img}">${raw(Q.ic.cam)} 写真を見る</button><div data-img></div>` : ''}
        ${it.comment ? h`<div class="lg-fb"><small>コーチから</small>${it.comment}</div>` : ''}
      </div></article>`;
  };

  App.views.log = () => {
    Q.mount(root, App.shell('log', h`<div class="pgh"><h1 class="h1">記録</h1><p class="mute" style="margin-top:6px">提出内容とコーチのコメントを時系列で表示します。</p></div><div id="lg-box"><div class="skel"></div></div>`));
    Q.get('/c/log').then(j => {
      const box = $('#lg-box'); if (!box) return;
      if (!j.ok) return Q.mount(box, App.empty('note', '読み込めませんでした。'));
      const c = j.count, groups = [];
      j.items.forEach(it => { const d = jday(it.ts), g = groups[groups.length - 1]; if (g && g.d === d) g.l.push(it); else groups.push({ d, l: [it] }); });
      Q.mount(box, h`<section class="card sun lg-sum"><div><p class="num">${c.submissions}<small>件</small></p><p class="mute">出した記録</p></div><div><p class="num">${c.feedback}<small>件</small></p><p class="mute">コーチのコメント</p></div><div><p class="num">${c.sessions}<small>回</small></p><p class="mute">セッション</p></div></section>
        ${groups.length ? h`<div class="lg">${groups.map(g => h`<section class="lg-day"><h2 class="lg-d">${Q.md(g.d)}</h2>${g.l.map(entry)}</section>`)}</div>` : App.empty('note', 'まだ記録はありません。アクションを提出すると、ここに残ります。')}`);
    });
  };
  App.acts.logImg = el => {
    const box = el.nextElementSibling; if (box.firstChild) { box.innerHTML = ''; return; }
    Q.get('/c/submissions/' + el.dataset.k + '/image').then(j => { if (j.ok && /^data:image\/(jpeg|png|webp);base64,/.test(j.image)) Q.mount(box, h`<img class="q-img" src="${j.image}" alt="提出した写真">`); else Q.toast('写真を読み込めませんでした', 'error'); });
  };
})();
