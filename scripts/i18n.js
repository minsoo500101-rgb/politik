#!/usr/bin/env node
/**
 * 언어 전환 사전 만들기 — 버튼은 assets/translate.js, 사전은 data/i18n/<en|ja|zh>/<페이지>.json. 앞에 I18N=ja 처럼 언어를 준다(없으면 en).
 * 새 글을 올릴 때는 세 언어 모두 todo → 번역 → build 를 한다.
 *
 * 문장은 화면에 그려진 뒤에야 정확히 나뉘므로 브라우저에서 뽑는다: 로컬 미리보기에서 페이지를 열고 window.__pkTr.units().
 *   units.json = { "/페이지.html": ["문장", ...], ... }   앱 화면(index.html)은 "/dex" 처럼 .html 없는 주소로.
 *
 *   node scripts/i18n.js todo  units.json todo.json      아직 번역이 없는 문장만 [[번호, 문장], ...] 으로
 *   node scripts/i18n.js build units.json todo.json done.json   번역 {번호: 영어} 를 합쳐 사전 저장(뽑은 페이지만 새로 씀)
 *
 * 일본어·중국어의 한국인 이름은 content/i18n/names.<언어>.json(국회·선관위 한자 표기, 없으면 가타카나·로마자)을 쓴다. 한자를 추측해 넣지 말 것.
 * 출처 줄(주소가 든 문장)은 원문을 찾는 용도라 번역하지 않는다. 이메일이 든 문장도 사전에 넣지 않는다. 의원 이름은 국회 공식 영문 표기(assembly-22.json 의 en).
 * 두 페이지 이상에 나오는 문장은 _common 으로, 앱 화면은 _app 으로 간다. 변경이력(/changelog)만 _changelog 로 따로 둔다. 손으로 정한 번역은 content/i18n/hand.en.json 이 이긴다.
 */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), LANG = process.env.I18N || 'en', DIR = path.join(ROOT, 'data/i18n', LANG);
if (!/^(en|ja|zh)$/.test(LANG)) { console.error('언어는 en·ja·zh'); process.exit(1); }
const J = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const [cmd, uf, tf, df] = process.argv.slice(2);
if (!cmd || !uf || !tf || (cmd === 'build' && !df)) { console.error('사용법은 파일 위쪽 설명 참고'); process.exit(1); }
const units = J(uf);
const hand = J(path.join(ROOT, `content/i18n/hand.${LANG}.json`));
const names = LANG === 'en' ? {} : J(path.join(ROOT, `content/i18n/names.${LANG}.json`));
if (LANG === 'en') { const a = J(path.join(ROOT, 'data/assembly-22.json')); for (const m of (Array.isArray(a) ? a : a.members)) if (m.en) { const e = m.en.toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase()); names[m.name] = names[m.name] && names[m.name] !== e ? null : e; } }
for (const k of Object.keys(names)) if (!names[k]) delete names[k];
const old = {}; fs.mkdirSync(DIR, { recursive: true });
for (const f of fs.readdirSync(DIR)) old[f.replace(/\.json$/, '')] = J(path.join(DIR, f));
const known = Object.assign({}, ...Object.values(old), names, ...Object.values(hand));
// 변경이력은 주소가 섞인 설명 문장이라 주소가 있어도 번역한다
const skip = (s, p) => (p !== '/changelog' && /https?:\/\//.test(s)) || /\S@\S+\.\w/.test(s) || /^(\d{4}년 )?\d{1,2}월( \d{1,2}일)?$/.test(s);
// bills.html·map.html 처럼 앱으로 넘겨 주는 정적 주소도 화면에서는 _app 을 읽는다(translate.js 의 #view 판정과 같아야 함)
const isApp = {};
const file = (p) => {
  if (p === '/changelog') return '_changelog'; // 분량이 커서 이 화면을 열 때만 받는다
  if (isApp[p] === undefined) { const f = path.join(ROOT, p); isApp[p] = !/\.html$/.test(p) || !fs.existsSync(f) || /id="view"|location\.replace\(|http-equiv="refresh"/.test(fs.readFileSync(f, 'utf8')); }
  return isApp[p] ? '_app' : p.split('/').pop().replace(/\.html$/, '');
};

if (cmd === 'todo') {
  const out = [], seen = new Set();
  for (const [p, v] of Object.entries(units)) for (const s of v) if (!seen.has(s) && !skip(s, p) && known[s] === undefined) { seen.add(s); out.push([out.length + 1, s]); }
  fs.writeFileSync(tf, '[\n' + out.map((x) => JSON.stringify(x)).join(',\n') + '\n]');
  console.log(`번역할 문장 ${out.length}개 · ${out.reduce((a, x) => a + x[1].length, 0)}자`);
} else {
  const done = J(df); let miss = 0, han = 0;
  for (const [id, s] of J(tf)) { if (id === 'page') continue; const t = done[id]; if (!t) { miss++; continue; } if (/[가-힣]/.test(t)) { han++; console.log('한글 남음', id, t.slice(0, 80)); } known[s] = t; }
  Object.assign(known, ...Object.values(hand));
  const uses = {}; for (const [p, v] of Object.entries(units)) for (const s of new Set(v)) (uses[s] = uses[s] || new Set()).add(file(p));
  const next = {}, common = { ...(old._common || {}), ...names, ...hand._common };
  for (const [p, v] of Object.entries(units)) { const f = file(p); next[f] = next[f] || {}; for (const s of v) { const t = known[s]; if (t === undefined) continue; if (uses[s].size > 1) common[s] = t; else if (common[s] === undefined) next[f][s] = t; } }
  for (const f of Object.keys(hand)) if (f !== '_common') next[f] = { ...(next[f] || old[f] || {}), ...hand[f] }; // 이번에 뽑지 않은 화면은 있던 번역을 지킨다
  if (next._changelog) next._changelog = { ...next._changelog, ...old._changelog }; // 새 항목만 뽑아도 예전 번역을 지킨다
  next._common = common; let bytes = 0;
  for (const [f, o] of Object.entries(next)) { const s = JSON.stringify(o); bytes += s.length; fs.writeFileSync(path.join(DIR, f + '.json'), s); }
  console.log(`사전 ${Object.keys(next).length}개 · ${Math.round(bytes / 1024)}KB · 번역 빠짐 ${miss} · 한글 남음 ${han}`);
  if (miss || han) process.exit(1);
}
