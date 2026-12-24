/* 페이지 번역 버튼 — 별도 영어 페이지 대신, 보고 있는 페이지 전체를 브라우저 내장 번역(Translator API)으로 바꾼다.
   모든 페이지에 apply-hud.js 가 넣는다(관제 화면 eye.html 은 직접). 글은 이용자 기기 안에서 번역되고 밖으로 나가지 않는다.
   지원: 크롬·엣지 최신판. 안 되는 브라우저에서는 브라우저 자체 번역 메뉴 위치를 안내한다. 고른 언어는 다음 페이지에서도 이어진다. */
(function () {
  if (window.__pkTr) return; window.__pkTr = 1;
  var KEY = 'politik:tr', LANGS = [['en', 'English'], ['ja', '日本語'], ['zh', '中文(简体)']];
  var HAN = /[가-힣]/, INLINE = /^(SPAN|B|STRONG|EM|I|SMALL|MARK|TIME|SUP|SUB|U|S|ABBR|CITE|Q)$/;
  var SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE|PRE|SVG|IFRAME|CANVAS|TEMPLATE)$/i;
  var on = '', tr = null, log = [], mine = new WeakSet(), cache = new Map(), attrs = [], title0 = '', busy = false, again = false, timer = 0, run = 0, mo = null;
  var store = function (v) { try { if (v === undefined) return localStorage.getItem(KEY) || ''; v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) {} return ''; };

  var css = document.createElement('style');
  css.textContent = '.tr-btn{font:500 13px/1 inherit;font-family:inherit;height:30px;padding:0 9px;margin-right:8px;border:1px solid var(--bd,var(--border,var(--line,#8886)));border-radius:8px;background:none;color:inherit;cursor:pointer;white-space:nowrap;vertical-align:middle}' +
    '.tr-pop{position:fixed;z-index:9999;width:min(270px,calc(100vw - 24px));box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid #8885;background:#fff;color:#1c2230;font-size:14px;line-height:1.55;text-align:left;box-shadow:0 8px 28px #0004}' +
    '.tr-pop.tr-dark{background:#1b1d24;color:#e8eaf0}.tr-pop[hidden]{display:none}' +
    '.tr-pop button{display:block;width:100%;min-height:40px;padding:0 10px;border:0;border-radius:7px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}' +
    '@media(max-width:760px){header.top .wrap .tr-btn{margin:0 0 0 auto!important}header.top .wrap .nav{order:3}}' +
    '.tr-pop button:hover,.tr-pop button[aria-pressed=true]{background:#8883}.tr-pop p{margin:6px 10px;font-size:12.5px;opacity:.85}';
  document.head.appendChild(css);
  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'tr-btn'; btn.textContent = '🌐 번역';
  btn.setAttribute('translate', 'no'); btn.setAttribute('aria-label', '페이지 번역 · Translate this page'); btn.setAttribute('aria-expanded', 'false');
  var pop = document.createElement('div'); pop.className = 'tr-pop'; pop.hidden = true; pop.setAttribute('translate', 'no');
  LANGS.concat([['', '한국어 (원문)']]).forEach(function (l) {
    var b = document.createElement('button'); b.type = 'button'; b.dataset.l = l[0]; b.lang = l[0] || 'ko'; b.textContent = l[1];
    b.onclick = function () { l[0] ? start(l[0], true) : stop(); }; pop.appendChild(b);
  });
  var msg = document.createElement('p'); msg.setAttribute('role', 'status'); pop.appendChild(msg);
  var NOTE = 'Machine translation by your browser. The Korean text is the original.';
  var HELP = 'This browser cannot translate from this button. Use its own menu instead — iPhone Safari: page menu in the address bar → Translate. Chrome, Edge, Samsung Internet: ⋮ or ≡ menu → Translate. · 이 브라우저에서는 버튼 번역이 안 됩니다. 브라우저 메뉴의 번역을 써 주세요.';

  var nav = document.querySelector('.nav-stats'), top = document.querySelector('header.top .wrap') || document.querySelector('.top'), tt = document.querySelector('#theme-toggle, .top .tt');
  if (tt) tt.parentNode.insertBefore(btn, tt);
  else if (nav || top) { btn.style.marginLeft = '8px'; (nav || top).appendChild(btn); }
  else { btn.style.cssText = 'position:absolute;top:10px;right:6px;z-index:50'; document.body.appendChild(btn); }
  document.body.appendChild(pop);
  function show(v) {
    pop.hidden = !v; btn.setAttribute('aria-expanded', String(v)); if (!v) return;
    var bg = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [255, 255, 255]).map(Number); // 화면마다 테마 표시가 달라 실제 배경색으로 판단
    pop.classList.toggle('tr-dark', bg[3] === 0 ? document.documentElement.getAttribute('data-theme') === 'dark' : bg[0] + bg[1] + bg[2] < 380);
    var r = btn.getBoundingClientRect(), w = pop.offsetWidth;
    pop.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.right - w)) + 'px'; pop.style.top = r.bottom + 6 + 'px';
    pop.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.l === on)); });
  }
  btn.onclick = function () { if (pop.hidden) msg.textContent = 'Translator' in self ? NOTE : HELP; show(pop.hidden); };
  document.addEventListener('click', function (e) { if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) show(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) { show(false); btn.focus(); } });
  addEventListener('scroll', function () { if (!pop.hidden) show(false); }, { passive: true });

  // 문장 단위로 모은다. 글 사이에 낀 굵은 글씨·줄바꿈 방지 span 은 한 문장으로 합쳐야 번역이 조각나지 않는다. 링크·버튼·id 있는 칸은 그대로 두고 안쪽만 번역.
  function plain(n) {
    if (n.nodeType === 3) return true;
    return n.nodeType === 1 && INLINE.test(n.tagName) && !n.id && !n.onclick && n.getAttribute('translate') !== 'no' && getComputedStyle(n).display === 'inline' && [].every.call(n.childNodes, plain);
  }
  function collect(el, out) {
    if (SKIP.test(el.tagName) || el === pop || el === btn || el.getAttribute('translate') === 'no' || el.isContentEditable) return;
    if (!HAN.test(el.textContent)) return;
    var kids = [].slice.call(el.childNodes), mixed = kids.some(function (n) { return n.nodeType === 3 && n.data.trim(); }), g = [];
    var flush = function () {
      var s = g.map(function (n) { return n.textContent; }).join('');
      if (g.length && HAN.test(s) && !(g.length === 1 && mine.has(g[0]))) out.push({ nodes: g, s: s }); g = [];
    };
    kids.forEach(function (n) {
      if (n.nodeType === 3 && !mine.has(n) && (mixed || n.data.trim())) g.push(n);
      else if (n.nodeType === 1 && mixed && plain(n)) g.push(n);
      else { flush(); if (n.nodeType === 1) collect(n, out); }
    });
    flush();
  }
  async function say(s) {
    var k = s.replace(/\s+/g, ' ').trim(); if (!cache.has(k)) cache.set(k, await tr.translate(k));
    return (/^\s/.test(s) ? ' ' : '') + cache.get(k) + (/\s$/.test(s) ? ' ' : '');
  }
  async function pass() {
    if (busy) { again = true; return; } busy = true; var id = run;
    try {
      do {
        again = false; var list = []; collect(document.body, list);
        // 지금 보이는 곳부터
        list.forEach(function (u) { var p = u.nodes[0].parentElement.getBoundingClientRect(); u.o = p.bottom < 0 ? 1e6 - p.top : !p.width ? 2e6 : p.top; });
        list.sort(function (a, b) { return a.o - b.o; });
        for (var i = 0; i < list.length; i++) {
          var u = list[i], out = ''; if (id !== run) return;
          try { out = await say(u.s); } catch (e) { continue; }
          if (id !== run) return;
          if (!u.nodes.every(function (n) { return n.isConnected && n.parentNode === u.nodes[0].parentNode; }) || u.nodes.map(function (n) { return n.textContent; }).join('') !== u.s) { again = true; continue; }
          var t = document.createTextNode(out); mine.add(t); u.nodes[0].parentNode.insertBefore(t, u.nodes[0]);
          u.nodes.forEach(function (n) { n.remove(); }); log.push({ t: t, nodes: u.nodes });
          if (i % 10 === 0) btn.textContent = '🌐 ' + Math.round(i / list.length * 100) + '%';
        }
        var ph = document.querySelectorAll('input[placeholder]');
        for (var j = 0; j < ph.length; j++) if (HAN.test(ph[j].placeholder)) { var p0 = ph[j].placeholder, q = await say(p0).catch(function () { return p0; }); if (id !== run) return; if (q !== p0) { attrs.push([ph[j], p0]); ph[j].placeholder = q; } }
        if (HAN.test(document.title)) { var d0 = document.title, d1 = await say(d0).catch(function () { return d0; }); if (id !== run) return; title0 = d0; document.title = d1; }
      } while (again && id === run);
      btn.textContent = '🌐 ' + on.toUpperCase();
    } finally { busy = false; if (id !== run && on) pass(); }
  }
  function undo() {
    run++; if (mo) mo.disconnect(); clearTimeout(timer);
    log.reverse().forEach(function (x) { if (x.t.isConnected) x.t.replaceWith.apply(x.t, x.nodes); }); log = [];
    attrs.forEach(function (a) { a[0].placeholder = a[1]; }); attrs = [];
    if (title0) document.title = title0; title0 = ''; cache = new Map(); document.documentElement.lang = 'ko';
    if (tr) { try { tr.destroy(); } catch (e) {} } tr = null; on = '';
  }
  function stop() { asked++; undo(); store(''); btn.textContent = '🌐 번역'; show(false); }
  var asked = 0;
  async function start(l, byUser) {
    var me = ++asked, wait = 0;
    // 엔진이 없는데 기능 이름만 있는 브라우저는 응답 없이 멈춘다 — 20초 동안 진행이 없으면 안내를 띄우고, 뒤늦게 준비되면 그때 번역한다
    var watch = function () { clearTimeout(wait); wait = setTimeout(function () { if (me === asked) msg.textContent = HELP; }, 20000); };
    if (!('Translator' in self)) { if (byUser) msg.textContent = HELP; return; }
    var opt = { sourceLanguage: 'ko', targetLanguage: l };
    try {
      // 누른 직후에 만들어야 언어 자료를 내려받을 수 있다(이용자 동작 필요). 자동 이어가기는 이미 받아 둔 언어만.
      if (!byUser && await Translator.availability(opt) !== 'available') return;
      if (byUser) { msg.textContent = 'Preparing…'; watch(); }
      opt.monitor = function (m) { m.addEventListener('downloadprogress', function (e) { if (me === asked && byUser) { watch(); msg.textContent = 'Downloading language data ' + Math.round(e.loaded * 100) + '%'; } }); };
      var made = await Translator.create(opt); clearTimeout(wait);
      if (me !== asked) { made.destroy(); return; }
      if (on) undo(); tr = made; on = l; store(l); document.documentElement.lang = l === 'zh' ? 'zh-Hans' : l;
    } catch (e) { clearTimeout(wait); if (byUser && me === asked) msg.textContent = HELP; return; }
    show(false); btn.textContent = '🌐 …';
    // 앱 화면은 나중에 그려지는 내용이 있어 바뀔 때마다 이어서 번역
    mo = new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(pass, 250); });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true }); pass();
  }
  if (store()) start(store(), false);
})();
