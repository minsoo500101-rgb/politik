#!/usr/bin/env node
/**
 * 내각·기관장·광역단체장 정적 페이지 — data/officials.json → cabinet.html · agency-heads.html · governors.html
 * 한 사람씩 나누지 않고 명단 한 쪽에 약력을 모두 싣는다: 1인당 10줄 안팎이라 나누면 얇은 페이지 60여 개가 된다(애드센스 '가치 낮은 콘텐츠').
 * officials.json 은 현직·약력을 출처 원문과 대조한 자료다. 사람이 바뀌면 그 파일을 먼저 고친다.
 * 사용: node scripts/build-official-pages.js  (뒤이어 extract-css.js · apply-hud.js)
 */
const fs = require('fs'), path = require('path');
const { ROOT, BASE, esc, page, write, crumbs } = require('./lib/static-page');
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const all = read('data/officials.json').people, arts = read('data/articles.json').items;
const day = (d) => { const [y, m, x] = d.split('-').map(Number); return `${y}년 ${m}월 ${x}일`; };
const host = (u) => { try { return new URL(u).hostname.replace(/^(www|m|v|biz|news)\./, ''); } catch { return ''; } };
const CSS = '.p{border-top:1px solid var(--bd);padding:18px 0 8px;scroll-margin-top:16px}.p h3{font-size:19px;margin:0}.p h3 small{font-size:14px;color:var(--dim);font-weight:400;margin-left:8px}.p ul{list-style:none;margin:8px 0;padding:0;font-size:14.5px}.p li{display:grid;grid-template-columns:128px minmax(0,1fr);gap:10px;padding:3px 0}.p li span{color:var(--dim);font-size:13.5px;font-variant-numeric:tabular-nums}@media(max-width:560px){.p li{grid-template-columns:116px minmax(0,1fr);gap:8px}}';
const FOOT = '약력과 재임 여부는 기관 누리집과 언론 보도를 대조해 확인했습니다. 확인하지 못한 내용은 싣지 않았습니다. 틀린 내용은 <a href="/about">소개 페이지</a>의 연락처로 알려 주세요. 특정 정당이나 인물을 지지하거나 반대하지 않습니다.';

const person = (o) => {
  const src = [...new Map(o.career.map((c) => c.source).concat(o.evidence.map((e) => e.url)).filter((u) => /^https?:/.test(u || '') && !/news\.google\.com/.test(u)).map((u) => [host(u), u])).entries()].slice(0, 6);
  const rel = arts.filter((a) => (a.people || []).includes(o.id)).slice(0, 3);
  const meta = [o.party, o.birth_year && `${o.birth_year}년생`, o.term_start && `${day(o.term_start)} 임기 시작`, o.vote_share && `득표율 ${o.vote_share}%`].filter(Boolean).join(' · ');
  return `<section class="p" id="${esc(o.id.replace(/^kr\./, '').replace(/\./g, '-'))}"><h3>${esc(o.name)}<small>${esc(o.role)}</small></h3>${meta ? `<div class="meta">${esc(meta)}</div>` : ''}
${o.career.length ? `<ul>${o.career.map((c) => `<li><span>${esc(c.period)}</span><div>${esc(c.text)}</div></li>`).join('')}</ul>` : '<p class="note">약력은 확인된 자료가 없어 싣지 않았다.</p>'}
${rel.length ? `<p class="note">관련 기사: ${rel.map((a) => `<a href="${esc(a.url)}">${esc(a.title)}</a>`).join(' · ')}</p>` : ''}
${src.length ? `<p class="note">출처: ${src.map(([h, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(h)}</a>`).join(', ')}</p>` : ''}</section>`;
};
const anchor = (o) => `<a href="#${esc(o.id.replace(/^kr\./, '').replace(/\./g, '-'))}">${esc(o.name)}</a>`;
const table = (head, rows) => `<div class="t"><table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
const NAV = [['/cabinet.html', '국무총리·장관'], ['/agency-heads.html', '기관장'], ['/governors.html', '시·도지사'], ['/mp.html', '국회의원 299명']];

function build(file, { h1, title, desc, lead, head, rows, people, extra = '' }) {
  const url = '/' + file, checked = people.map((p) => p.verified).sort().pop();
  const r = write(file, (d) => page({
    url, title, desc, tag: '<!-- mp -->', foot: FOOT, css: CSS,
    ld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: h1, url: BASE + url, inLanguage: 'ko', dateModified: d, mainEntity: { '@type': 'ItemList', numberOfItems: people.length, itemListElement: people.map((p, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'Person', name: p.name, jobTitle: p.role } })) } }, crumbs(['홈', '/'], [h1, url])],
    body: `<div class="top"><a href="/">대한민국 패치노트</a> · ${NAV.filter(([u]) => u !== url).map(([u, t]) => `<a href="${u}">${t}</a>`).join(' · ')}</div>
<h1>${esc(h1)}</h1><div class="meta">${day(checked)} 확인 기준</div>
<div class="lead">${lead}</div>
<h2>한눈에 보기</h2>${table(head, rows)}${extra}
<h2>약력</h2>${people.map(person).join('\n')}`,
  }));
  console.log(`${r.changed ? '갱신' : '그대로'} ${file} — ${people.length}명`);
}

const cab = all.filter((o) => o.kind === 'cabinet').sort((a, b) => (a.id === 'kr.pm' ? -1 : b.id === 'kr.pm' ? 1 : (/부총리/.test(b.role) - /부총리/.test(a.role))));
const since = cab.filter((o) => !o.acting && o.term_start >= '2026-09-01'), act = cab.filter((o) => o.acting);
build('cabinet.html', {
  h1: '이재명 정부 국무총리·장관 명단', title: `현재 장관 명단 2026 — 국무총리·부처별 장관 ${cab.length}명 약력 | 대한민국 패치노트`,
  desc: `2026년 12월 현재 국무총리와 부처별 장관 명단. 9월과 12월 개각 반영. 임기 시작일과 약력, 출처를 함께 정리했다.`,
  lead: `국무총리는 ${esc(cab[0].name)}이다. 2026년 9월 이후 ${since.length}개 부처 장관이 새로 임명됐다(${since.map((o) => esc(o.role.replace(/^.*겸 /, '').replace(/ 장관$/, '')) + ' ' + esc(o.name)).join(', ')}).${act.length ? ` ${act.map((o) => `${esc(o.role.replace(/ 직무대행.*$/, ''))}은 공석이며 ${esc(o.name)} 차관이 직무를 대행하고 있다`).join('. ')}.` : ''}`,
  head: ['직책', '이름', '임기 시작'], rows: cab.map((o) => [esc(o.role), anchor(o), o.term_start ? `<span style="white-space:nowrap">${o.term_start}</span>` : '직무대행']), people: cab,
});
const ag = all.filter((o) => o.kind === 'agency'), agAct = ag.filter((o) => o.acting);
build('agency-heads.html', {
  h1: '감사원장·경찰청장·국세청장 등 기관장 명단', title: `현재 기관장 명단 2026 — 감사원·경찰청·국세청·공소청 등 ${ag.length}명 | 대한민국 패치노트`,
  desc: `2026년 12월 현재 감사원장, 경찰청장, 국세청장, 중대범죄수사청장, 위원회 위원장, 공소청장 등 기관장 ${ag.length}명의 이름과 임기 시작일, 약력.`,
  lead: `헌법기관과 외청, 위원회, 공소청의 장 ${ag.length}명을 정리했다. 직무대행이나 직무대리 체제인 자리는 ${agAct.length}곳이다(${agAct.map((o) => esc(o.role.replace(/ \(.*$/, '')) + ' ' + esc(o.name)).join(', ')}). 2026년 10월 2일 검찰청이 공소청으로 바뀌었고, 중대범죄수사청이 새로 생겼다. 경찰청장과 방송미디어통신위원장은 이름이 김종철로 같지만 서로 다른 사람이다.`,
  head: ['직책', '이름', '임기 시작'], rows: ag.map((o) => [esc(o.role), anchor(o), o.term_start ? `<span style="white-space:nowrap">${o.term_start}</span>` : '대행']), people: ag,
});
const gv = [...new Map(all.filter((o) => o.kind === 'governor').map((o) => [o.role, o])).values()], byP = (p) => gv.filter((o) => o.party === p).length;
build('governors.html', {
  h1: '전국 시장·도지사 명단 (민선 9기)', title: `시도지사 명단 2026 — 민선 9기 광역단체장 ${gv.length}명 정당·득표율·약력 | 대한민국 패치노트`,
  desc: `2026년 6월 3일 지방선거로 뽑힌 광역단체장 ${gv.length}명의 정당, 득표율, 약력. 더불어민주당 ${byP('더불어민주당')}명, 국민의힘 ${byP('국민의힘')}명.`,
  lead: `민선 9기 광역단체장은 ${gv.length}명이다. 더불어민주당이 ${byP('더불어민주당')}명, 국민의힘이 ${byP('국민의힘')}명이다. 광주와 전남이 2026년 7월 1일 전남광주통합특별시로 합쳐지면서 17명에서 ${gv.length}명으로 줄었다. 임기는 2026년 7월 1일부터 2030년 6월 30일까지다.`,
  head: ['직책', '이름', '정당', '득표율'], rows: gv.map((o) => [esc(o.role), anchor(o), esc(o.party), o.vote_share ? o.vote_share + '%' : '']), people: gv,
  extra: '<p class="note">득표율은 중앙선거관리위원회 당선인명부의 최종 집계다. 선거 전체 결과는 <a href="/election-analysis-2026.html">제9회 지방선거 분석</a>에서 볼 수 있다.</p>',
});
