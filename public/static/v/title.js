/* ProtaNyx — タイトル画面：開幕の再生。背景の海は sea.js。app-fx.js のあと、boot.js の前に読み込む */
(function () {
  'use strict';
  if (!window.App || !App.welcome || !window.Q) return;
  const orig = App.welcome; let opened = false;

  /* ---- 開幕の映像は opening.js。終わるまで中身は待ち、そのあと題字から順に浮かぶ ---- */
  const enhance = () => {
    const wrap = document.querySelector('.welcome-wrap'); if (!wrap) return;
    const stage = () => wrap.classList.remove('t-wait');
    const play = () => { wrap.classList.add('t-wait'); window.scrollTo(0, 0); try { localStorage.setItem('qop', new Date().toDateString()); } catch (e) {} Q.fx.opening(stage); };
    if (!Q.fx.opening || Q.reduced) return;
    const foot = wrap.querySelector('.welcome > .body > .mute');
    if (foot && Q.sea) { const p = document.createElement('p'); p.className = 'sea-hint'; p.textContent = '海・空・舟に、そっとふれてみてください'; foot.after(p); }
    if (foot) { const b = document.createElement('button'); b.type = 'button'; b.className = 'link op-again'; b.textContent = 'オープニングをもう一度見る'; b.addEventListener('click', play); (wrap.querySelector('.sea-hint') || foot).after(b); }
    if (opened) return;
    opened = true; let seen = false; try { seen = !!sessionStorage.getItem('qtitle'); sessionStorage.setItem('qtitle', '1'); } catch (e) {}
    if (!seen) play();
  };
  App.welcome = function () { const r = orig.apply(this, arguments); try { enhance(); } catch (e) { if (window.console) console.error(e); } return r; };
})();
