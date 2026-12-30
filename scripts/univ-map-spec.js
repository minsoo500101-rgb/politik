#!/usr/bin/env node
/** data/univ-votes.json → 기사 스펙(content/specs/2026-12-23-univ.json + .home.json). 본문 숫자는 모두 데이터에서 계산한다.
 *  주의: 12/30부터 본문을 손으로 고쳤다. 돌리면 그 본문을 덮어쓰고, 가결인데 표수가 없는 학교에서 멈춘다. 지도만 바꿀 때는 build-univ-map.js 를 쓴다. */
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..'), D = JSON.parse(fs.readFileSync(path.join(R, 'data/univ-votes.json'), 'utf8'));
const nf = (n) => Number(n).toLocaleString('ko-KR'), by = (s) => D.schools.filter((x) => x.status === s);
const P = by('passed').map((s) => ({ ...s, v: s.votes.find((v) => v.total) })).sort((a, b) => b.v.total - a.v.total);
const sum = (k) => P.reduce((a, s) => a + (s.v[k] || 0), 0);
const T = sum('total'), F = sum('for'), pct = (a, b) => (Math.round((a / b) * 1000) / 10).toFixed(1);
const uni = new Set(P.map((s) => s.name.replace(/\(.*/, ''))).size;
const lo = P.slice().sort((a, b) => a.v.for / a.v.total - b.v.for / b.v.total)[0], hi = P.slice().sort((a, b) => b.v.for / b.v.total - a.v.for / a.v.total)[0];
const sch = by('scheduled'), day = (d) => sch.filter((s) => s.date === d).map((s) => (s.short || s.name.replace(/\(.*\)/, '')).replace(/^외대/, '한국외대')), md = (d) => d.slice(5).replace('-', '/');
const today = day('2026-12-23'), later = sch.length - today.length;
const label = P.length === uni ? `${uni}개 대학` : `${uni}개 대학 총회 ${P.length}건`;
const AS = (([d, t]) => { const [, m, dd] = d.split('-').map(Number), [h, mi] = t.split(':').map(Number); return `${m}월 ${dd}일 ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${mi ? ` ${mi}분` : ''}`; })(D.asOf.split(' '));
const nm = (s) => s.name.replace(/\((.*)\)/, ' $1');
const slug = 'university-student-votes-impeachment-map-dec-2026';
const rows = P.map((s, i) => `행${i + 1}: ${s.name} | ${md(s.date)} | ${nf(s.v.for)} / ${nf(s.v.total)} | ${pct(s.v.for, s.v.total)}% | ${s.v.against == null ? '-' : nf(s.v.against)} | ${s.v.abstain == null ? '-' : nf(s.v.abstain)} | ${typeof s.quorum === 'number' ? nf(s.quorum) + '명' : '-'}`).join('\n');
const dates = [...new Set(sch.map((s) => s.date))].filter((d) => d > '2026-12-23').sort();
const art = {
  slug, domain: '사회·재난', kicker: '🗺️ 사회·재난 · 대학 학생총회 표결 지도',
  headline: `대학별 '대법원장 탄핵소추 규탄' 표결 지도…${label} 가결`, eventDate: '2026-12-23',
  dek: `조희대 대법원장 탄핵소추를 규탄하는 결의안을 표결한 대학 학생총회를 지도와 표로 정리했다. ${AS} 기준 가결 ${P.length}건, 예정·진행 중 ${sch.length}곳, 무산 ${by('failed_quorum').length}곳이다.`,
  lead: `${AS} 기준으로 <b>${label}</b>에서 탄핵소추 규탄 결의안이 가결됐다. 표결에 참여한 학생은 모두 <b>${nf(T)}명</b>이고, 이 중 ${nf(F)}명(${pct(F, T)}%)이 찬성했다. 이 수치는 총회에 나온 학생들의 표결 결과이며 전체 재학생의 여론을 뜻하지 않는다.`,
  kpis: [{ n: `${P.length}건`, l: '규탄 결의안 가결' }, { n: `${nf(T)}명`, l: '가결된 총회의 표결 참여' }, { n: `${pct(F, T)}%`, l: '표결 참여자 중 찬성' }, { n: `${sch.length}곳`, l: '예정·진행 중' }],
  sections: [
    { h2: '학교별 표결 결과', content: `찬성률은 표결에 참여한 인원을 분모로 다시 계산했다. 가장 높은 곳은 ${nm(hi)}(${pct(hi.v.for, hi.v.total)}%), 가장 낮은 곳은 ${nm(lo)}(${pct(lo.v.for, lo.v.total)}%)다.\n\n표: 학교 | 날짜 | 찬성 / 표결 | 찬성률 | 반대 | 기권 | 정족수\n${rows}\n\n안건 이름은 학교마다 조금씩 다르지만 모두 국회의 탄핵소추안 가결을 규탄하는 내용이다. 전남대·경기대·제주대·포스텍은 처음에 입장을 정하거나 논의하는 안건으로 총회를 소집했고, 총회에서 규탄으로 결론을 냈다. 제주대에서는 총학생회 입장문에 '규탄'이 빠졌다는 반발로 총회가 한 차례 중단됐고, 24일 새벽 다시 소집한 총회에서 규탄 결의문을 채택했다. 후속 행동을 중앙운영위원회에 맡기는 안건은 반대 404명으로 부결됐다.\n\n서울과기대 학생총회도 23일 입장문을 562명(99.6%)의 찬성으로 채택했다. 입장문은 국회에 소추의 법적 근거를 밝히라고 요구했지만 소추를 직접 규탄하는 표현은 없었다. 그래서 지도에서 '성명·조사'로 표시하고 합계에서 뺐다. 언론이 20곳으로 집계할 때도 서울과기대는 빠져 있다.\n\n서울대는 헌법재판소에 공정하고 신속한 심리를 촉구하는 안건도 따로 표결해 1,819명(87.8%)의 찬성으로 가결했다.` },
    { h2: '표결을 읽을 때 주의할 점', content: `총회에는 결의안에 관심이 큰 학생이 더 많이 나왔을 수 있다. 정족수는 재적의 10분의 1 안팎이거나 정해진 인원수인 학교가 많아서, 가결됐다고 해서 재학생 과반이 찬성했다는 뜻은 아니다.\n\n한남대는 사전 참석 신청이 기준에 못 미쳐 총회가 열리지 않았다. 중앙운영위원회는 이 결과가 학생들의 찬성이나 반대를 뜻하지 않는다고 밝혔다. 24일부터 총회를 다시 열자는 연서명을 받아 소집 기준을 넘겼으나 새 날짜는 정해지지 않았다.\n\n전남대 여수캠퍼스 총회는 23일 오후 1시에 소집돼 25일 오전 0시 51분까지 이어졌으나, 정족수 250명에 못 미치는 105명이 참석해 표결 없이 끝났다.\n\nKAIST가 12~13일에 한 정책투표는 성격이 다르다. 소추에 대한 찬반이 아니라 총학생회가 대응할지를 물었기 때문에 합계에서 뺐다. KAIST는 28일 비상 학생총회에서 규탄 결의안을 표결할 예정이다. UNIST도 비슷한 의견 수렴을 했으며, 29일 학생총회에서 공식 입장을 정한다.` },
    { h2: '파면을 촉구하는 학생들', content: `이번 조사에서 규탄 결의안이 부결된 총회나, 탄핵소추에 찬성하는 결의를 채택한 총회는 확인되지 않았다. 다만 학생 대표기구에서는 부결 사례가 있었다. 서울대 연석회의 운영위원회는 12일 전국 대학 공동행동 참여안과 교내 시국선언안을 부결했다. 중앙대 중앙운영위원회도 18일 총회 개최 요구안을 부결했다가 19일 다시 표결해 통과시켰다.\n\n총회 밖에서는 파면을 촉구하는 학생들의 활동도 이어지고 있다. 24일 대구지방법원 앞에서는 전국 대학생 모임 대구지부가 기자회견을 열고, 탄핵에 찬성하는 서명에 대구·경북 대학 재학생과 졸업생 325명이 참여했다고 밝혔다. 이화여대·연세대·건국대·가톨릭대 등에서도 파면 촉구 연서명이 진행 중이다. 이화여대 연서명에는 400여 명이 참여했다고 주최 측이 추산했다. 교수와 연구자들도 23일 헌법재판소 앞에서 파면 촉구 연서명을 중간 발표했고, 서명자는 24일 오후 1,046명으로 늘었다고 밝혔다.\n\n24일 국회 의원회관에서는 '내란청산과 사법개혁을 요구하는 전국 대학생 모임'이 토론회를 열고 대법원장 파면을 요구했다. 이 모임은 총학생회 공동행동에 두 차례 토론을 제안했지만 답을 받지 못했다고 밝혔다.\n\n탄핵에 찬성하는 학생들은 소추가 삼권분립을 훼손하는 것이 아니라 헌법에 따른 견제라고 주장한다. 한 서울대생은 여러 총회장에서 탄핵에 찬성하는 학생에게 조롱과 야유가 쏟아졌다고 말했다. 고려대에서는 총회 결의를 비판한 대자보가 22일 훼손돼 경찰에 고소장이 접수됐다.\n\n15일에는 '내란청산과 사법개혁을 바라는 전국 대학생 모임' 등이 헌법재판소 앞에서 파면을 촉구했다. 주최 측은 19개 대학 학생이 참여했다고 밝혔다. 22일에는 인하대·인천대·경인여대 학생 10명이 인천시청 앞에서 탄핵 인용을 요구했다. 충남대 정문 앞에서는 대전지역 대학생 모임이 15일 기자회견을 열었다. 한국외대에서는 재학생 18명을 포함한 구성원 217명이 파면 촉구 연서명에 참여했다.\n\n경상국립대와 국립창원대에서는 일부 학생이 총학생회 성명이 의견 수렴 없이 나왔다고 비판했다. 국회 탄핵소추위원단은 26일 대학생을 만나 소추 배경을 설명하는 시국대화를 열겠다고 밝혔다. 구체적인 일정은 나오지 않았다. 같은 날 시민단체 촛불행동은 헌법재판소 근처에서 파면을 촉구하는 집회를 열었다.\n\n전남대 총학생회장은 14일 소추를 정당한 견제라고 평가하는 성명을 냈다가, 총학생회의 공식 입장처럼 보였다는 비판에 사과하고 삭제했다.` },
    { h2: '앞으로 열리는 총회', content: `26일 이후로 날짜가 잡힌 총회는 ${later}곳이다. 언론 보도로 날짜를 확인한 곳만 실었다. 시각·장소·정족수를 확인하지 못한 곳은 지도 상세에 표시했다.\n\n표: 날짜 | 학교\n${dates.map((d, i) => `행${i + 1}: ${md(d)} | ${day(d).join(', ')}`).join('\n')}\n\n정족수를 채우지 못하면 총회가 열리지 않거나 연기될 수 있다.\n\n23일 저녁에는 전국 대학 총학생회 공동행동이 서울 신촌에서 집회를 열고 국회 앞까지 행진했다. 주최 측은 신촌에 약 5,000명, 국회 앞에는 시민을 합쳐 약 8,500명이 모였다고 추산했다. 경찰 추산은 확인하지 못했다. 공동행동은 24일 정치권과 접촉할 뜻을 밝혔다. 25일에는 다음 주에 회의를 열어 추가 집회 등 후속 행동을 정하겠다고 했다. 2차 총궐기 날짜는 정해지지 않았다.\n\n27일 오후 1시에는 중·고등학생들이 국회의사당역 앞에서 탄핵소추에 반대하는 집회를 열고, 국민의힘 당사와 더불어민주당 당사 쪽으로 행진할 계획이다.` },
  ],
  caveats: [`${AS}까지 확인한 보도와 학생회 발표를 모은 것으로, 전국 대학을 빠짐없이 조사한 결과가 아니다. 특히 성명만 낸 대학은 일부만 실었다.`, '학생이 만든 비공식 집계에서 가져왔던 자료는 그 집계의 이용 조건에 맞지 않아 모두 뺐다. 이 때문에 일부 안건의 표수와 정족수가 빠져 있다. 뺐던 예정 총회는 언론 보도로 확인된 곳만 다시 넣었다.', '보도마다 수치가 다른 학교는 어느 값을 왜 골랐는지 지도 상세에 적었다.'],
};
if (process.env.PEEK) console.log(JSON.stringify(art, null, 1));
module.exports = { art, slug };
const ex = JSON.parse(fs.readFileSync(path.join(R, 'content/specs/2026-12-23.json'), 'utf8')), a0 = ex.articles[0];
const PR = { 'kyosu.net': '교수신문', 'inews24.com': '아이뉴스24', 'weekly.khan.co.kr': '주간경향', 'sisajournal.com': '시사저널', 'nocutnews.co.kr': '노컷뉴스', 'fnnews.com': '파이낸셜뉴스', 'etoday.co.kr': '이투데이', 'channelpnu.pusan.ac.kr': '채널PNU', 'seoul.co.kr': '서울신문', 'newstnt.com': '뉴스티앤티', 'news.tf.co.kr': '더팩트', 'daejonilbo.com': '대전일보', 'thepublic.kr': '더퍼블릭', 'news1.kr': '뉴스1', 'khan.co.kr': '경향신문', 'biz.heraldcorp.com': '헤럴드경제', 'cctoday.co.kr': '충청투데이', 'hankyung.com': '한국경제', 'v.daum.net': '다음뉴스', 'imaeil.com': '매일신문', 'asiatoday.co.kr': '아시아투데이', 'edaily.co.kr': '이데일리', 'segye.com': '세계일보', 'kmib.co.kr': '국민일보', 'newsis.com': '뉴시스', 'goodmorningcc.com': '굿모닝충청', 'daily.hankooki.com': '데일리한국', 'koreancenter.or.kr': '연합뉴스(koreancenter.or.kr 게재)', 'wikitree.co.kr': '위키트리', 'mediainnews.com': '미디어인뉴스', 'pressian.com': '프레시안', 'news.nate.com': '네이트뉴스', 'm.news.nate.com': '네이트뉴스', 'pn.or.kr': '평화뉴스', 'newspost.kr': '뉴스포스트', 'ohmynews.com': '오마이뉴스' };
const press = (u) => { const h = new URL(u).host.replace(/^www\./, ''); return PR[h] || h; };
const srcs = []; const seen = new Set();
for (const s of [...P, ...by('failed_quorum'), ...D.schools.filter((x) => x.name === '서울과기대')]) { const u = (s.urls || []).find((x) => x); if (u && !seen.has(u)) { seen.add(u); srcs.push(`${press(u)} — ${nm(s)} 총회 보도 — ${u}`); } }
for (const c of D.counterVoices) if (!seen.has(c.url)) { seen.add(c.url); srcs.push(`${press(c.url)} — ${c.who} — ${c.url}`); }
art.sources = srcs;
art.nav = [{ href: '/chief-justice-cho-impeachment-trial-witnesses-2026-12-23.html', label: '조희대 탄핵심판 29일 첫 준비기일(12/23)' }, { href: '/chief-justice-cho-impeachment-passed-2026-12-10.html', label: '조희대 대법원장 탄핵소추안 가결(12/10)' }];
fs.writeFileSync(path.join(R, 'content/specs/2026-12-23-univ.json'), JSON.stringify({ today: ex.today, articles: [art] }, null, 1));
fs.writeFileSync(path.join(R, 'content/specs/2026-12-23-univ.home.json'), JSON.stringify([{ slug, d: D.asOf.slice(0, 10), ic: '🗺️', tt: `대학별 탄핵소추 규탄 표결 지도`, sub: `학생총회 <b>${P.length}건 가결</b>, 표결 참여 ${nf(T)}명·찬성 ${pct(F, T)}%` }], null, 1));
