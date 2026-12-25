#!/usr/bin/env node
/**
 * data/officials.json(현직·약력 검증을 마친 공직자, 출처 URL 포함) → data/politicians.json
 * 도감의 약력 절반이 틀렸던 일(2026-12-23 점검) 뒤로, 사람이 바뀌면 officials.json 을 먼저 고치고 이 스크립트를 돌린다.
 * 사용: node scripts/apply-officials.js [--write]
 */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), P = path.join(ROOT, 'data/politicians.json');
const raw = fs.readFileSync(P, 'utf8'), db = JSON.parse(raw), off = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/officials.json'), 'utf8')).people;
const TYPE = { agency: ['agency_head', '기관장', 'executive'], cabinet: ['minister', '장관', 'executive'], vice: ['vice_minister', '차관', 'executive'], governor: ['local_gov_head', '광역단체장', 'local'], judge: ['judge', '대법관', 'judicial'], presidential: ['chief_of_staff', '대통령실', 'executive'] };
let n = 0;
// 사법부는 officials.json 명단이 전부다: 퇴임해 빠진 사람은 도감에서도 뺀다
if (off.some((o) => o.kind === 'judge')) db.people = db.people.filter((p) => { const keep = p.group !== 'judicial' || off.some((o) => o.id === p.id); if (!keep) { n++; console.log(`- 퇴임: ${p.role} ${p.name_ko}`); } return keep; });
for (const o of off) {
  let p = db.people.find((x) => x.id === o.id);
  if (!p) { const [type, type_label, group] = TYPE[o.kind]; p = { id: o.id, type, type_label, group }; const last = db.people.map((x) => x.type).lastIndexOf(type); db.people.splice(last + 1, 0, p); }
  const before = JSON.stringify(p), same = p.name_ko === o.name;
  p.name_ko = o.name; p.role = o.role;
  if (!same) delete p.name_hj;
  // 본인 문서인지 확인한 제목만 쓴다(사진용). 없으면 이름으로 찾지 않는다
  if (o.wiki) p.wiki = o.wiki; else delete p.wiki;
  if (o.party) p.party = o.party; else delete p.party;
  if (o.term_start) p.term_start = o.term_start; else delete p.term_start;
  if (o.kind !== 'governor') { if (o.term_end) p.term_end = o.term_end; else delete p.term_end; }
  const lines = o.career.map((c) => [c.period, c.text].filter(Boolean).join(' '));
  p.career = lines.length ? `${o.birth_year ? o.birth_year + '년생.\n' : ''}${lines.join('\n')}\n\n[출처: 기관 누리집·언론 보도, ${o.verified} 확인]` : '';
  if (JSON.stringify(p) !== before) { n++; console.log(`- ${p.role}: ${p.name_ko}`); }
}
if (n && process.argv.includes('--write')) {
  db.version++; fs.writeFileSync(P, JSON.stringify(db, null, 2) + (raw.endsWith('\n') ? '\n' : ''));
  const f = path.join(ROOT, 'index.html');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/const POLITICIANS_VER = \d+;/, `const POLITICIANS_VER = ${db.version};`).replace(/href="\/data\/politicians\.json\?v=\d+"/, `href="/data/politicians.json?v=${db.version}"`));
}
console.log(`바뀐 항목 ${n} / 검증 자료 ${off.length}${process.argv.includes('--write') ? ' — 저장' : ' (미리보기)'}`);
