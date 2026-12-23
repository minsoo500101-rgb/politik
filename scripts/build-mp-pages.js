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
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'mp'), BASE = 'https://patchkr.com';
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const KEY = process.env.ASSEMBLY_API_KEY || (read('index.html').match(/const API_KEY\s*=\s*'([^']+)'/) || [])[1];
const API = 'https://open.assembly.go.kr/portal/openapi/';
const TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nf = (n) => Number(n).toLocaleString('ko-KR');
const jong = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 > 0; };
const KO = '<style id="ko-type">' + read('assets/ko-type.css').trim() + '</style>';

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
const CSS = `:root{--bg:#fff;--card:#f8fafc;--bd:#e5e7eb;--tx:#1f2937;--dim:#6b7280;--ac:#4c56b8}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);line-height:1.7}.wrap{max-width:760px;margin:0 auto;padding:16px 18px 80px}a{color:var(--ac)}.top{font-size:14px}.top a{text-decoration:none}h1{font-size:28px;line-height:1.35;margin:18px 0 4px}h1 small{font-size:15px;color:var(--dim);font-weight:400;margin-left:8px}.meta{font-size:14px;color:var(--dim)}.lead{background:var(--card);border:1px solid var(--bd);border-radius:10px;padding:14px 16px;margin:16px 0}.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0}.kpi{background:var(--card);border:1px solid var(--bd);border-radius:10px;padding:13px 8px;text-align:center}.kpi .n{font-size:21px;color:var(--ac)}.kpi .l{font-size:13px;color:var(--dim)}h2{font-size:19px;margin:32px 0 8px}.t{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--bd);vertical-align:top}th{color:var(--dim);font-weight:500}td.r,th.r{text-align:right;white-space:nowrap}td.d{white-space:nowrap;color:var(--dim)}ul.c{list-style:none;margin:0;padding:0;font-size:14.5px}ul.c li{padding:5px 0;border-bottom:1px solid var(--bd)}.ch{display:flex;flex-wrap:wrap;gap:8px}.ch a{display:inline-flex;align-items:center;min-height:40px;padding:0 12px;border:1px solid var(--bd);border-radius:8px;text-decoration:none;font-size:14px;gap:6px}.ch span{color:var(--dim);font-size:13px}.note{font-size:13px;color:var(--dim)}footer{margin-top:34px;border-top:1px solid var(--bd);padding-top:12px;font-size:13px;color:var(--dim)}@media(max-width:560px){.kpis{grid-template-columns:1fr 1fr}h1{font-size:25px}}`;
const page = ({ url, title, desc, ld, body, tag }) => `<!doctype html><html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${BASE}${url}">
<meta name="robots" content="index,follow">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1352114558631968" crossorigin="anonymous"></script>
<meta property="og:type" content="profile"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${BASE}${url}"><meta property="og:image" content="${BASE}/og-image.png"><meta property="og:site_name" content="대한민국 패치노트"><meta name="twitter:card" content="summary_large_image">
${ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n')}
<script>try{var t=localStorage.getItem('politik:theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme:dark)').matches))document.documentElement.setAttribute('data-theme','dark')}catch(e){}</script>
<style>${CSS}</style>${KO}<script defer src="/_vercel/insights/script.js"></script></head><body><div class="wrap">
${body}
<footer>자료: 열린국회정보(국회 OPEN API) 의원 인적사항·발의 법률안. 약력은 의원이 국회에 제출한 내용입니다. 특정 정당이나 의원을 지지하거나 반대하지 않습니다. <a href="/about">소개</a> · <a href="/privacy">개인정보처리방침</a></footer>
</div></body></html>
${tag}
`;
/** 내용이 그대로면 옛 날짜를 유지하고 파일을 건드리지 않는다 */
function write(file, make) {
  const f = path.join(ROOT, file), hash = crypto.createHash('sha1').update(make('0000-00-00')).digest('hex').slice(0, 10);
  const old = fs.existsSync(f) ? (fs.readFileSync(f, 'utf8').match(/<!-- mp:([0-9a-f]{10}):(\d{4}-\d\d-\d\d) -->/) || []) : [];
  if (old[1] === hash) return { date: old[2], changed: false };
  fs.writeFileSync(f, make(TODAY).replace('<!-- mp -->', `<!-- mp:${hash}:${TODAY} -->`));
  return { date: TODAY, changed: true };
}
const crumbs = (...xs) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: xs.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: BASE + u })) });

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
    const make = (d) => page({
      url, title, desc: lead.slice(0, 170), tag: '<!-- mp -->',
      ld: [{ '@context': 'https://schema.org', '@type': 'ProfilePage', url: BASE + url, inLanguage: 'ko', dateModified: d, mainEntity: { '@type': 'Person', name: nm, alternateName: [m.HJ_NM, m.ENG_NM].filter(Boolean), jobTitle: '제22대 국회의원', affiliation: { '@type': 'Organization', name: m.POLY_NM }, memberOf: { '@type': 'Organization', name: '대한민국 국회' }, url: BASE + url } }, crumbs(['홈', '/'], ['22대 국회의원', '/mp.html'], [nm, url])],
      body: `<div class="top"><a href="/">대한민국 패치노트</a> · <a href="/mp.html">22대 국회의원 명단</a></div>
<h1>${esc(nm)} 의원<small>${esc([m.HJ_NM, m.ENG_NM].filter(Boolean).join(' · '))}</small></h1>
<div class="meta">${esc([m.POLY_NM, area, m.REELE_GBN_NM, (m.BTH_DATE || '').slice(0, 4) && (m.BTH_DATE || '').slice(0, 4) + '년생'].filter(Boolean).join(' · '))}<br>자료가 마지막으로 바뀐 날 ${d}</div>
<div class="lead">${esc(lead)}</div>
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
  const hub = write('mp.html', (d) => page({
    url: '/mp.html', tag: '<!-- mp -->', title: `22대 국회의원 ${M.length}명 명단 — 정당·지역구·대표발의 법안 | 대한민국 패치노트`,
    desc: `22대 국회 현역 의원 ${M.length}명의 정당, 지역구, 대표발의 건수. 이름을 누르면 대표발의 법안과 처리 결과, 약력을 볼 수 있다. 국회 OPEN API 자료.`,
    ld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: `22대 국회의원 ${M.length}명 명단`, url: BASE + '/mp.html', inLanguage: 'ko', dateModified: d }, crumbs(['홈', '/'], ['22대 국회의원', '/mp.html'])],
    body: `<div class="top"><a href="/">대한민국 패치노트</a> · <a href="/analysis.html">분석·기록</a></div>
<h1>22대 국회의원 ${M.length}명</h1><div class="meta">자료가 마지막으로 바뀐 날 ${d}</div>
<div class="lead">22대 국회 현역 의원은 ${M.length}명이다. ${parties.map(([p, x]) => `${esc(p)} ${x.length}명`).join(', ')}이다. 의원들이 발의한 법률안은 모두 ${nf(B.length)}건이다. 이름을 누르면 대표발의 법안과 처리 결과, 약력을 볼 수 있다.</div>
<p class="note">오른쪽 숫자는 22대 국회에서 대표발의한 법률안 수다. 보궐선거 등으로 임기를 늦게 시작한 의원은 건수가 적을 수 있다.</p>
${parties.map(([p, x]) => `<h2>${esc(p)} ${x.length}명</h2><div class="t"><table><tr><th>이름</th><th>지역구</th><th>선수</th><th class="r">대표발의</th></tr>${x.sort((a, b) => a.HG_NM.localeCompare(b.HG_NM, 'ko')).map((m) => `<tr><td><a href="/mp/${m.MONA_CD}.html">${esc(m.HG_NM)}</a></td><td>${esc(m.ORIG_NM || m.ELECT_GBN_NM)}</td><td class="d">${esc(m.REELE_GBN_NM)}</td><td class="r">${nf(S.get(m.MONA_CD).lead.length)}</td></tr>`).join('')}</table></div>`).join('\n')}`,
  }));
  // 의원직을 떠난 사람의 페이지는 '현역' 설명이 틀리게 되므로 지운다(이 생성기가 만든 파일만)
  let gone = 0;
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.html') && !id.has(f.slice(0, -5)) && /<!-- mp:/.test(fs.readFileSync(path.join(OUT, f), 'utf8'))) { fs.unlinkSync(path.join(OUT, f)); gone++; }
  fs.writeFileSync(path.join(ROOT, 'sitemap-mp.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[['/mp.html', hub.date], ...urls.sort((a, b) => a[0].localeCompare(b[0]))].map(([u, d]) => `  <url><loc>${BASE}${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  console.log(`✅ 의원 ${M.length}명 · 법안 ${nf(B.length)}건 — 바뀐 페이지 ${changed}, 삭제 ${gone}, 명단 ${hub.changed ? '갱신' : '그대로'}`);
})().catch((e) => { console.error('❌ ' + e.message); process.exit(1); });
