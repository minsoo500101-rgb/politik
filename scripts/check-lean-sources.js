// lean/Naegyu/Law.lean 이 옮긴 법령에 아직 안 읽은 개정이 생겼는지 본다.
// 증명은 "옮겨 적은 식"만 보증하므로, 법이 바뀌었는데 식이 그대로면 옳은 증명이 틀린 답을 낸다.
//   node scripts/check-lean-sources.js   → 안 읽은 개정이 있으면 exit 1
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const src = JSON.parse(fs.readFileSync(path.join(R, 'lean/sources.json'), 'utf8'));
const raw = JSON.parse(fs.readFileSync(path.join(R, 'data/law/index.json'), 'utf8'));
const index = Array.isArray(raw) ? raw : Object.values(raw).find(Array.isArray);
let bad = 0;
for (const law of src.laws) {
  const all = index.filter(e => e.name === law.name);
  if (!all.length) { console.log(`✗ ${law.name}: 색인에 없음(이름이 바뀌었는지 확인)`); bad++; continue; }
  const fresh = all.filter(e => !law.reviewed.includes(String(e.mst)));
  for (const e of fresh) { bad++; console.log(`✗ ${law.name} 제${e.pubNo}호(시행 ${e.ef}, MST ${e.mst}) — 제${law.articles.join('·')}조가 바뀌었는지 읽을 것`); }
  if (!fresh.length) console.log(`✓ ${law.name}: 개정 ${all.length}건 모두 확인함`);
}
process.exit(bad ? 1 : 0);
