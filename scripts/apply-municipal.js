#!/usr/bin/env node
/**
 * data/municipal.json(시장·군수·구청장) + data/local-leaders.json(교육감·광역의회 의장), 선관위 당선인명부 기준 → data/politicians.json
 * 명단에 없는 같은 유형 항목은 뺀다(인천 중구·동구·서구처럼 없어진 구). 사용: node scripts/apply-municipal.js [--write]
 */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), P = path.join(ROOT, 'data/politicians.json');
const raw = fs.readFileSync(P, 'utf8'), db = JSON.parse(raw), load = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')).people;
const people = [...load('data/municipal.json').map((p) => ({ type: 'local_gov_muni', type_label: '기초단체장', ...p })), ...load('data/local-leaders.json')];
const TYPES = new Set(['local_gov_muni', 'local_council_speaker', 'edu_superintendent']);
const old = new Map(db.people.filter((p) => TYPES.has(p.type)).map((p) => [p.id, p]));
let changed = 0, swapped = 0;
const next = people.map((o) => {
  const e = old.get(o.id), same = e && e.name_ko === o.name;
  const p = { id: o.id, type: o.type, type_label: o.type_label, group: 'local', name_ko: o.name };
  if (o.hanja) p.name_hj = o.hanja;
  if (o.party) p.party = o.party;
  Object.assign(p, { role: o.role, region: o.region, term_start: o.term_start });
  if (o.term_end) p.term_end = o.term_end;
  if (o.wiki) p.wiki = o.wiki;
  const lines = [o.birth_year && `${o.birth_year}년생.`, o.edu && `학력: ${o.edu}`, ...(o.career.length ? ['경력(후보 등록 당시):', ...o.career.map((c) => `· ${c}`)] : []),
    o.acting ? '' : o.result ? o.result : o.vote_share ? `제9회 지방선거 득표율 ${o.vote_share}% (${o.votes.toLocaleString('en-US')}표)` : '제9회 지방선거 무투표 당선'].filter(Boolean);
  // 여러 자료로 교차확인해 둔 더 자세한 약력은 같은 사람이면 그대로 둔다
  if (same && /교차확인/.test(e.career || '')) p.career = e.career;
  else if (lines.length && !o.acting) p.career = `${lines.join('\n')}\n\n[출처: 중앙선거관리위원회 당선인명부 — 학력·경력은 본인이 신고한 내용]`;
  if (!same) swapped++;
  if (JSON.stringify(p) !== JSON.stringify(e)) changed++;
  return p;
});
const ids = new Set(next.map((p) => p.id)), gone = [...old.keys()].filter((i) => !ids.has(i)), at = db.people.findIndex((p) => TYPES.has(p.type));
db.people = db.people.filter((p) => !TYPES.has(p.type)); db.people.splice(at, 0, ...next);
if ((changed || gone.length) && process.argv.includes('--write')) {
  db.version++; fs.writeFileSync(P, JSON.stringify(db, null, 2) + (raw.endsWith('\n') ? '\n' : ''));
  const f = path.join(ROOT, 'index.html');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/const POLITICIANS_VER = \d+;/, `const POLITICIANS_VER = ${db.version};`).replace(/href="\/data\/politicians\.json\?v=\d+"/, `href="/data/politicians.json?v=${db.version}"`));
}
console.log(`기초단체장·교육감·광역의회 의장 ${next.length} · 바뀐 항목 ${changed}(사람이 바뀐 곳 ${swapped}) · 뺀 항목 ${gone.join(', ') || '없음'} · 전체 ${db.people.length}${process.argv.includes('--write') ? ' — 저장' : ' (미리보기)'}`);
