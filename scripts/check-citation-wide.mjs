#!/usr/bin/env node
// 번호가 밀리는 조항을 모든 법령(다른 법률·시행령·규칙 포함)에서 누가 인용하는지 찾는다. 몇 분 걸리므로 손으로 돌린다.
//   MOVED=moved.json LAW_OC=x node scripts/check-citation-drift.mjs      신구표에서 밀리는 항 뽑기
//   LAW_OC=... node scripts/check-citation-wide.mjs moved.json 캐시폴더 결과.json
// 1) 시행 판본을 날짜순으로 열어 실제로 밀리는 첫 날을 확정 2) 본문 검색으로 인용 법령을 찾아 받기 3) 읽기
// 4) 인용하는 법령의 다음 개정본에서 이미 고쳐지는지(pend) 보기. 결과는 후보다: pend 에 새 번호가 있으면 빼고, 원문을 읽어 확인한 것만 citation-drift.json 에 넣는다.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
const OC = process.env.LAW_OC, [movedFile, DIR, OUT] = process.argv.slice(2);
if (!OC || !OUT) { console.error('사용법은 파일 위쪽 설명 참고'); process.exit(2); }
const R = f => JSON.parse(readFileSync(f, 'utf8')), A = x => [].concat(x ?? []), S = x => Array.isArray(x) ? x.map(S).join(' ') : String(x ?? '');
const T = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10).replace(/-/g, ''), CIR = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const clean = s => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
async function api(p, q) {
  for (let a = 0; a < 4; a++) {
    try {
      const u = new URL('https://www.law.go.kr/DRF/' + p); for (const [k, v] of Object.entries({ OC, type: 'json', ...q })) u.searchParams.set(k, v);
      return JSON.parse(await (await fetch(u, { headers: { Referer: 'https://patchkr.com', 'User-Agent': 'Mozilla/5.0 (compatible; patchkr/1.0)' }, signal: AbortSignal.timeout(30000) })).text());
    } catch { await new Promise(r => setTimeout(r, 1000 * (a + 1))); }
  }
  return null;
}
const each = (n, list, f) => { const q = [...list]; return Promise.all(Array.from({ length: n }, async () => { for (let x; (x = q.shift()) !== undefined;) await f(x); })); };
const artNo = a => a.조문번호 + (a.조문가지번호 ? '의' + a.조문가지번호 : '');
const arts = b => A(b?.조문?.조문단위).filter(a => a.조문여부 === '조문');
const lines = a => [S(a.조문내용), ...A(a.항).flatMap(h => [S(h.항내용), ...A(h.호).flatMap(x => [S(x.호내용), ...A(x.목).map(m => S(m.목내용))])])].map(clean);
const par = (b, art) => { const o = {}; for (const h of A(arts(b).find(a => artNo(a) === art)?.항)) { const t = S(h.항내용).trim(), n = CIR.indexOf(t[0]) + 1; if (n) o[n] = clean(t.slice(1) + ' ' + A(h.호).map(x => S(x.호내용).trim()).join(' ')).trim(); } return o; };
const grams = s => { s = (s || '').replace(/\s|제\d+항/g, ''); const o = new Set(); for (let i = 0; i < s.length - 2; i++) o.add(s.slice(i, i + 3)); return o; };
const sim = (a, b) => { const x = grams(a), y = grams(b); let n = 0; for (const k of x) if (y.has(k)) n++; return 2 * n / (x.size + y.size || 1); };
async function versions(name) { // 지금 판본 하나와 앞으로 시행될 판본 전부
  const l = []; for (let p = 1; p < 4; p++) { const s = await api('lawSearch.do', { target: 'eflaw', query: name, display: 100, page: p, efYd: '20240101~20350101' }); if (!s) return null; const x = A(s.LawSearch?.law); l.push(...x); if (x.length < 100) break; }
  const m = l.filter(x => x.법령명한글 === name).sort((a, b) => a.시행일자.localeCompare(b.시행일자) || a.공포일자.localeCompare(b.공포일자));
  const out = []; for (const x of [...m.filter(x => x.시행일자 <= T).slice(-1), ...m.filter(x => x.시행일자 > T)]) out.push({ ef: x.시행일자, no: x.공포번호, pub: x.공포일자, mst: x.법령일련번호, b: (await api('lawService.do', { target: 'eflaw', MST: x.법령일련번호, efYd: x.시행일자 }))?.법령 });
  return out;
}

// 문장을 앞에서부터 읽으며 지금 가리키는 법률·조를 따라간다
const TK=/「([^」]+)」|(같은 법률?|(?<![가-힣)])이 법|(?<![가-힣「])법)(?= 제\d)|(같은 (?:법 )?(?:시행령|시행규칙|영|규칙)|(?<![가-힣「])(?:영|규칙))(?= 제\d)|제(\d+)조(?:의(\d+))?|(같은 조)|(같은 항)|제(\d+)항(?:제\d+호(?:의\d+)?)?(?:[가-하]목)?/g;
const LINK=/^(?:\s|,|ㆍ|및|또는|과|와|부터|까지|내지|각 호|본문|단서|전단|후단|외의 부분|제\d+호(?:의\d+)?|[가-하]목|\([^()]*\))*$/;
export function cites(lines,alias){const out=[];let last=null,lawArt=null;
 for(const line of lines){let cur=null,art=null,end=0,start=0;TK.lastIndex=0;let depth=null;
  for(const m of line.matchAll(TK)){const gap=line.slice(end,m.index);const linked=cur!==null&&LINK.test(gap);
   if(m[1]){cur=m[1];art=null;if(/법|법률$/.test(m[1])&&!/시행령|시행규칙|규정$/.test(m[1]))last=m[1];start=m.index}
   else if(m[2]){cur=m[2].startsWith('같은')?last:m[2]==='이 법'?'':alias||null;art=null;start=m.index;if(m[2]==='법'&&alias)last=alias}
   else if(m[3]){cur='';art=null}
   else if(m[4]){if(!linked)cur='';art=m[4]+(m[5]?'의'+m[5]:'');if(cur)lawArt=[cur,art]}
   else if(m[6]){if(!linked||!art){if(lawArt){[cur,art]=lawArt;start=m.index}}}
   else if(m[7]){end=m.index+m[0].length;continue}
   else if(m[8]){if(!(linked&&art)){cur='';art=null}else if(cur)out.push({law:cur,art,h:m[8],start,end:m.index+('제'+m[8]+'항').length,line,range:/부터\s*$/.test(gap)})}
   end=m.index+m[0].length}
 }return out}

const moved = R(movedFile), V = {}, SH = {};
await each(8, new Set(moved.map(m => m.law)), async n => { V[n] = await versions(n); });
for (const m of moved) {
  const vs = V[m.law]; if (!vs) { console.log('판본 목록 실패', m.law); continue; }
  const now = par(vs.find(v => v.ef <= T)?.b, m.art)[m.from]; if (!now) continue;
  for (const v of vs.filter(v => v.ef > T)) {
    const P = par(v.b, m.art), best = Object.entries(P).map(([k, t]) => [k, sim(now, t)]).sort((a, b) => b[1] - a[1])[0];
    if (best && best[0] !== String(m.from) && best[1] >= 0.8 && sim(now, P[m.from]) < 0.6) { SH[`${m.law}|${m.art}|${m.from}`] ??= { ef: v.ef, no: v.no, pub: v.pub, to: +best[0], now, same: P[m.from] || '' }; break; }
  }
}
const names = new Set(Object.keys(SH).map(k => k.split('|')[0])), cand = {};
console.log(`실제로 밀리는 항 ${Object.keys(SH).length}개, 법률 ${names.size}개`);
await each(6, names, async n => {
  for (let p = 1, t = 1; (p - 1) * 100 < t; p++) { const r = (await api('lawSearch.do', { target: 'law', search: 2, query: `"${n}"`, display: 100, page: p }))?.LawSearch; if (!r) { console.log('검색 실패', n, p); break; } t = +r.totalCnt; for (const x of A(r.law)) cand[x.법령일련번호] = x.법령명한글; }
});
mkdirSync(DIR, { recursive: true });
let bad = 0; const need = Object.keys(cand).filter(m => !existsSync(`${DIR}/${m}.json`));
console.log(`인용하는 법령 후보 ${Object.keys(cand).length}개, 새로 받을 것 ${need.length}개`);
await each(10, need, async mst => {
  const b = (await api('lawService.do', { target: 'law', MST: mst }))?.법령; if (!b?.조문) { bad++; console.log('받지 못함', cand[mst]); return; }
  writeFileSync(`${DIR}/${mst}.json`, JSON.stringify({ name: cand[mst], arts: arts(b).map(a => ({ no: artNo(a), t: S(a.조문제목), g: A(a.항).length ? A(a.항).map((h, i) => [...(i ? [] : [S(a.조문내용)]), S(h.항내용), ...A(h.호).flatMap(x => [S(x.호내용), ...A(x.목).map(m => S(m.목내용))])]) : [[S(a.조문내용)]] })) }));
});
const parent = n => (n.match(/^(.*) 시행(?:령|규칙)$/) || [])[1], out = [];
for (const f of readdirSync(DIR)) {
  if (!cand[f.replace('.json', '')]) continue;
  const b = R(`${DIR}/${f}`), alias = parent(b.name) || (JSON.stringify(b.arts[0] || '').match(/「([^」]+)」\s*\(이하 \\"법\\"이?라 한다/) || [])[1] || null;
  for (const a of b.arts) for (const g of a.g) for (const c of cites(g.map(clean), alias)) {
    const m = SH[`${c.law}|${c.art}|${c.h}`]; if (!m || b.name === c.law) continue;
    out.push({ sub: b.name, subMst: f.replace('.json', ''), subArt: a.no, subTitle: a.t, law: c.law, art: c.art, from: +c.h, ...m, key: c.line.slice(c.start, c.end), line: c.line });
  }
}
const P = {}; await each(6, new Set(out.map(o => o.sub)), async n => { P[n] = await versions(n); });
const db = existsSync('data/law/citation-drift.json') ? R('data/law/citation-drift.json').items : [], squash = s => s.replace(/[…\s]/g, '');
for (const o of out) {
  o.pend = P[o.sub] ? P[o.sub].filter(v => v.ef > T).map(v => { const a = arts(v.b).find(a => artNo(a) === o.subArt); return `${v.ef}/${v.no}: ${!v.b ? '본문 실패' : !a ? '조 없음' : cites(lines(a), parent(o.sub)).filter(c => c.law === o.law && c.art === o.art).map(c => c.h).join(',') || '인용 없음'}`; }) : '목록 실패';
  o.known = db.some(i => i.sub === o.sub && i.subArt === o.subArt && i.art === o.art && i.from === o.from && squash(o.line).includes(squash(i.quote).slice(6, 50)));
}
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`인용 ${out.length}건, 이미 목록에 있음 ${out.filter(o => o.known).length}건, 새 후보 ${out.filter(o => !o.known).length}건, 받지 못한 법령 ${bad}개`);
for (const o of out.filter(o => !o.known)) console.log(`· ${o.sub} 제${o.subArt}조 → ${o.law} ${o.art}/${o.from}→${o.to} (${o.ef}) ${o.key} | 다음 개정본 ${o.pend.length ? o.pend : '없음'}`);
