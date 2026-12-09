// 위기 지표 갱신(2026-12-09) — 점검 + 독립 검증(risk.v.json) 결과 3개 지표만 반영
//   household_debt: BIS 2026년 2분기 81.0%(API 직접 확인) · potential_growth: OECD 12월 전망 2.1% · national_debt: 2027 확정예산 문맥
//   나머지 5종(tfr·aging·grain·energy·credit)은 10/19 이후 새 공식 발표 없음
const fs = require('fs');
const path = require('path');
const P = path.join(__dirname, '../../data/risk-indicators.json');
const j = JSON.parse(fs.readFileSync(P, 'utf8'));
const set = (id, patch) => { const i = j.indicators.find((x) => x.id === id); if (!i) throw new Error(id); Object.assign(i, patch); };

set('household_debt', {
  value: '81.0', asof: '2026년 2분기 (BIS)',
  headline: '가계 빚이 GDP의 81% 수준이다. 비율은 내려가지만 빚 자체는 늘고 있다',
  context: 'BIS 기준 가계부채는 2026년 2분기 말 GDP의 81.0%로, 2016년 2분기 이후 가장 낮다. 1분기(85.1%)보다 4.1%p 내려갔다. 정점은 2021년 3분기 99.1%였다. 다만 빚이 줄어서가 아니라 명목 GDP가 더 빨리 늘어난 결과다. 가계부채 잔액은 약 2,400조 원으로 1분기보다 26조 원 늘었고, 여전히 주요국 중 상위권이다.',
});
set('potential_growth', {
  value: '2.1', asof: '2026 (OECD 12월 추정)',
  headline: '잠재성장률 추정치가 올라갔다. OECD는 2026년 2.1%, 2028년 2.3%로 본다',
  context: '나라가 무리 없이 낼 수 있는 성장률을 잠재성장률이라 한다. OECD는 2026년 12월 경제전망에서 한국의 잠재성장률을 2026년 2.1%, 2027년 2.2%, 2028년 2.3%로 추정했다. 6월에는 2026년 1.7%, 2027년 1.5%대로 내려갈 것으로 봤지만 상향 조정했다. 한국은행도 2026~2028년 연평균을 2.4% 내외로 추정해 2021~2025년(2.3%)보다 0.1%p 높게 봤다. 한국은행 추정에서 노동 기여도는 0.3%p로 직전 기간과 같고, 총요소생산성 기여도가 0.8%p에서 1.3%p로 커졌다. 한국은행은 생산성이 높은 IT 산업의 비중 확대가 반영됐을 가능성을 들었다. OECD는 반도체 호황의 강도와 지속 기간을 전망의 주된 불확실성으로 꼽았다.',
});
set('national_debt', {
  context: '2025년 결산 기준 국가채무(D1)는 1,304조5,000억 원으로 1년 새 129조 원 늘었고, GDP 대비 49.0%다. 2026년 본예산 편성 당시(2025년 8월)에는 51.6%로 50%를 넘을 것으로 전망됐다. 2026년 12월 2일 국회를 통과한 2027년 예산 기준 국가채무는 1,509조5,000억 원, GDP 대비 48.0%로 전망된다. 비율은 내려가지만 금액은 계속 늘고 있다. 국가재정운용계획(2026년 9월)은 2030년 49.0%를 전망한다. 관리재정수지 적자는 2025년 GDP의 3.9%였다.',
});
// potential_growth 신호(yellow)는 유지 — 2.1%는 여전히 2010년대 초(3%대)보다 낮다. 판단은 crisis.html 기준선과 같다.

j.updatedAt = '2026-12-09';
j.version = (j.version || 0) + 1;
fs.writeFileSync(P, JSON.stringify(j, null, 2) + '\n');
console.log('ok version', j.version, j.indicators.map((i) => `${i.id}=${i.value || 'live'}(${i.asof})`).join(' '));
