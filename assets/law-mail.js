/* 업무 분야별 법령 소식 — 주간 메일 신청란.
 * <div id="law-mail" data-tag="labor"></div> 자리에 그린다(data-tag 는 미리 골라 둘 분야, 없어도 됨).
 * 저장은 Supabase RPC law_mail_subscribe / law_mail_unsubscribe 로만 한다(표 직접 접근은 막혀 있음, supabase/schema-law-mail.sql).
 * 분야 id 는 scripts/build-law-radar.js 의 DOMAINS·RPC 의 목록과 같아야 한다. 동의 문구를 바꾸면 CONSENT 날짜와 RPC·privacy.html 도 같이 바꿀 것. */
(function () {
  var box = document.getElementById('law-mail');
  if (!box) return;
  var CONSENT = '2026-12-26';
  var TAGS = [['labor', '인사·노무'], ['safety', '안전·보건'], ['privacy', '개인정보·정보보안'], ['tax', '세무·회계'], ['contract', '계약·거래'],
    ['corp', '회사·자금'], ['build', '건설·부동산'], ['env', '환경·에너지'], ['food', '식품·위생'], ['health', '의료·복지'],
    ['logi', '운수·물류'], ['edu', '교육·보육'], ['ict', 'IT·통신·콘텐츠'], ['agri', '농림·수산'], ['public', '공공·행정']];
  var URL_ = 'https://oaivxaniwvxclzigiswr.supabase.co/rest/v1/rpc/';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9haXZ4YW5pd3Z4Y2x6aWdpc3dyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4NzY1NjYsImV4cCI6MjA5NTQ1MjU2Nn0.CEgk464VOiU7WG4AjhHeWDkSTk0A39_MBAWWZfIbw1U';

  var st = document.createElement('style');
  st.textContent = '#law-mail{border:1px solid var(--bd);border-radius:12px;background:var(--card);padding:18px;margin:26px 0;scroll-margin-top:16px}' +
    '#law-mail h2{margin:0 0 6px;padding:0;border:0;font-size:18px;color:var(--tx)}' +
    '#law-mail p{margin:0 0 12px;font-size:14px;line-height:1.65;color:var(--dim)}' +
    '#law-mail fieldset{border:0;margin:0 0 14px;padding:0;min-width:0;display:flex;flex-wrap:wrap;gap:8px}' +
    '#law-mail legend,#law-mail .lm-l{display:block;padding:0;margin:0 0 8px;font-size:14px;font-weight:600;color:var(--tx)}' +
    '#law-mail .lm-t{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 12px;border:1px solid var(--bd);border-radius:8px;font-size:14px;color:var(--tx);cursor:pointer}' +
    '#law-mail .lm-t:has(:checked){border-color:var(--ac)}' +
    '#law-mail input[type=checkbox]{width:16px;height:16px;margin:0;flex:none;accent-color:var(--ac)}' +
    '#law-mail .lm-r{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}' +
    '#law-mail input[type=email]{flex:1 1 220px;min-width:0;min-height:44px;padding:0 12px;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--tx);font:inherit;font-size:16px}' +
    '#law-mail button{min-height:44px;padding:0 18px;border-radius:8px;font:inherit;font-size:15px;font-weight:600;cursor:pointer}' +
    '#law-mail .lm-go{border:0;background:var(--brand,#5e6ad2);color:#fff}' +
    '#law-mail .lm-go:disabled{opacity:.6;cursor:default}' +
    '#law-mail .lm-off{border:1px solid var(--bd);background:none;color:var(--tx)}' +
    '#law-mail .lm-c{display:flex;gap:8px;align-items:flex-start;margin:0 0 12px;font-size:14px;line-height:1.55;color:var(--tx);cursor:pointer}' +
    '#law-mail .lm-c input{margin-top:3px}' +
    '#law-mail details{margin:0 0 12px;font-size:13px;color:var(--dim)}#law-mail summary{cursor:pointer;min-height:28px}' +
    '#law-mail details ul{margin:6px 0;padding-left:18px}#law-mail details li{margin:3px 0;font-size:13px}' +
    '#law-mail .lm-m{margin:0 0 12px;font-weight:600;color:var(--tx)}#law-mail .lm-m:empty{display:none}#law-mail .lm-m.bad{color:var(--red)}' +
    '#law-mail .lm-h{position:absolute;left:-9999px}';
  document.head.appendChild(st);

  box.innerHTML = '<h2>분야별 법령 소식, 주간 메일로 받기</h2>' +
    '<p>고른 분야에서 30일 안에 시행되는 법령을 매주 월요일 아침에 정리해 보내는 무료 메일입니다. 신청하면 한 시간 안에 확인 메일이 가고, 메일 속 버튼을 눌러야 시작됩니다.</p>' +
    '<form novalidate>' +
    '<fieldset><legend>받을 분야 (여러 개 선택)</legend>' +
    TAGS.map(function (t) { return '<label class="lm-t"><input type="checkbox" name="tag" value="' + t[0] + '"' + (t[0] === box.dataset.tag ? ' checked' : '') + '><span>' + t[1] + '</span></label>'; }).join('') +
    '</fieldset>' +
    '<label class="lm-l" for="lm-e">이메일</label>' +
    '<div class="lm-r"><input id="lm-e" type="email" name="email" autocomplete="email" inputmode="email" maxlength="120" placeholder="name@company.com" required>' +
    '<button class="lm-go" type="submit">신청하기</button></div>' +
    '<div class="lm-h" aria-hidden="true"><input type="text" name="website" tabindex="-1" autocomplete="off"></div>' +
    '<label class="lm-c"><input type="checkbox" name="ok"><span>개인정보 수집·이용에 동의합니다. 만 14세 이상입니다. (필수)</span></label>' +
    '<div class="lm-m" role="status" aria-live="polite"></div>' +
    '<details><summary>개인정보 수집·이용 안내</summary><ul>' +
    '<li>수집 항목: 이메일 주소, 고른 분야, 신청 시각</li>' +
    '<li>이용 목적: 주간 법령 메일 발송, 분야별 신청 수 파악</li>' +
    '<li>보유 기간: 해지하면 바로 삭제합니다. 확인하지 않은 신청은 6개월 뒤 삭제합니다.</li>' +
    '<li>메일 발송은 미국 회사 Resend(Plus Five Five, Inc.)에 맡깁니다. 메일을 보낼 때 이메일 주소와 메일 내용이 미국에 있는 이 회사 서버로 전송되어 보관됩니다. 원하지 않으면 신청하지 않거나 해지하면 됩니다.</li>' +
    '<li>동의하지 않아도 됩니다. 이 경우 메일은 받을 수 없지만 사이트는 그대로 이용할 수 있습니다.</li>' +
    '</ul><a href="/privacy">개인정보 처리방침</a></details>' +
    '<details><summary>신청 취소하기</summary><p style="margin:8px 0">신청한 주소를 위 이메일 칸에 적고 누르면 바로 삭제됩니다.</p><button class="lm-off" type="button">신청 취소</button></details>' +
    '</form>';

  var f = box.querySelector('form'), m = box.querySelector('.lm-m'), go = box.querySelector('.lm-go'), off = box.querySelector('.lm-off');
  var say = function (t, bad) { m.textContent = t; m.className = 'lm-m' + (bad ? ' bad' : ''); };
  var call = function (fn, body) {
    return fetch(URL_ + fn, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  };
  var mail = function () {
    var v = f.email.value.trim();
    if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(v)) return v;
    say('이메일 주소를 확인해 주세요.', true); f.email.focus(); return '';
  };
  var FAIL = '저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
  var WHY = { email: '이메일 주소를 확인해 주세요.', tags: '받을 분야를 하나 이상 골라 주세요.', busy: '신청이 몰려 있습니다. 내일 다시 시도해 주세요.' };

  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var tags = [].map.call(f.querySelectorAll('[name=tag]:checked'), function (x) { return x.value; });
    if (!tags.length) return say(WHY.tags, true);
    var v = mail(); if (!v) return;
    if (!f.ok.checked) { say('개인정보 수집·이용에 동의해 주세요.', true); f.ok.focus(); return; }
    if (f.website.value) return; // 사람에게 안 보이는 칸이 채워졌으면 자동 입력
    go.disabled = true; say('저장하는 중입니다.');
    call('law_mail_subscribe', { p_email: v, p_tags: tags, p_consent: CONSENT }).then(function (r) {
      if (!r.ok) return say(WHY[r.reason] || FAIL, true);
      say('신청했습니다. 한 시간 안에 가는 확인 메일에서 버튼을 눌러 주세요. 안 보이면 스팸함도 확인해 주세요.'); f.email.value = ''; f.ok.checked = false;
    }).catch(function () { say(FAIL, true); }).then(function () { go.disabled = false; });
  });
  off.addEventListener('click', function () {
    var v = mail(); if (!v) return;
    off.disabled = true;
    call('law_mail_unsubscribe', { p_email: v }).then(function () { say('신청 내역이 있었다면 삭제했습니다.'); f.email.value = ''; })
      .catch(function () { say('취소하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', true); }).then(function () { off.disabled = false; });
  });
  if (location.hash === '#law-mail') box.scrollIntoView();

  // 메일 속 링크(#lm-ok=토큰 확인 / #lm-off=토큰 해지). 메일 보안 검사가 링크를 미리 열어도 처리되지 않게 버튼을 눌러야 한다.
  function link() {
    var h = location.hash.match(/^#lm-(ok|off)=([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/);
    if (!h) return;
    history.replaceState(null, '', location.pathname + location.search); // 토큰을 주소창·방문 기록에 남기지 않는다
    var on = h[1] === 'ok', old = document.getElementById('lm-link'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'lm-link'; d.setAttribute('role', 'region'); d.setAttribute('aria-labelledby', 'lm-lt');
    d.style.cssText = 'border:1px solid var(--ac);border-radius:12px;background:var(--card);color:var(--tx);padding:18px;margin:16px 0;scroll-margin-top:16px';
    d.innerHTML = '<h2 id="lm-lt" style="margin:0 0 6px;padding:0;border:0;font-size:18px;color:var(--tx)">' + (on ? '주간 법령 메일 신청 확인' : '주간 법령 메일 해지') + '</h2>' +
      '<p role="status" aria-live="polite" style="margin:0 0 12px;font-size:14px;line-height:1.65">' + (on ? '아래 버튼을 누르면 신청이 확인됩니다.' : '아래 버튼을 누르면 메일이 중단되고 신청 정보가 바로 삭제됩니다.') + '</p>' +
      '<button type="button" style="min-height:44px;padding:0 18px;border:0;border-radius:8px;background:var(--brand,#5e6ad2);color:#fff;font:inherit;font-size:15px;font-weight:600;cursor:pointer">' + (on ? '신청 확인하기' : '해지하기') + '</button>';
    var top = document.querySelector('.wrap .top'); if (top) top.after(d); else box.before(d);
    var p = d.querySelector('p'), b = d.querySelector('button');
    b.addEventListener('click', function () {
      b.disabled = true; p.textContent = '처리하는 중입니다.';
      call('law_mail_token', { p_token: h[2], p_act: h[1] }).then(function (r) {
        b.remove();
        p.textContent = !r.ok ? '이미 해지했거나 만료된 링크입니다.' : on ? '신청이 확인됐습니다. 다음 주간 메일부터 보내 드립니다.' : '해지했습니다. 신청 정보도 삭제했습니다.';
      }).catch(function () { b.disabled = false; p.textContent = '처리하지 못했습니다. 잠시 뒤 다시 눌러 주세요.'; });
    });
    d.scrollIntoView();
  }
  link(); window.addEventListener('hashchange', link);
})();
