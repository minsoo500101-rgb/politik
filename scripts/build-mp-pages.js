#!/usr/bin/env node
/**
 * 22대 국회의원 정적 페이지 — 국회 OPEN API → mp/<의원코드>.html (현역 전원) · mp.html(명단) · sitemap-mp.xml
 *
 * 왜: /m/<코드>는 앱 화면이라 서버가 index.html 을 그대로 준다. 자바스크립트를 실행하지 않는 검색·AI 봇에게는
 *     의원 299명 페이지가 모두 홈으로 보였다(2026-12-23 서치콘솔 색인 4쪽). 앱 화면은 그대로 두고 본문이 담긴 HTML 을 따로 만든다.
 * 자료: 국회 OPEN API 두 개뿐 — 의원 인적사항(약력은 의원이 국회에 낸 것) · 22대 발의 법률안 전체.
 *       politicians.json(자체 DB)의 직책·경력은 낡은 값이 있어 쓰지 않는다. 대표발의는 이름이 아니라 의원코드(RST_MONA_CD)로 잇는다.
 * 매일 돌아도 내용이 같은 페이지는 다시 쓰지 않는다(<!-- mp:해시:날짜 -->) — 커밋과 lastmod 가 실제 변경만 말하게.
 * 받은 자료가 모자라면 아무것도 쓰지 않고 실패한다. 뒤이어 extract-css.js · apply-hud.js 를 돌린다.
 *
 * 사용: node scripts/build-mp-pages.js
 */
const fs = require('fs'), path = require('path');
const { ROOT, BASE, esc, page, write, crumbs } = require('./lib/static-page');
const OUT = path.join(ROOT, 'mp');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const KEY = process.env.ASSEMBLY_API_KEY || (read('index.html').match(/const API_KEY\s*=\s*'([^']+)'/) || [])[1];
const API = 'https://open.assembly.go.kr/portal/openapi/';
const nf = (n) => Number(n).toLocaleString('ko-KR');
const jong = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 > 0; };

async function get(ep, p, size) {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(`${API}${ep}?KEY=${KEY}&Type=json&pIndex=${p}&pSize=${size}&AGE=22`, { signal: AbortSignal.timeout(40000) });
      const n = (await r.json())[ep];
      if (!n) throw new Error('응답 형식');
      return { total: n[0].head[0].list_total_count, rows: n[1].row };
    } catch (e) { if (k >= 3) throw new Error(`${ep} ${p}쪽: ${e.message}`); await new Promise((r) => setTimeout(r, 1500 * (k + 1))); }
  }
}
async function all(ep) {
  const first = await get(ep, 1, 1000), rows = first.rows.slice(), pages = Math.ceil(first.total / 1000);
  let p = 2;
  await Promise.all(Array.from({ length: 4 }, async () => { while (p <= pages) rows.push(...(await get(ep, p++, 1000)).rows); }));
  return { total: first.total, rows };
}
(async () => {
  const [mem, bil] = await Promise.all([get('nwvrqwxyaytdsfvhu', 1, 400), all('nzmimeepazxkubdpn')]);
  const M = mem.rows, B = [...new Map(bil.rows.map((b) => [b.BILL_ID, b])).values()];
  if (M.length < 280 || M.length !== mem.total || B.length < bil.total * 0.995) throw new Error(`자료 부족: 의원 ${M.length}/${mem.total} · 법안 ${B.length}/${bil.total}`);
  if (JSON.stringify(M).includes('\uFFFD')) throw new Error('깨진 글자');
  const id = new Map(M.map((m) => [m.MONA_CD, m])), S = new Map(M.map((m) => [m.MONA_CD, { lead: [], co: 0, w: {} }]));
  const codes = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
  for (const b of B) {
    const L = codes(b.RST_MONA_CD), P = codes(b.PUBL_MONA_CD).filter((x) => !L.includes(x));
    for (const l of L) { const s = S.get(l); if (!s) continue; s.lead.push(b); for (const p of P) if (id.has(p)) s.w[p] = (s.w[p] || 0) + 1; }
    for (const p of P) if (S.has(p)) S.get(p).co++;
  }
  const dic = (l) => Object.assign({}, ...['_app', '_common'].map((f) => { try { return JSON.parse(read(`data/i18n/${l}/${f}.json`)); } catch { return {}; } }));
  const EN = dic('en'), CJ = { ja: dic('ja'), zh: dic('zh') };
  const nameCJ = Object.fromEntries(['ja', 'zh'].map((l) => [l, JSON.parse(read(`content/i18n/names.${l}.json`))])); // 동명이인은 '이름|한자' 로 구분
  const arts = JSON.parse(read('data/articles.json')).items;
  const nameCount = {}; M.forEach((m) => { nameCount[m.HG_NM] = (nameCount[m.HG_NM] || 0) + 1; });
  const done = (r) => /^(원안가결|수정가결)$/.test(r || '');
  const billA = (b) => `<a href="https://likms.assembly.go.kr/bill/billDetail.do?billId=${esc(b.BILL_ID)}" target="_blank" rel="noopener">${esc(b.BILL_NAME)}</a>`;
  const chip = (c, n) => { const m = id.get(c); return `<a href="/mp/${c}.html">${esc(m.HG_NM)} <span>${esc(m.POLY_NM)}${n ? ` · ${nf(n)}건` : ''}</span></a>`; };
  fs.mkdirSync(OUT, { recursive: true });
  let changed = 0; const urls = [];
  for (const m of M) {
    const c = m.MONA_CD, s = S.get(c), nm = m.HG_NM, url = `/mp/${c}.html`;
    const L = s.lead.sort((a, b) => (b.PROPOSE_DT || '').localeCompare(a.PROPOSE_DT || '') || b.BILL_NO.localeCompare(a.BILL_NO));
    const R = {}; L.forEach((b) => { const k = b.PROC_RESULT || '심사 중'; R[k] = (R[k] || 0) + 1; });
    const pass = L.filter((b) => done(b.PROC_RESULT)), alt = (R['대안반영폐기'] || 0) + (R['수정안반영폐기'] || 0);
    const top = (f) => { const o = {}; L.forEach((b) => { const k = f(b); if (k) o[k] = (o[k] || 0) + 1; }); return Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')); };
    const cmt = top((b) => b.COMMITTEE).slice(0, 6), laws = top((b) => b.BILL_NAME.replace(/\s*(일부|전부)개정법률안.*$/, '').replace(/\s*\(.*$/, '')).filter((x) => x[1] > 1).slice(0, 8);
    const joint = L.filter((b) => codes(b.RST_MONA_CD).length > 1).length;
    const mates = Object.entries(s.w).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
    const myC = String(m.CMITS || m.CMIT_NM || '').split(',').map((x) => x.trim()).filter(Boolean);
    const same = M.filter((x) => x !== m && myC[0] && String(x.CMITS || x.CMIT_NM || '').split(',').map((y) => y.trim()).includes(myC[0])).slice(0, 12);
    const car = String(m.MEM_TITLE || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 25);
    const rel = arts.filter((a) => (a.people || []).includes(c)).slice(0, 6);
    const area = m.ORIG_NM || m.ELECT_GBN_NM || '', dis = nameCount[nm] > 1 ? `(${area})` : '';
    const eun = jong('의원') ? '은' : '는';
    const title = `${nm} 의원${dis} ${L.length ? `대표발의 법안 ${nf(L.length)}건·약력` : '약력·의정활동'} | 22대 국회 ${m.POLY_NM}`;
    const lead = `${nm} 의원${eun} ${m.POLY_NM} 소속 ${m.REELE_GBN_NM} 국회의원이다(${area}).${myC.length ? ` ${myC.join('·')} 소속이다.` : ''} ${L.length ? `22대 국회에서 법률안 ${nf(L.length)}건을 대표발의했다.` : `22대 국회에서 대표발의로 등록된 법률안은 없고, ${nf(s.co)}건의 공동발의에 참여했다.`}${L.length ? ` 이 가운데 ${nf(pass.length)}건이 본회의에서 가결됐고, ${nf(alt)}건은 내용이 위원회 대안 등에 반영됐다.` : ''}`;
    // 영어 버튼(assets/translate.js)이 쓸 문장 — 숫자·소속이 의원마다 달라 사전 대신 칸에 함께 적는다. 모르는 지역구·위원회 이름이 있으면 비워 두고 한국어로 둔다.
    const areaE = EN[area.trim()], partyE = EN[m.POLY_NM], cE = myC.map((x) => EN[x]), reE = { 초선: 'first-term', 재선: 'second-term' }[m.REELE_GBN_NM] || `${parseInt(m.REELE_GBN_NM, 10)}-term`;
    const nmE = EN[nm] || String(m.ENG_NM || '').toLowerCase().replace(/(^|[\s-])\S/g, (x) => x.toUpperCase()), cnt = (n, w) => `${nf(n)} ${w}${n === 1 ? '' : 's'}`;
    const okE = areaE && partyE && nmE && !/NaN/.test(reE), en = (t) => (okE && t ? ` data-en="${esc(t)}"` : '');
    const leadE = `${nmE} is a ${reE} member of the National Assembly from the ${partyE} (${areaE}).${myC.length && cE.every(Boolean) ? ` Committees: ${cE.join('; ')}.` : ''} ${L.length ? `Lead-sponsored ${cnt(L.length, 'bill')} in the 22nd National Assembly. Of these, ${nf(pass.length)} passed in plenary and the content of ${nf(alt)} was reflected in committee alternatives or similar bills.` : `Has no registered lead-sponsored bills in the 22nd National Assembly and co-sponsored ${cnt(s.co, 'bill')}.`}`;
    // 일본어·중국어도 같은 방식. 이름은 국회 자료의 한자(사전에 정리된 것), 없으면 사전의 표기를 쓴다.
    const cj = {};
    for (const l of ['ja', 'zh']) {
      const D = CJ[l], a = D[area.trim()], p = D[m.POLY_NM], n = nameCJ[l][`${nm}|${m.HJ_NM}`] || (nameCount[nm] > 1 ? '' : nameCJ[l][nm]), t = m.REELE_GBN_NM === '초선' ? 1 : m.REELE_GBN_NM === '재선' ? 2 : parseInt(m.REELE_GBN_NM, 10), c2 = myC.map((x) => D[x]), y = (m.BTH_DATE || '').slice(0, 4);
      if (!a || !p || !n || !t) continue;
      const has = myC.length && c2.every(Boolean), k = nf(L.length), k2 = nf(pass.length), k3 = nf(alt), k4 = nf(s.co);
      cj[l] = l === 'ja' ? { h: `${n} 議員`, m: (d) => `${p} · ${a} · 当選${t}回${y ? ` · ${y}年生まれ` : ''} · データ最終更新 ${d}`, l: `${n}議員は${p}所属、当選${t}回の国会議員(${a})。${has ? `所属委員会は${c2.join('、')}。` : ''}${L.length ? `第22代国会で法律案${k}件を代表発議した。このうち${k2}件が本会議で可決され、${k3}件は内容が委員会の代案などに反映された。` : `第22代国会で代表発議として登録された法律案はなく、${k4}件の共同発議に加わった。`}` }
        : { h: `${n} 议员`, m: (d) => `${p} · ${a} · 当选${t}次${y ? ` · ${y}年出生` : ''} · 数据最后更新 ${d}`, l: `${n}是${p}所属国会议员（${a}），当选${t}次。${has ? `所属委员会：${c2.join('、')}。` : ''}${L.length ? `在第22届国会牵头提出法案${k}件，其中${k2}件在全体会议通过，${k3}件的内容被纳入委员会替代案等。` : `在第22届国会没有登记的牵头提案，参与联署${k4}件。`}` };
    }
    const at = (f) => Object.entries(cj).map(([l, o]) => ` data-${l}="${esc(f(o))}"`).join('');
    const make = (d) => page({
      url, title, desc: lead.slice(0, 170), tag: '<!-- mp -->',
      ld: [{ '@context': 'https://schema.org', '@type': 'ProfilePage', url: BASE + url, inLanguage: 'ko', dateModified: d, mainEntity: { '@type': 'Person', name: nm, alternateName: [m.HJ_NM, m.ENG_NM].filter(Boolean), jobTitle: '제22대 국회의원', affiliation: { '@type': 'Organization', name: m.POLY_NM }, memberOf: { '@type': 'Organization', name: '대한민국 국회' }, url: BASE + url } }, crumbs(['홈', '/'], ['22대 국회의원', '/mp.html'], [nm, url])],
      body: `<div class="top"><a href="/">대한민국 패치노트</a> · <a href="/mp.html">22대 국회의원 명단</a></div>
<h1${en(`Rep. ${nmE}`)}${at((o) => o.h)}>${esc(nm)} 의원<small>${esc([m.HJ_NM, m.ENG_NM].filter(Boolean).join(' · '))}</small></h1>
<div class="meta"${en(`${partyE} · ${areaE} · ${reE}${m.BTH_DATE ? ` · born ${m.BTH_DATE.slice(0, 4)}` : ''} · Data last changed ${d}`)}${at((o) => o.m(d))}>${esc([m.POLY_NM, area, m.REELE_GBN_NM, (m.BTH_DATE || '').slice(0, 4) && (m.BTH_DATE || '').slice(0, 4) + '년생'].filter(Boolean).join(' · '))}<br>자료가 마지막으로 바뀐 날 ${d}</div>
<div class="lead"${en(leadE)}${at((o) => o.l)}>${esc(lead)}</div>
<div class="kpis"><div class="kpi"><div class="n">${nf(L.length)}</div><div class="l">대표발의</div></div><div class="kpi"><div class="n">${nf(pass.length)}</div><div class="l">본회의 가결</div></div><div class="kpi"><div class="n">${nf(alt)}</div><div class="l">대안 등에 반영</div></div><div class="kpi"><div class="n">${nf(s.co)}</div><div class="l">공동발의 참여</div></div></div>
${L.length ? `<h2>대표발의 법안은 어떻게 처리됐나</h2>
<div class="t"><table><tr><th>처리 결과</th><th class="r">건수</th></tr>${Object.entries(R).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<tr><td>${esc(k)}</td><td class="r">${nf(n)}</td></tr>`).join('')}</table></div>
<p class="note">'대안반영폐기'는 법안 내용이 위원회 대안에 합쳐지면서 원래 안은 폐기 처리됐다는 뜻으로, 부결과 다르다. '심사 중'은 아직 처리 결과가 등록되지 않은 법안이다.${joint ? ` 여러 의원이 함께 대표발의한 ${nf(joint)}건이 포함돼 있다.` : ''} 발의 건수만으로 의정활동의 질을 판단할 수는 없다.</p>` : ''}
${pass.length ? `<h2>본회의에서 가결된 대표발의 법안</h2>
<div class="t"><table><tr><th>발의일</th><th>법안</th><th>결과</th></tr>${pass.slice(0, 20).map((b) => `<tr><td class="d">${esc(b.PROPOSE_DT)}</td><td>${billA(b)}</td><td class="d">${esc(b.PROC_RESULT)}</td></tr>`).join('')}</table></div><p class="note">본회의 가결을 기준으로 했다. 가결 뒤 대통령의 재의요구 등으로 시행되지 않은 법안이 있을 수 있다.${pass.length > 20 ? ` 최근 발의 순 20건이며 전체는 ${nf(pass.length)}건이다.` : ''}</p>` : ''}
${L.length ? `<h2>최근 대표발의한 법안</h2>
<div class="t"><table><tr><th>발의일</th><th>법안 · 소관 위원회</th></tr>${L.slice(0, 15).map((b) => `<tr><td class="d">${esc(b.PROPOSE_DT)}</td><td>${billA(b)}<br><span class="note">${esc(b.COMMITTEE || '소관 위원회 미정')}</span></td></tr>`).join('')}</table></div>` : ''}
${cmt.length ? `<h2>어느 분야 법안을 많이 냈나</h2>
<div class="t"><table><tr><th>소관 위원회</th><th class="r">대표발의</th></tr>${cmt.map(([k, n]) => `<tr><td>${esc(k)}</td><td class="r">${nf(n)}</td></tr>`).join('')}</table></div>${laws.length ? `<p>두 번 이상 발의한 법률: ${laws.map(([k, n]) => `${esc(k)} ${nf(n)}건`).join(', ')}.</p>` : ''}` : ''}
${mates.length ? `<h2>대표발의 법안에 자주 참여한 의원</h2><div class="ch">${mates.map(([x, n]) => chip(x, n)).join('')}</div>` : ''}
${car.length ? `<h2>약력</h2><ul class="c">${car.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
${rel.length ? `<h2>관련 기사</h2><ul class="c">${rel.map((a) => `<li><a href="${esc(a.url)}">${esc(a.title)}</a> <span class="note">${esc(a.date)}</span></li>`).join('')}</ul>` : ''}
${same.length ? `<h2>${esc(myC[0])} 소속 의원</h2><div class="ch">${same.map((x) => chip(x.MONA_CD)).join('')}</div>` : ''}
<p style="margin-top:26px"><a href="/m/${c}">앱 화면에서 활동 그래프·사진 보기</a></p>`,
    });
    const r = write(`mp/${c}.html`, make); if (r.changed) changed++;
    urls.push([url, r.date]);
  }
  // 명단
  const parties = Object.entries(M.reduce((o, m) => { (o[m.POLY_NM] = o[m.POLY_NM] || []).push(m); return o; }, {})).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'ko'));
  const pl = (D, f) => parties.every(([p]) => D[p]) ? parties.map(([p, x]) => f(D[p], x.length)) : null;
  const hubT = { en: ((v) => v && `The 22nd National Assembly has ${M.length} sitting members: ${v.join(', ')}. They have sponsored ${nf(B.length)} bills in total. Select a name to see lead-sponsored bills, their outcomes and career history.`)(pl(EN, (p, n) => `${p} ${n}`)),
    ja: ((v) => v && `第22代国会の現職議員は${M.length}人。${v.join('、')}。議員が発議した法律案は計${nf(B.length)}件。名前を選ぶと、代表発議した法案と処理結果、略歴を見られる。`)(pl(CJ.ja, (p, n) => `${p}${n}人`)),
    zh: ((v) => v && `第22届国会现任议员共${M.length}人：${v.join('、')}。议员提出的法案共${nf(B.length)}件。点击姓名可查看其牵头提出的法案、处理结果和履历。`)(pl(CJ.zh, (p, n) => `${p}${n}人`)) };
  const hubL = Object.entries(hubT).filter((x) => x[1]).map(([l, v]) => ` data-${l}="${esc(v)}"`).join('');
  const hub = write('mp.html', (d) => page({
    url: '/mp.html', tag: '<!-- mp -->', title: `22대 국회의원 ${M.length}명 명단 — 정당·지역구·대표발의 법안 | 대한민국 패치노트`,
    desc: `22대 국회 현역 의원 ${M.length}명의 정당, 지역구, 대표발의 건수. 이름을 누르면 대표발의 법안과 처리 결과, 약력을 볼 수 있다. 국회 OPEN API 자료.`,
    ld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `22대 국회의원 ${M.length}명 명단`, url: BASE + '/mp.html', inLanguage: 'ko', dateModified: d }, crumbs(['홈', '/'], ['22대 국회의원', '/mp.html'])],
    body: `<div class="top"><a href="/">대한민국 패치노트</a> · <a href="/analysis.html">분석·기록</a></div>
<h1>22대 국회의원 ${M.length}명</h1><div class="meta">자료가 마지막으로 바뀐 날 ${d}</div>
<div class="lead"${hubL}>22대 국회 현역 의원은 ${M.length}명이다. ${parties.map(([p, x]) => `${esc(p)} ${x.length}명`).join(', ')}이다. 의원들이 발의한 법률안은 모두 ${nf(B.length)}건이다. 이름을 누르면 대표발의 법안과 처리 결과, 약력을 볼 수 있다.</div>
<p class="note">오른쪽 숫자는 22대 국회에서 대표발의한 법률안 수다. 보궐선거 등으로 임기를 늦게 시작한 의원은 건수가 적을 수 있다.</p>
${parties.map(([p, x]) => `<h2>${esc(p)} ${x.length}명</h2><div class="t"><table><tr><th>이름</th><th>지역구</th><th>선수</th><th class="r">대표발의</th></tr>${x.sort((a, b) => a.HG_NM.localeCompare(b.HG_NM, 'ko')).map((m) => `<tr><td><a href="/mp/${m.MONA_CD}.html">${esc(m.HG_NM)}</a></td><td>${esc(m.ORIG_NM || m.ELECT_GBN_NM)}</td><td class="d">${esc(m.REELE_GBN_NM)}</td><td class="r">${nf(S.get(m.MONA_CD).lead.length)}</td></tr>`).join('')}</table></div>`).join('\n')}`,
  }));
  // 의원직을 떠난 사람의 페이지는 '현역' 설명이 틀리게 되므로 지운다(이 생성기가 만든 파일만)
  let gone = 0;
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.html') && !id.has(f.slice(0, -5)) && /<!-- mp:/.test(fs.readFileSync(path.join(OUT, f), 'utf8'))) { fs.unlinkSync(path.join(OUT, f)); gone++; }
  fs.writeFileSync(path.join(ROOT, 'sitemap-mp.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[['/mp.html', hub.date], ...urls.sort((a, b) => a[0].localeCompare(b[0]))].map(([u, d]) => `  <url><loc>${BASE}${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  console.log(`✅ 의원 ${M.length}명 · 법안 ${nf(B.length)}건 — 바뀐 페이지 ${changed}, 삭제 ${gone}, 명단 ${hub.changed ? '갱신' : '그대로'}`);
})().catch((e) => { console.error('❌ ' + e.message); process.exit(1); });
