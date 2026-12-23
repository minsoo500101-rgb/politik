#!/usr/bin/env node
/**
 * 확인 안 된 도감 약력 보류 — data/politicians.json 의 career 를 data/held-bios.json 으로 옮긴다(지우지 않는다).
 * 2026-12-23 표본 점검에서 약력 37건 중 18건이 크게 틀려, 확인한 것만 화면에 두기로 했다(V33.9).
 * 남기는 것: officials.json 에 있는 사람 · 국회 OPEN API 약력 · 2026-08 교차확인분.
 * 앱은 career 가 빈 도감 인물에 '확인 중'을 띄우고 위키백과 소개도 붙이지 않는다. held-bios.json 은 .vercelignore 로 배포에서 뺀다.
 * 사용: node scripts/hold-bios.js [--write]            보류
 *       node scripts/hold-bios.js --restore <id…|all> [--write]   되돌리기
 */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), P = path.join(ROOT, 'data/politicians.json'), H = path.join(ROOT, 'data/held-bios.json');
const raw = fs.readFileSync(P, 'utf8'), db = JSON.parse(raw);
const held = fs.existsSync(H) ? JSON.parse(fs.readFileSync(H, 'utf8')) : { _note: '확인 안 돼 화면에서 내린 약력. scripts/hold-bios.js 참고', bios: {} };
const ok = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/officials.json'), 'utf8')).people.map((p) => p.id));
const VERIFIED = /\[출처: (국회 OPEN API|기관 누리집|중앙선거관리위원회 당선인명부|[^\]]*교차확인)/;
const args = process.argv.slice(2), write = args.includes('--write'), ri = args.indexOf('--restore');
const ids = ri < 0 ? null : args.slice(ri + 1).filter((a) => !a.startsWith('--'));
if (ids && !ids.length) { console.error('되돌릴 id 를 적을 것(전체는 all)'); process.exit(1); }
let n = 0, conflict = 0;
for (const p of db.people) {
  if (ids) {
    if (!held.bios[p.id] || !(ids[0] === 'all' || ids.includes(p.id))) continue;
    // 보류한 뒤 새 약력이 들어왔거나 다른 사람으로 바뀌었으면 옛 약력을 되돌리지 않는다
    if (p.career || held.bios[p.id].name !== p.name_ko) { conflict++; console.log(`건너뜀 ${p.id} ${p.name_ko}`); continue; }
    p.career = held.bios[p.id].career; delete held.bios[p.id]; n++;
  } else if (p.career && !ok.has(p.id) && !VERIFIED.test(p.career)) {
    held.bios[p.id] = { name: p.name_ko, career: p.career }; delete p.career; n++;
  }
}
if (n && write) {
  db.version++;
  fs.writeFileSync(H, JSON.stringify(held, null, 1) + '\n');
  fs.writeFileSync(P, JSON.stringify(db, null, 2) + (raw.endsWith('\n') ? '\n' : ''));
  const f = path.join(ROOT, 'index.html');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/const POLITICIANS_VER = \d+;/, `const POLITICIANS_VER = ${db.version};`).replace(/href="\/data\/politicians\.json\?v=\d+"/, `href="/data/politicians.json?v=${db.version}"`));
}
console.log(`${ids ? '되돌림' : '보류'} ${n}건${conflict ? ` · 건너뜀 ${conflict}` : ''} · 보류 중 ${Object.keys(held.bios).length} · 약력 공개 ${db.people.filter((p) => p.career).length}/${db.people.length}${write ? ' — 저장' : ' (미리보기)'}`);
