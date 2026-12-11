/* patchkr 홈(시안 C) — /data/eye.json(매일 build-eye-data.js) · /data/risk-indicators.json 으로 채운다.
   글은 모두 textContent 로 넣는다(데이터는 글자, 마크업 아님). 데이터를 못 받으면 HTML 에 적힌 값이 그대로 남는다. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var el = function (tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  var md = function (d) { var m = String(d || '').match(/(\d{4})-?(\d{2})-?(\d{2})/); return m ? (+m[2]) + '.' + (+m[3]) : ''; };
  var mdKo = function (d) { var m = String(d || '').match(/(\d{4})-?(\d{2})-?(\d{2})/); return m ? (+m[2]) + '월 ' + (+m[3]) + '일' : ''; };
  var PARTY = { '더불어민주당': 'var(--accent)', '국민의힘': 'var(--ink-2)' };
  var get = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); };

  Promise.allSettled([get('/data/eye.json'), get('/data/risk-indicators.json')]).then(function (res) {
    var e = res[0].status === 'fulfilled' ? res[0].value : null;
    var risk = res[1].status === 'fulfilled' ? res[1].value : null;
    if (e) fillEye(e);
    if (risk) fillRisk(risk);
  });

  function fillEye(e) {
    var issues = (e.issues || []).slice(0, 8);
    var lead = e.lead || issues[0]; // e.lead = data/home-pin.json 으로 고정한 중요 사안(기한 내일 때만 들어 있다)
    if (lead) {
      $('#h-when').textContent = mdKo(lead.d) + (e.lead ? ' · 중요 사안' : ' · 가장 최근 사안');
      $('#h-title').textContent = lead.tt;
      $('#h-sub').textContent = lead.sub || '';
      $('#h-go').href = lead.href;
    }
    if (e.generatedAt) $('#live').lastChild.textContent = mdKo(e.generatedAt) + ' 자동 갱신';
    if (e.laws) $('#k-laws').textContent = (e.laws.soon30 || 0).toLocaleString('ko-KR');
    if (e.yoon && e.yoon.summary) $('#k-yoon').textContent = e.yoon.summary.final + ' / ' + e.yoon.summary.total;

    var ul = $('#issues'); ul.textContent = '';
    issues.forEach(function (it) {
      var li = el('li'), a = el('a'); a.href = it.href;
      a.appendChild(el('span', 'd', md(it.d)));
      var t = el('span', 't', it.tt); if (it.pin) t.insertBefore(el('em', 'pin', '중요'), t.firstChild); if (it.sub) t.appendChild(el('small', null, it.sub)); a.appendChild(t);
      a.appendChild(el('span', 'v', it.big || ''));
      li.appendChild(a); ul.appendChild(li);
    });
    $('#issues-n').textContent = issues.length + '건';

    var laws = (e.laws && e.laws.next) || [];
    var lu = $('#laws'); lu.textContent = '';
    laws.slice(0, 5).forEach(function (l) {
      var li = el('li'); li.appendChild(el('span', null, l.name)); li.appendChild(el('span', 'dom', l.dom || '')); lu.appendChild(li);
    });
    if (laws[0]) $('#laws-h').textContent = '시행 임박 · ' + mdKo(laws[0].ef);
    if (e.laws) $('#laws-all').textContent = '전체 ' + (e.laws.total || 0).toLocaleString('ko-KR') + '건';

    var seats = Object.entries(e.seats || {}).sort(function (a, b) { return b[1] - a[1]; });
    var total = seats.reduce(function (s, x) { return s + x[1]; }, 0);
    if (total) {
      $('#seat-h').textContent = '22대 국회 ' + total + '석';
      var bar = $('#seatbar'); bar.textContent = '';
      var major = seats.filter(function (x) { return PARTY[x[0]]; }), rest = seats.filter(function (x) { return !PARTY[x[0]]; });
      var restN = rest.reduce(function (s, x) { return s + x[1]; }, 0);
      major.forEach(function (x) { var i = el('i'); i.style.flex = x[1]; i.style.background = PARTY[x[0]]; i.title = x[0] + ' ' + x[1]; bar.appendChild(i); });
      if (restN) { var i = el('i'); i.style.flex = restN; i.style.background = 'var(--line-2)'; i.title = '그 외 ' + restN; bar.appendChild(i); }
      var sl = $('#seatlist'); sl.textContent = '';
      seats.forEach(function (x) { sl.appendChild(el('span', null, x[0] + ' ' + x[1])); });
    }
  }

  function fillRisk(r) {
    var ind = r.indicators || [];
    var red = ind.filter(function (i) { return i.signal === 'red'; }).length;
    $('#k-risk').textContent = red + ' / ' + ind.length;
    var pick = ['tfr', 'household_debt', 'potential_growth', 'national_debt'];
    var box = $('#ind'); box.textContent = '';
    pick.forEach(function (id) {
      var i = ind.find(function (x) { return x.id === id; }); if (!i) return;
      var d = el('div', i.signal || ''); d.appendChild(el('b', null, (i.value || '') + (i.unit && i.unit !== '명' ? i.unit : '')));
      d.appendChild(document.createTextNode(i.label || id)); box.appendChild(d);
    });
  }
})();
