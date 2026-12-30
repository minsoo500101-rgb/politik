#!/usr/bin/env node
// law-citation.html(곧 어긋나는 법령 인용) 만들기.
// 목록은 사람이 원문으로 확인한 data/law/citation-drift.json 이고, 여기서는 하위 법령에 새 개정본이 나왔을 때만
// 본문을 받아 인용이 고쳐졌는지 본다(LAW_OC 가 없으면 상태 확인은 건너뛰고 화면만 만든다).
// 새 후보 찾기는 check-citation-drift.mjs — 후보는 확인 전에 여기에 넣지 말 것. 신구표의 시행일은 번호가 밀리는 날보다
// 늦을 수 있어(2028 이라던 종합부동산세법이 실제로는 2027-01-01) 시행 판본을 날짜순으로 열어 처음 밀리는 날을 써야 한다.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const DB = 'data/law/citation-drift.json', PAGE = 'law-citation.html', OC = process.env.LAW_OC;
const db = JSON.parse(readFileSync(DB, 'utf8'));
const raw = JSON.parse(readFileSync('data/law/index.json', 'utf8'));
const index = Array.isArray(raw) ? raw : Object.values(raw).find(Array.isArray);
const A = x => Array.isArray(x) ? x : x == null ? [] : [x];
const S = x => Array.isArray(x) ? x.map(S).join(' ') : String(x ?? '');
const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
const jo = a => { const [n, g] = a.split('의'); return `제${n}조${g ? '의' + g : ''}`; };

// 묶어서 쓴 인용(법 제5조제1항 및 제6조제2항)은 key 에 원문 그대로 적는다. 고쳐졌는지는 어긋난 번호 부분만으로 본다.
const key = i => i.key || `법 ${jo(i.art)}제${i.from}항`;
const old = i => { const n = `${jo(i.art)}제${i.from}항`; return i.key?.endsWith(n) ? n : key(i); };

// 사이트 법령 목록에 없는 것(대법원규칙 등)은 법제처 검색으로 최신 개정본을 찾는다
async function latest(name) {
  for (let a = 0; a < 3; a++) {
    try {
      const u = `https://www.law.go.kr/DRF/lawSearch.do?OC=${encodeURIComponent(OC)}&type=json&target=eflaw&display=100&query=${encodeURIComponent(name)}`;
      const l = A(JSON.parse(await (await fetch(u, { headers: { Referer: 'https://patchkr.com' }, signal: AbortSignal.timeout(20000) })).text()).LawSearch?.law).filter(x => x.법령명한글 === name);
      const x = l.sort((a, b) => (b.공포일자 + b.시행일자).localeCompare(a.공포일자 + a.시행일자))[0];
      if (x) return { mst: x.법령일련번호, pubNo: x.공포번호, pub: x.공포일자, ef: x.시행일자 };
    } catch { /* 재시도 */ }
    await new Promise(r => setTimeout(r, 1500 * (a + 1)));
  }
  return null;
}
async function law(mst) {
  for (let a = 0; a < 4; a++) {
    try {
      const u = `https://www.law.go.kr/DRF/lawService.do?OC=${encodeURIComponent(OC)}&type=json&target=law&MST=${mst}`;
      const t = await (await fetch(u, { headers: { Referer: 'https://patchkr.com', 'User-Agent': 'Mozilla/5.0 (compatible; patchkr/1.0)' }, signal: AbortSignal.timeout(20000) })).text();
      const b = t.trim() && JSON.parse(t); if (b?.법령?.조문) return b;
    } catch { /* 재시도 */ }
    await new Promise(r => setTimeout(r, 1500 * (a + 1)));
  }
  return null;
}
let failed = 0, fixed = 0;
if (OC) {
  const open = db.items.filter(i => i.status === 'open');
  for (const sub of new Set(open.map(i => i.sub))) {
    const its = open.filter(i => i.sub === sub);
    const newest = index.filter(e => e.name === sub).sort((a, b) => (b.pub + b.ef).localeCompare(a.pub + a.ef))[0] || await latest(sub);
    if (!newest) { failed++; console.log('찾지 못함', sub); continue; }
    if (its.every(i => i.subMst === String(newest.mst))) continue;
    const b = await law(newest.mst); if (!b) { failed++; console.log('받지 못함', sub); continue; }
    for (const i of its) {
      const a = A(b.법령.조문.조문단위).find(a => a.조문여부 === '조문' && a.조문번호 + (a.조문가지번호 ? '의' + a.조문가지번호 : '') === i.subArt);
      const t = a ? JSON.stringify(a).replace(/\\"/g, '"').replace(/\s+/g, ' ') : '';
      if (!t.includes(old(i))) { i.status = 'fixed'; i.fixedNo = newest.pubNo; i.fixedPub = newest.pub; i.fixedEf = newest.ef; fixed++; console.log('고쳐짐', sub, jo(i.subArt)); }
      i.subMst = String(newest.mst);
    }
  }
  if (!failed) db.checked = today;
  if (fixed) db.updated = today; // 검색엔진에 알리는 수정일은 내용이 바뀐 날만
  writeFileSync(DB, JSON.stringify(db, null, 1) + '\n');
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const d = y => { y = y.replace(/-/g, ''); return `${y.slice(0, 4)}년 ${+y.slice(4, 6)}월 ${+y.slice(6, 8)}일`; };
const slug = n => n.replace(/[\\/:*?"<>|#%&\s]+/g, '');
const open = db.items.filter(i => i.status === 'open'), done = db.items.filter(i => i.status === 'fixed');
const by = (l, f) => { const m = new Map(); for (const x of l) { const k = f(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); } return [...m.values()]; };
const mark = i => { const k = key(i), [a, ...r] = i.quote.split(k); return `${esc(a)}<mark>${k}</mark>${esc(r.join(k))}`; };
const card = g => {
  const f = g[0], page = `law/${slug(f.law)}.html`, past = f.ef <= today.replace(/-/g, '');
  return `<section class="row" id="${slug(f.law)}-${f.ef}"><div class="meta">${d(f.ef)} 시행${past ? ' · 이미 시행됨' : ''} · 법률 제${f.lawNo}호</div><h3 class="nm">${esc(f.law)}</h3>
${by(g, i => i.art + '/' + i.from).map(m => { const i = m[0]; return `<div class="mv"><p class="mvh"><b>${jo(i.art)}</b> 제${i.from}항 → <b>제${i.to}항</b></p>
<ul class="ct">${m.map(c => `<li><span class="sb">${esc(c.sub.replace(c.law, '').trim())} ${jo(c.subArt)}${c.subTitle ? `(${esc(c.subTitle)})` : ''}</span><q>${mark(c)}</q></li>`).join('')}</ul>
<details><summary>조문으로 비교하기</summary><dl><dt>지금 제${i.from}항</dt><dd>${esc(i.now)}</dd><dt>시행 뒤 제${i.from}항</dt><dd>${esc(i.same)}</dd></dl></details></div>`; }).join('\n')}
<div class="acts">${existsSync(page) ? `<a href="/law/${encodeURIComponent(slug(f.law))}.html">바뀌는 조문 보기 →</a>` : ''}<a href="https://www.law.go.kr/lsSc.do?menuId=1&amp;query=${encodeURIComponent(f.law)}" target="_blank" rel="noopener">법제처 원문 ↗</a></div></section>`;
};
const next = open.filter(i => i.ef > today.replace(/-/g, ''))[0];
const html = `<p class="sum"><b>${open.length}건</b> · 법률 ${new Set(open.map(i => i.law)).size}개${next ? ` · 가장 이른 날 ${d(next.ef)}` : ''}</p>
<details class="toc"><summary>법률별로 보기</summary><ul>${by(open, i => i.ef + i.law).map(g => `<li><a href="#${slug(g[0].law)}-${g[0].ef}">${esc(g[0].law)}</a> <span>${d(g[0].ef)} · ${g.length}건</span></li>`).join('')}</ul></details>
${by(open, i => i.ef + i.law).map(card).join('\n')}
${done.length ? `<h2>고쳐진 인용 ${done.length}건</h2><ul class="ok">${done.map(i => `<li>${esc(i.sub)} ${jo(i.subArt)} <span>제${i.fixedNo}호, ${d(i.fixedPub)} 공포</span></li>`).join('')}</ul>` : ''}`;
const p = readFileSync(PAGE, 'utf8'), nl = p.includes('\r\n') ? '\r\n' : '\n';
const put = (s, k, v) => { const re = new RegExp(`(<!-- ${k}:START -->)[\\s\\S]*?(<!-- ${k}:END -->)`); if (!re.test(s)) throw new Error(k + ' 표시가 없다'); return s.replace(re, (_, a, b) => a + v + b); };
const text = s => s.replace(/<[^>]+>/g, '').trim();
const faq = [...p.slice(p.indexOf('<div class="faq">')).matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(m => ({ '@type': 'Question', name: text(m[1]), acceptedAnswer: { '@type': 'Answer', text: text(m[2]) } }));
const URL0 = 'https://patchkr.com/law-citation.html';
const ld = [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: '곧 어긋나는 법령 인용', description: `법률의 항 번호가 밀리는데 시행령이나 다른 법령이 아직 옛 번호를 인용하는 곳 ${open.length}건`, url: URL0, inLanguage: 'ko', datePublished: '2026-12-30', dateModified: db.updated, isBasedOn: 'https://www.law.go.kr', isPartOf: { '@type': 'WebSite', name: '대한민국 패치노트', url: 'https://patchkr.com' },
  mainEntity: { '@type': 'ItemList', numberOfItems: by(open, i => i.ef + i.law).length, itemListElement: by(open, i => i.ef + i.law).map((g, n) => ({ '@type': 'ListItem', position: n + 1, name: `${g[0].law} (${d(g[0].ef)} 시행, ${g.length}건)`, url: `${URL0}#${encodeURIComponent(slug(g[0].law))}-${g[0].ef}` })) } },
  { '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: 'ko', mainEntity: faq }];
let out = put(p, 'LD', ld.map(x => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('')); out = put(out, 'CITE', '\n' + html + '\n'); out = put(out, 'CHECKED', d(db.checked));
writeFileSync(PAGE, out.replace(/\r?\n/g, nl));
console.log(`남은 인용 ${open.length}건, 고쳐진 인용 ${done.length}건(이번에 ${fixed}건), 받지 못한 법령 ${failed}개`);
