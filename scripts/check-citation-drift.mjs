// 시행 전 법률 가운데 항 번호가 밀리는 개정을 찾아, 그 법의 시행령·시행규칙이 옛 번호를 인용하는지 대조한다.
//   LAW_OC=... node scripts/check-citation-drift.mjs [법률 이름 | 상한(기본 100)]
// 결과는 "확인할 후보"다. 하위 법령이 시행일 전에 따라 고쳐지는 것이 보통이므로 그 자체로 법령 오류라는 뜻이 아니다.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const OC = process.env.LAW_OC, ARG = process.argv[2] || '100', ONLY = /^\d+$/.test(ARG) ? null : ARG, LIMIT = ONLY ? 1 : Number(ARG);
if (!OC) { console.error('LAW_OC 필요'); process.exit(2); }
const A = x => Array.isArray(x) ? x : x == null ? [] : [x];
const S = x => Array.isArray(x) ? x.map(S).join(' ') : String(x ?? '');
const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10).replace(/-/g, '');
const raw = JSON.parse(readFileSync('data/law/index.json', 'utf8'));
const index = Array.isArray(raw) ? raw : Object.values(raw).find(Array.isArray);
const CIR = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';

// 신구표 한쪽에서 { "60": { 5: 본문 } }. 표의 칸은 조 제목 없이 항부터 시작하기도 해서 조 번호를 이어 간다.
function paras(rows) {
  const out = {}; let art = null;
  for (const r of rows) {
    const t = S(r.content).replace(/<\/?P>/g, '').trim();
    const m = t.match(/^제(\d+)조(?:의(\d+))?\(/); if (m) art = m[1] + (m[2] ? '의' + m[2] : '');
    if (!art) continue;
    const parts = t.split(new RegExp(`(?=[${CIR}] )`));
    for (const p of parts) { const n = CIR.indexOf(p[0]) + 1; if (n && p.length > 25) (out[art] ??= {})[n] = p.slice(1).trim(); }
  }
  return out;
}
const grams = s => { s = s.replace(/\s|제\d+항/g, ''); const g = new Set(); for (let i = 0; i < s.length - 2; i++) g.add(s.slice(i, i + 3)); return g; };
const sim = (a, b) => { const x = grams(a), y = grams(b); let n = 0; for (const g of x) if (y.has(g)) n++; return 2 * n / (x.size + y.size || 1); };

// 인용한 문장의 낱말이 그 항 본문에 얼마나 나오는지. 옛 번호 본문과 맞으면 옛 번호를 쓰는 것이고,
// 새 번호 본문과 맞으면 하위 법령이 이미 고쳐진 것이다.
const words = s => [...new Set(s.replace(/<[^>]*>|「[^」]*」|제\d+[조항호](의\d+)?|대통령령|정하는|따른|따라|경우|각 호|다음|외의|부분/g, ' ').match(/[가-힣]{2,}/g) || [])].map(w => w.slice(0, Math.max(2, w.length - 1)));
const fit = (ctx, t) => { const w = words(ctx); return w.length ? w.filter(x => t.includes(x)).length / w.length : 0; };

const moved = [];
for (const e of index.filter(e => e.kind === '법률' && e.ef > today && (!ONLY || e.name === ONLY))) {
  const f = `data/law/body/${e.mst}.json`; if (!existsSync(f)) continue;
  const b = JSON.parse(readFileSync(f, 'utf8')); const o = paras(A(b.old)), n = paras(A(b.new));
  for (const art in o) for (const k in o[art]) {
    if (!n[art]) continue;
    const stay = n[art][k] ? sim(o[art][k], n[art][k]) : 0;
    const best = Object.entries(n[art]).map(([j, t]) => [j, sim(o[art][k], t)]).sort((a, b) => b[1] - a[1])[0];
    if (best && best[0] !== k && best[1] > 0.75 && stay < 0.6) moved.push({ e, art, from: k, to: best[0], old: o[art][k], now: n[art][k] || '' });
  }
}
if (process.env.MOVED) { writeFileSync(process.env.MOVED, JSON.stringify(moved.map((m, i) => ({ i, law: m.e.name, lawMst: m.e.mst, ef: m.e.ef, art: m.art, from: m.from, to: m.to })))); process.exit(0); } // check-citation-wide.mjs 가 쓴다
const laws = [...new Map(moved.map(m => [m.e.name, m.e])).values()];
console.log(`시행 전 법률에서 밀리는 항 ${moved.length}개, 법률 ${laws.length}개${laws.length > LIMIT ? ` (이번에는 ${LIMIT}개만 대조)` : ''}`);

async function api(p, q) {
  for (let a = 0; a < 3; a++) {
    try {
      const u = new URL('https://www.law.go.kr/DRF/' + p); for (const [k, v] of Object.entries({ OC, type: 'json', ...q })) u.searchParams.set(k, v);
      const t = await (await fetch(u, { headers: { Referer: 'https://patchkr.com', 'User-Agent': 'Mozilla/5.0 (compatible; patchkr/1.0)' }, signal: AbortSignal.timeout(12000) })).text();
      if (t.trim()) return JSON.parse(t);
    } catch { /* 재시도 */ }
    await new Promise(r => setTimeout(r, 800 * (a + 1)));
  }
  return null;
}
const found = [], vague = [];
let hits = 0, unclear = 0, done = 0;
let failed = 0, checked = 0; const queue = laws.slice(0, LIMIT);
async function worker() {
  for (let law; (law = queue.shift());) for (const suf of [' 시행령', ' 시행규칙']) {
    const name = law.name + suf;
    // 이미 공포된 다음 개정본이 있으면 그쪽을 본다(하위 법령이 벌써 고쳐졌을 수 있다)
    const known = index.filter(x => x.name === name).sort((a, b) => (b.pub + b.ef).localeCompare(a.pub + a.ef))[0];
    let mst = known?.mst;
    if (!mst) { const s = await api('lawSearch.do', { target: 'law', query: name }); if (!s) { failed++; continue; } mst = A(s.LawSearch?.law).find(x => x.법령명한글 === name)?.법령일련번호; }
    if (!mst) continue;
    const b = await api('lawService.do', { target: 'law', MST: mst }); if (!b) { failed++; continue; }
    checked++;
    for (const a of A(b.법령?.조문?.조문단위)) {
      if (a.조문여부 !== '조문') continue;
      const t = [S(a.조문내용), ...A(a.항).flatMap(h => [S(h.항내용), ...A(h.호).map(x => S(x.호내용))])].join('\n');
      for (const m of moved.filter(m => m.e.name === law.name)) {
        // 찾는 꼴: "법 제6조제2항" / 「법률 이름」(이하 "법"이라 한다) 제6조제2항 / "법 제5조제1항 및 제6조제2항" / "법 제6조제1항부터 제2항까지" / "법 제6조제1항 및 같은 조 제2항"
        const jo = `제${m.art.replace('의', '조의')}${m.art.includes('의') ? '' : '조'}`, name1 = law.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const one = '제\\d+항(?:제\\d+호)?(?:[가-힣]목)?', sep = '\\s*(?:,|ㆍ|및|또는|과|와|부터)\\s*';
        const re = new RegExp(`((?<![가-힣」])법 |「${name1}」\\s*(?:\\([^)]*\\)\\s*)?)((?:제\\d+조(?:의\\d+)?(?:${one}(?:${sep}${one})*)?(?:까지)?${sep})*?${jo}(?:${one}${sep}(?:같은 조 )?)*?제${m.from}항)[^\\n]{0,45}`, 'g');
        for (const c of t.matchAll(re)) {
          const line = t.slice(0, c.index).split('\n').pop().slice(-60) + t.slice(c.index).split('\n')[0].slice(0, 160);
          const a1 = fit(line, m.old), a2 = fit(line, m.now);
          const row = { law: m.e.name, lawMst: m.e.mst, ef: m.e.ef, pubNo: m.e.pubNo, art: m.art, from: m.from, to: m.to, old: m.old, now: m.now, sub: name, subMst: mst, subEf: S(b.법령.기본정보.시행일자), subArt: a.조문번호 + (a.조문가지번호 ? '의' + a.조문가지번호 : ''), subTitle: S(a.조문제목), cite: line, ...(c[1] + c[2] === `법 ${jo}제${m.from}항` ? {} : { key: c[1] + c[2] }) };
          // 낱말이 새 번호와 더 맞아도 옛 번호를 쓰는 곳이 있었다(2026-12-30: 69건 중 10건) — 이것도 원문 확인 대상에 넣는다
          if (a2 > a1) { done++; vague.push({ ...row, guess: '이미 새 번호' }); continue; }
          if (a1 - a2 < 0.15) { unclear++; vague.push(row); continue; }
          hits++;
          found.push(row);
          console.log(`\n· ${name} 제${a.조문번호}조${a.조문가지번호 ? '의' + a.조문가지번호 : ''}: "${c[0].trim()}"\n  ${law.name} 제${m.art.replace('의', '조의')}${m.art.includes('의') ? '' : '조'} 제${m.from}항 → 제${m.to}항 (시행 ${m.e.ef}) "${m.old.slice(0, 50)}…"`);
        }
      }
    }
  }
}
await Promise.all([1, 2, 3, 4, 5, 6].map(worker));
console.log(`\n하위 법령 ${checked}개 대조, 옛 번호로 보이는 인용 ${hits}건, 판단 어려움 ${unclear}건, 이미 새 번호로 보임 ${done}건, 받지 못한 법령 ${failed}개`);
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(found, null, 1));
if (process.env.OUT_UNCLEAR) writeFileSync(process.env.OUT_UNCLEAR, JSON.stringify(vague, null, 1)); // 낱말로 가르지 못한 것 — 원문을 읽어 판단
