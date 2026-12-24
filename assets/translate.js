/* 영어 전환 버튼 — 미리 번역해 둔 글(data/i18n/en/*.json)로 페이지 전체를 바꾼다. 외부 번역 서비스·브라우저 기능을 쓰지 않는다.
   모든 페이지에 apply-hud.js 가 넣는다(관제 화면 eye.html 은 직접). 사전은 공통 1개 + 페이지별 1개이고 scripts/i18n.js 가 만든다.
   사전에 없는 글은 한국어 그대로 둔다. 숫자·날짜만 달라진 문구는 같은 번역 틀을 다시 쓴다. 고른 언어는 다음 페이지에서도 이어진다. */
(function () {
  if (window.__pkTr) return; window.__pkTr = {};
  var KEY = 'politik:tr', HAN = /[가-힣]/, INLINE = /^(SPAN|B|STRONG|EM|I|SMALL|MARK|TIME|SUP|SUB|U|S|ABBR|CITE|Q)$/;
  var SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE|PRE|SVG|IFRAME|CANVAS|TEMPLATE)$/i;
  var on = false, dict = null, forms = null, log = [], mine = new WeakSet(), attrs = [], title0 = '', timer = 0, mo = null, asked = 0;
  var store = function (v) { try { if (v === undefined) return localStorage.getItem(KEY) || ''; v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) {} return ''; };

  // ── 버튼
  var css = document.createElement('style');
  css.textContent = '.tr-btn{font-size:13px;line-height:1;font-weight:500;font-family:inherit;height:30px;padding:0 10px;margin-right:8px;border:1px solid var(--bd,var(--border,var(--line,#8886)));border-radius:8px;background:none;color:inherit;cursor:pointer;white-space:nowrap;vertical-align:middle}' +
    '@media(max-width:760px){header.top .wrap .tr-btn{margin:0 0 0 auto!important}header.top .wrap .nav{order:3}}';
  document.head.appendChild(css);
  var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'tr-btn'; btn.setAttribute('translate', 'no');
  function label() { btn.textContent = on ? '한국어' : 'English'; btn.lang = on ? 'ko' : 'en'; btn.setAttribute('aria-label', on ? '한국어로 보기' : 'View this page in English'); }
  label();
  var nav = document.querySelector('.nav-stats'), top = document.querySelector('header.top .wrap') || document.querySelector('.top'), tt = document.querySelector('#theme-toggle, .top .tt');
  if (tt) tt.parentNode.insertBefore(btn, tt);
  else if (nav || top) { btn.style.marginLeft = '8px'; (nav || top).appendChild(btn); }
  else { btn.style.cssText = 'position:absolute;top:10px;right:6px;z-index:50'; document.body.appendChild(btn); }
  btn.onclick = function () { on ? stop() : start(); };

  // ── 사전
  var MON = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  var DAY = { '월요일': 'Monday', '화요일': 'Tuesday', '수요일': 'Wednesday', '목요일': 'Thursday', '금요일': 'Friday', '토요일': 'Saturday', '일요일': 'Sunday' };
  var TOK = /\d{4}년 \d{1,2}월 \d{1,2}일|\d{1,2}월 \d{1,2}일|\d{4}년 \d{1,2}월|\d{1,2}월(?![가-힣])|[월화수목금토일]요일|\d[\d,.]*\d|\d/g;
  function en(t) {
    var m; if (DAY[t]) return DAY[t];
    if ((m = t.match(/^(\d{4})년 (\d+)월 (\d+)일$/))) return MON[m[2] - 1] + ' ' + m[3] + ', ' + m[1];
    if ((m = t.match(/^(\d+)월 (\d+)일$/))) return MON[m[1] - 1] + ' ' + m[2];
    if ((m = t.match(/^(\d{4})년 (\d+)월$/))) return MON[m[2] - 1] + ' ' + m[1];
    if ((m = t.match(/^(\d+)월$/))) return MON[m[1] - 1];
    return t;
  }
  var kind = function (t) { return DAY[t] ? '\u0001w' : /^\d{4}년 .*일$/.test(t) ? '\u0001f' : /일$/.test(t) ? '\u0001d' : /^\d{4}.*월$/.test(t) ? '\u0001m' : /월$/.test(t) ? '\u0001o' : '\u0001n'; };
  function form(s) { return s.replace(TOK, kind); }
  function addForm(k, v) {
    var ts = k.match(TOK); if (!ts) return; var f = form(k); if (forms.has(f)) return;
    var seen = {}, out = v;
    for (var i = 0; i < ts.length; i++) {
      var e = en(ts[i]); if (seen[e]) return; seen[e] = 1;
      var re = new RegExp('(^|[^\\d,.])' + e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\d]|[,.]\\d)'), n = out.replace(re, '$1\u0002' + String.fromCharCode(0xE000 + i));
      if (n === out || re.test(n)) return; out = n;   // 번역문에 정확히 한 번 나올 때만 틀로 쓴다
    }
    if (/\d/.test(out)) return;
    forms.set(f, out);
  }
  function base(k) {
    var v = dict.get(k), ts; if (v !== undefined) return v;
    if (!HAN.test(k)) return k;
    if (!(ts = k.match(TOK))) return;
    if (ts[0] === k) { v = en(k); return v === k ? undefined : v; }
    var f = forms.get(form(k)); if (f) return f.replace(/\u0002([\uE000-\uF8FF])/g, function (_, c) { return en(ts[c.charCodeAt(0) - 0xE000]); });
  }
  // 통째로 없으면 가운뎃점으로 나눠 조각이 모두 있을 때만 잇는다('황운하 조국혁신당 · 93건' 처럼 이름이 앞에 붙은 칸 포함)
  function part(k) {
    var v = base(k), m; if (v !== undefined) return v;
    if ((m = k.match(/^([가-힣]{2,4}) (.+)$/)) && (v = dict.get(m[1])) && (m = base(m[2])) !== undefined) return v + ', ' + m;
  }
  function look(s) {
    var k = s.replace(/\s+/g, ' ').trim(), v = part(k), sep, p;
    if (v === undefined && (sep = k.indexOf(' · ') > 0 ? ' · ' : k.indexOf('·') > 0 ? '·' : '')) {
      p = k.split(sep).map(part); if (p.every(function (x) { return x !== undefined; })) v = p.join(' · ');
    }
    return v === undefined ? null : (/^\s/.test(s) ? ' ' : '') + v + (/\s$/.test(s) ? ' ' : '');
  }
  function get(n) { return fetch('/data/i18n/en/' + encodeURIComponent(n) + '.json', { cache: 'no-cache' }).then(function (r) { return r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : {}; }); }
  function load() {
    if (dict) return Promise.resolve();
    var p = decodeURIComponent(location.pathname), name = document.getElementById('view') ? '_app' : p.indexOf('/law/') === 0 ? '_law' : p.indexOf('/law-radar/') === 0 ? 'law-radar' : p.indexOf('/mp/') === 0 ? '_mp' : document.querySelector('.shell .holo') || p === '/' ? 'eye' : (p.split('/').pop() || 'index').replace(/\.html$/, '');
    return Promise.all([get('_common'), get(name)]).then(function (a) {
      dict = new Map(); forms = new Map();
      [a[1], a[0]].forEach(function (o) { Object.keys(o).forEach(function (k) { if (!dict.has(k)) dict.set(k, o[k]); }); });
      dict.forEach(function (v, k) { addForm(k, v); });
      if (!Object.keys(a[0]).length) { dict = null; throw new Error('no dictionary'); }
    });
  }

  // ── 문장 모으기. 글 사이에 낀 굵은 글씨·줄바꿈 방지 span 은 한 문장으로 합친다. 링크·버튼·id 있는 칸은 그대로 두고 안쪽만.
  function plain(n) {
    if (n.nodeType === 3) return true;
    return n.nodeType === 1 && INLINE.test(n.tagName) && !n.id && !n.onclick && n.getAttribute('translate') !== 'no' && getComputedStyle(n).display === 'inline' && [].every.call(n.childNodes, plain);
  }
  function collect(el, out) {
    if (SKIP.test(el.tagName) || el === btn || el.getAttribute('translate') === 'no' || el.isContentEditable) return;
    if (!HAN.test(el.textContent)) return;
    if (el.dataset.en) { out.push({ nodes: [].slice.call(el.childNodes), s: el.textContent, en: el.dataset.en }); return; } // 생성기가 영어를 함께 적어 둔 칸(의원 페이지)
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
  var units = window.__pkTr.units = function () { var l = []; collect(document.body, l); return l.filter(function (u) { return !u.en; }).map(function (u) { return u.s.replace(/\s+/g, ' ').trim(); }); }; // scripts/i18n.js 의 추출용
  window.__pkTr.missing = function () { return units().filter(function (s) { return !dict || look(s) === null; }); };

  function pass() {
    if (!on) return; var list = []; collect(document.body, list);
    list.forEach(function (u) {
      var out = u.en || look(u.s); if (out === null) return;
      var t = document.createTextNode(out); mine.add(t); u.nodes[0].parentNode.insertBefore(t, u.nodes[0]);
      u.nodes.forEach(function (n) { n.remove(); }); log.push({ t: t, nodes: u.nodes });
    });
    document.querySelectorAll('input[placeholder]').forEach(function (i) { var v = HAN.test(i.placeholder) && look(i.placeholder); if (v) { attrs.push([i, i.placeholder]); i.placeholder = v; } });
    if (HAN.test(document.title)) { var h = document.querySelector('main h1, h1'), v = look(document.title) || (h && !HAN.test(h.textContent) && h.textContent.trim() + ' | Korea Patch Notes'); if (v) { title0 = document.title; document.title = v; } }
    if (mo) mo.takeRecords();
  }
  function start() {
    var me = ++asked; btn.disabled = true;
    load().then(function () {
      if (me !== asked) return; on = true; store('en'); document.documentElement.lang = 'en'; label();
      // 앱 화면은 나중에 그려지는 내용이 있어 바뀔 때마다 이어서 바꾼다
      mo = new MutationObserver(function () { if (!timer) timer = setTimeout(function () { timer = 0; pass(); }, 60); }); // 미루기만 하면 숫자가 계속 움직이는 화면에서 영영 안 바뀐다
      pass(); mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    }).catch(function () { btn.textContent = 'Unavailable'; setTimeout(label, 2500); }).then(function () { btn.disabled = false; });
  }
  function stop() {
    asked++; on = false; store(''); if (mo) mo.disconnect(); mo = null; clearTimeout(timer); timer = 0;
    log.reverse().forEach(function (x) { if (x.t.isConnected) x.t.replaceWith.apply(x.t, x.nodes); }); log = [];
    attrs.forEach(function (a) { a[0].placeholder = a[1]; }); attrs = [];
    if (title0 && !HAN.test(document.title)) document.title = title0; title0 = '';
    document.documentElement.lang = 'ko'; label();
  }
  if (store() === 'en') start(); else if (store()) store('');
})();
