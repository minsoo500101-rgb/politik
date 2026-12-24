#!/usr/bin/env node
/**
 * 상임위·예결위 위원장과 간사를 국회 OPEN API(열린국회정보) 기준으로 politicians.json 에 맞춘다.
 *   nktulghcadyhmiqxi 위원회 위원 명단(직위·의원코드) ↔ nxrvzonlafugpqjuh 위원회 현황 — 둘이 어긋나면 쓰지 않는다.
 * 약력은 넣지 않는다: 이 항목들은 화면에서 의원 본인 카드에 합쳐지고, 의원 약력은 국회 API에서 바로 온다.
 * 매일 daily-sync.yml 이 돌린다. 어긋나거나 응답이 없으면 그날은 건너뛰고 기존 값을 둔다. 새 위원장의 term_start(선출일)는 손으로 채운다.
 * 사용: node scripts/sync-committees.js [--write]
 */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), P = path.join(ROOT, 'data/politicians.json');
const KEY = process.env.ASSEMBLY_API_KEY || (fs.readFileSync(path.join(ROOT, 'api/bill.js'), 'utf8').match(/DEFAULT_KEY\s*=\s*'([^']+)'/) || [])[1];
const CMT = { 국회운영위원회: '운영', 법제사법위원회: '법사', 정무위원회: '정무', 재정경제기획위원회: '기재', 교육위원회: '교육', 과학기술정보방송통신위원회: '과방', 외교통일위원회: '외통', 국방위원회: '국방', 행정안전위원회: '행안', 문화체육관광위원회: '문체', 농림축산식품해양수산위원회: '농해', 산업통상자원중소벤처기업위원회: '산자', 보건복지위원회: '복지', 기후에너지환경노동위원회: '환노', 국토교통위원회: '국토', 정보위원회: '정보', 성평등가족위원회: '여가', 예산결산특별위원회: '예결' };
const CHAIR_ID = { 농해: '농해수', 여가: '여성' }; // 예전부터 쓰던 id
const PARTY = { 더불어민주당: ['민', '민주'], 국민의힘: ['국', '국힘'] };
const die = (m) => { console.error('❌ ' + m + ' — 저장하지 않음'); process.exit(1); };

async function rows(svc) {
  for (let i = 0; ; i++) try {
    const r = await fetch(`https://open.assembly.go.kr/portal/openapi/${svc}?KEY=${KEY}&Type=json&pIndex=1&pSize=1000`, { signal: AbortSignal.timeout(20000) });
    const j = await r.json();
    return j[svc][1].row;
  } catch (e) { if (i === 2) die(`${svc} 응답 실패: ${e.message}`); }
}

(async () => {
  const [roster, status] = await Promise.all([rows('nktulghcadyhmiqxi'), rows('nxrvzonlafugpqjuh')]);
  const mps = require(path.join(ROOT, 'data/assembly-22.json')), list = Array.isArray(mps) ? mps : Object.values(mps).find(Array.isArray);
  const raw = fs.readFileSync(P, 'utf8'), db = JSON.parse(raw), old = new Map(db.people.map((p) => [p.id, p]));
  const chairs = [], secs = [];
  for (const [name, k] of Object.entries(CMT)) {
    const posts = roster.filter((r) => r.DEPT_NM === name && /^(위원장|간사)$/.test(r.JOB_RES_NM));
    const st = status.find((r) => r.COMMITTEE_NAME === name && r.HG_NM);
    if (!st) die(`${name} 현황 없음`);
    const names = (s) => (s || '').split(',').map((x) => x.trim().replace(/\s*\(.*$/, '')).filter(Boolean).sort().join();
    const pick = (job) => posts.filter((r) => r.JOB_RES_NM === job).map((r) => r.HG_NM).sort().join();
    if (pick('위원장') !== names(st.HG_NM) || pick('간사') !== names(st.HG_NM_LIST)) die(`${name} 두 자료가 다름`);
    for (const r of posts) {
      if (!list.some((m) => m.mona_cd === r.MONA_CD && m.name === r.HG_NM)) die(`${name} ${r.HG_NM}: 의원 명부에 없음`);
      const chair = r.JOB_RES_NM === '위원장', [s, label] = PARTY[r.POLY_NM] || [r.POLY_NM, r.POLY_NM];
      const id = chair ? `kr.cmtchr.${CHAIR_ID[k] || k}` : `kr.sec.${k}.${s}`, was = old.get(id);
      const p = { id, type: chair ? 'committee_chair' : 'committee_secretary', type_label: chair ? '상임위원장' : '상임위 간사', group: 'legislative', name_ko: r.HG_NM, mona_cd: r.MONA_CD, party: r.POLY_NM, role: chair ? `${name} 위원장 (후반기)` : `${name} 간사 (${label})` };
      if (was && was.name_ko === r.HG_NM && was.term_start) p.term_start = was.term_start;
      (chair ? chairs : secs).push(p);
      if (!was || was.name_ko !== p.name_ko) console.log(`- ${p.role}: ${was ? was.name_ko : '(없음)'} → ${p.name_ko}`);
    }
  }
  const mine = (p) => p.type === 'committee_chair' || p.type === 'committee_secretary';
  const ids = new Set([...chairs, ...secs].map((p) => p.id));
  if (ids.size !== chairs.length + secs.length) die('같은 자리에 두 명');
  for (const p of db.people) if (mine(p) && !ids.has(p.id)) console.log(`- 빠짐: ${p.role} ${p.name_ko}`);
  const at = db.people.findIndex(mine), before = JSON.stringify(db.people);
  const rest = db.people.filter((p) => !mine(p));
  rest.splice(at, 0, ...chairs, ...secs);
  db.people = rest;
  const changed = JSON.stringify(rest) !== before;
  if (changed && process.argv.includes('--write')) {
    db.version++; fs.writeFileSync(P, JSON.stringify(db, null, 2) + (raw.endsWith('\n') ? '\n' : ''));
    const f = path.join(ROOT, 'index.html');
    // 화면·llms 에 손으로 적힌 인원수도 같이 맞춘다(간사 자리가 비거나 채워지면 인원이 달라진다)
    const leg = (a) => a.filter((p) => p.group === 'legislative').length, was = JSON.parse(before);
    for (const g of ['index.html', 'llms.txt', 'llms-full.txt'].map((x) => path.join(ROOT, x))) {
      const t = fs.readFileSync(g, 'utf8');
      const u = t.replace(new RegExp(`(자체 (?:DB )?)${was.length}(?!\\d)`, 'g'), `$1${rest.length}`).replace(new RegExp(`(직책자 )${leg(was)}명`, 'g'), `$1${leg(rest)}명`);
      if (u !== t) fs.writeFileSync(g, u);
    }
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/const POLITICIANS_VER = \d+;/, `const POLITICIANS_VER = ${db.version};`).replace(/href="\/data\/politicians\.json\?v=\d+"/, `href="/data/politicians.json?v=${db.version}"`));
  }
  console.log(`위원장 ${chairs.length} · 간사 ${secs.length} · 전체 ${rest.length}명 — ${changed ? (process.argv.includes('--write') ? '저장' : '미리보기') : '변경 없음'}`);
})();
