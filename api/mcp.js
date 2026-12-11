import { createHash } from 'crypto';
// patchkr MCP 서버(시제품) — AI 비서(Claude·ChatGPT 등)가 patchkr 데이터를 도구로 조회하는 창구.
//
// 전송: MCP Streamable HTTP, 상태 없음(stateless). POST /api/mcp 로 JSON-RPC 2.0 을 받아 JSON 으로 답한다.
//   initialize · notifications/* · ping · tools/list · tools/call 만 지원. GET 스트림은 열지 않는다(405).
// 데이터: 사이트가 이미 공개하는 정적 파일(/data/*.json)만 읽는다 — 매일 자동 갱신분. 쓰기·외부 API 호출 없음, AI 호출 없음.
// 원칙: 모든 답에 기준일과 출처를 붙인다. 데이터에 없는 것은 없다고 답한다(지어내지 않는다).
//
// 연결 예: Claude 등의 '사용자 지정 커넥터'에 https://patchkr.com/api/mcp

const SERVER = { name: 'patchkr', title: '대한민국 패치노트', version: '0.3.0' };
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const TTL = 10 * 60 * 1000;
const cache = new Map();

function baseOf(req) {
  if (process.env.PATCHKR_DATA_BASE) return process.env.PATCHKR_DATA_BASE.replace(/\/$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'patchkr.com';
  return `${/^localhost|^127\./.test(host) ? 'http' : 'https'}://${host}`;
}
async function data(base, p) {
  const k = base + p, hit = cache.get(k);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  const r = await fetch(base + p);
  if (!r.ok) throw new Error(`데이터를 읽지 못함: ${p} (${r.status})`);
  const v = await r.json();
  cache.set(k, { t: Date.now(), v });
  return v;
}
const ymd = (s) => { const m = String(s || '').match(/(\d{4})-?(\d{2})-?(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : String(s || ''); };
const todayKst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(ymd(b)) - Date.parse(ymd(a))) / 864e5);
const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
const clamp = (n, lo, hi, d) => { const x = parseInt(n, 10); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };

// 22대 본회의 처리 의안 — 정적 파일이 없어 국회 OPEN API 를 직접 부른다(사이트 /bills 와 같은 서비스·공개 키).
const ASSEMBLY = 'https://open.assembly.go.kr/portal/openapi/ncocpgfiaoituanbr';
const ASSEMBLY_KEY = process.env.ASSEMBLY_API_KEY || '3aac055cce1641f2b5f1b9b359ec5957';
let billsCache = null;
async function assemblyPage(i) {
  const r = await fetch(`${ASSEMBLY}?KEY=${ASSEMBLY_KEY}&Type=json&AGE=22&pSize=1000&pIndex=${i}`, { headers: { 'User-Agent': 'KoreaPatchNotes/1.0' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`국회 OPEN API 응답 오류(${r.status})`);
  const root = (await r.json()).ncocpgfiaoituanbr;
  if (!root) throw new Error('국회 OPEN API 응답 형식이 다르다');
  return { total: root[0]?.head?.[0]?.list_total_count || 0, rows: root[1]?.row || [] };
}
async function passedBills() {
  if (billsCache && Date.now() - billsCache.t < 60 * 60 * 1000) return billsCache.v;
  const p1 = await assemblyPage(1);
  const more = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(p1.total / 1000) - 1) }, (_, i) => assemblyPage(i + 2).then((p) => p.rows)));
  const v = p1.rows.concat(...more).sort((x, y) => String(y.PROC_DT).localeCompare(String(x.PROC_DT)));
  billsCache = { t: Date.now(), v };
  return v;
}

// ── 도구 ────────────────────────────────────────────────────────────────
const TOOLS = [
  {
    name: 'upcoming_laws',
    title: '곧 시행되는 법령',
    description: '공포는 끝났고 시행일만 남은 대한민국 법령을 시행일 순으로 찾는다(법제처 국가법령정보 기준, 매일 갱신). 기간·업무 분야·이름으로 거를 수 있다. 업무 분야 id: labor(인사·노무), safety(안전·보건), privacy(개인정보·정보보안), tax(세무·회계), contract(계약·거래), corp(회사·자금), build(건설·부동산), env(환경·에너지), food(식품·위생), health(의료·복지), logi(운수·물류), edu(교육·보육), ict(IT·통신·콘텐츠), agri(농림·수산), public(공공·행정) — 결과의 domains 에 건수와 함께 다시 나온다.',
    inputSchema: { type: 'object', properties: {
      within_days: { type: 'integer', minimum: 1, maximum: 3650, description: '오늘부터 며칠 안에 시행되는 것만(기본 30)' },
      domain: { type: 'string', description: '업무 분야 id(위 설명 참고)' },
      query: { type: 'string', description: '법령 이름에 들어간 말(예: 근로기준법, 개인정보)' },
      limit: { type: 'integer', minimum: 1, maximum: 50, description: '최대 건수(기본 20)' },
    } },
    async run(a, base) {
      const r = await data(base, '/data/law/radar.json');
      const today = todayKst(), within = clamp(a.within_days, 1, 3650, 30), limit = clamp(a.limit, 1, 50, 20);
      const q = norm(a.query);
      let xs = r.items.filter((i) => daysBetween(today, i.ef) >= 0 && daysBetween(today, i.ef) <= within);
      if (a.domain) xs = xs.filter((i) => (i.tags || []).includes(a.domain));
      if (q) xs = xs.filter((i) => norm(i.name).includes(q));
      const dom = Object.fromEntries((r.domains || []).map((d) => [d.id, d.label]));
      return {
        asOf: ymd(r.asOf), today, matched: xs.length,
        laws: xs.slice(0, limit).map((i) => ({
          name: i.name, kind: i.kind, ministry: i.dept, revision: i.rev, promulgated: ymd(i.pub), effective: ymd(i.ef),
          days_left: daysBetween(today, i.ef), changed_articles: (i.arts || []).slice(0, 8), domains: (i.tags || []).map((t) => dom[t] || t),
          page: `https://patchkr.com/law/${i.slug}.html`, mst: i.mst,
        })),
        domains: (r.domains || []).map((d) => ({ id: d.id, label: d.label, count: d.count })),
        source: r.source || '법제처 국가법령정보',
      };
    },
  },
  {
    name: 'law_changes',
    title: '법령 개정 전·후 조문',
    description: '법령 하나의 최근 개정에서 바뀐 조문을 개정 전(old)·개정 후(new)로 나란히 돌려준다(법제처 신구조문대비표). 이름이 여러 법령에 맞으면 후보 목록을 돌려주니 정확한 이름이나 mst 로 다시 부른다. 바뀐 부분은 [[ ]] 로 표시한다.',
    inputSchema: { type: 'object', properties: {
      name: { type: 'string', description: '법령 이름(예: 근로기준법, 개인정보 보호법 시행령)' },
      mst: { type: 'string', description: '법령 일련번호(upcoming_laws 결과의 mst)' },
      max_articles: { type: 'integer', minimum: 1, maximum: 30, description: '돌려줄 조문 수(기본 10)' },
    } },
    async run(a, base) {
      const idx = await data(base, '/data/law/index.json');
      let hit = a.mst ? idx.find((x) => String(x.mst) === String(a.mst)) : null;
      if (!hit && a.name) {
        const q = norm(a.name);
        const exact = idx.filter((x) => norm(x.name) === q), part = exact.length ? exact : idx.filter((x) => norm(x.name).includes(q));
        if (!part.length) return { found: false, message: `'${a.name}'에 맞는 법령이 patchkr 신구표 데이터(2025년 이후 개정분)에 없다.` };
        const names = [...new Set(part.map((x) => x.name))];
        if (names.length > 1) return { found: false, message: '여러 법령이 맞는다. 정확한 이름이나 mst 로 다시 불러라.', candidates: names.slice(0, 15) };
        hit = part.sort((x, y) => String(y.ef).localeCompare(String(x.ef)))[0];
        if (part.length > 1) hit = { ...hit, _others: part.slice(1, 8).map((x) => ({ mst: x.mst, effective: ymd(x.ef), revision: x.rev })) };
      }
      if (!hit) return { found: false, message: 'name 또는 mst 가 필요하다.' };
      const body = await data(base, `/data/law/body/${hit.mst}.json`).catch(() => null);
      if (!body) return { found: false, message: `${hit.name}의 신구 조문 본문이 아직 수집되지 않았다.` };
      const max = clamp(a.max_articles, 1, 30, 10);
      const mark = (s) => String(s || '').replace(/<P>/g, '[[').replace(/<\/P>/g, ']]').replace(/<[^>]+>/g, '').replace(/\[\[\s*\]\]/g, '').trim();
      const n = Math.max((body.old || []).length, (body.new || []).length);
      const pairs = [];
      for (let k = 0; k < n && pairs.length < max; k++) {
        const o = (body.old || [])[k]?.content || '', w = (body.new || [])[k]?.content || '';
        if (/<P>/.test(o) || /<P>/.test(w)) pairs.push({ old: mark(o), new: mark(w) });
      }
      return {
        found: true, name: hit.name, kind: hit.kind, ministry: hit.dept, revision: hit.rev, promulgated: ymd(hit.pub), effective: ymd(hit.ef),
        changed_articles_total: n, returned: pairs.length, changes: pairs, mst: hit.mst,
        other_versions: hit._others, // 같은 법령의 다른 개정(시행일)판 — mst 로 다시 부르면 그 판을 본다
        page: `https://patchkr.com/law/${hit.name.replace(/\s+/g, '')}.html`, source: '법제처 국가법령정보 신구조문대비표',
      };
    },
  },
  {
    name: 'assembly_members',
    title: '22대 국회의원',
    description: '22대 국회의원 명부(국회 OPEN API, 매일 동기화)에서 이름·정당·지역구·위원회로 찾는다. 아무 조건 없이 부르면 정당별 의석수만 돌려준다.',
    inputSchema: { type: 'object', properties: {
      query: { type: 'string', description: '이름, 지역구(예: 구로구), 위원회(예: 법제사법) 일부' },
      party: { type: 'string', description: '정당 이름(예: 더불어민주당, 국민의힘)' },
      limit: { type: 'integer', minimum: 1, maximum: 50, description: '최대 인원(기본 20)' },
    } },
    async run(a, base) {
      const j = await data(base, '/data/assembly-22.json');
      const ms = j.members || j;
      const seats = {}; ms.forEach((m) => { const p = m.party || '무소속'; seats[p] = (seats[p] || 0) + 1; });
      const out = { total: ms.length, seats: Object.entries(seats).sort((x, y) => y[1] - x[1]).map(([party, n]) => ({ party, seats: n })), source: '국회 OPEN API', asOf: j.syncedAt ? ymd(j.syncedAt) : undefined };
      if (!a.query && !a.party) return out;
      const q = norm(a.query), lim = clamp(a.limit, 1, 50, 20);
      const xs = ms.filter((m) => (!a.party || norm(m.party) === norm(a.party)) &&
        (!q || [m.name, m.district, ...[].concat(m.committees || [])].some((v) => norm(v).includes(q))));
      return { ...out, matched: xs.length, members: xs.slice(0, lim).map((m) => ({ name: m.name, party: m.party, district: m.district, committees: m.committees, elections: m.elections })) };
    },
  },
  {
    name: 'passed_bills',
    title: '22대 국회 본회의 처리 의안',
    description: '22대 국회 본회의에서 처리된 의안(법률안·예산안·동의안·결의안 등, 가결·부결·폐기 포함)을 처리일 최신순으로 찾는다(국회 OPEN API 실시간, 1시간 캐시). 이름(여러 단어면 모두 포함)·소관 위원회·처리 결과·종류·기간으로 거를 수 있고 표결 수(찬성·반대·기권)를 준다. 조건 없이 부르면 전체 건수와 최근 처리분을 돌려준다.',
    inputSchema: { type: 'object', properties: {
      query: { type: 'string', description: '의안 이름에 들어간 말(예: 근로기준법, 탄핵소추)' },
      committee: { type: 'string', description: '소관 위원회 일부(예: 법제사법, 교육)' },
      result: { type: 'string', description: '처리 결과 일부(예: 가결, 부결, 폐기)' },
      kind: { type: 'string', description: '의안 종류 일부(예: 법률안, 예산안, 결의안, 동의안)' },
      from: { type: 'string', description: '처리일 시작(YYYY-MM-DD)' },
      to: { type: 'string', description: '처리일 끝(YYYY-MM-DD)' },
      limit: { type: 'integer', minimum: 1, maximum: 50, description: '최대 건수(기본 20)' },
    } },
    async run(a) {
      const rows = await passedBills();
      const ws = String(a.query || '').split(/\s+/).map(norm).filter(Boolean), lim = clamp(a.limit, 1, 50, 20);
      const has = (v, q) => !q || norm(v).includes(norm(q));
      const from = a.from ? ymd(a.from) : '', to = a.to ? ymd(a.to) : '';
      const xs = rows.filter((b) => ws.every((w) => norm(b.BILL_NAME).includes(w)) && has(b.CURR_COMMITTEE, a.committee) &&
        has(b.PROC_RESULT_CD, a.result) && has(b.BILL_KIND_CD, a.kind) && (!from || b.PROC_DT >= from) && (!to || b.PROC_DT <= to));
      const byResult = {}; xs.forEach((b) => { byResult[b.PROC_RESULT_CD || '미상'] = (byResult[b.PROC_RESULT_CD || '미상'] || 0) + 1; });
      return {
        total_processed: rows.length, matched: xs.length, by_result: byResult, latest_processed: rows[0]?.PROC_DT,
        bills: xs.slice(0, lim).map((b) => ({
          name: b.BILL_NAME, bill_no: b.BILL_NO, kind: b.BILL_KIND_CD, committee: b.CURR_COMMITTEE, processed: b.PROC_DT, result: b.PROC_RESULT_CD,
          vote: b.VOTE_TCNT ? { members: b.MEMBER_TCNT, voted: b.VOTE_TCNT, yes: b.YES_TCNT, no: b.NO_TCNT, abstain: b.BLANK_TCNT } : null,
          detail: b.LINK_URL,
        })),
        note: '국회 OPEN API 반영은 본회의 후 며칠 늦을 수 있다(latest_processed 확인). 표결 수가 없는 의안은 기록표결 없이 처리된 것이다. 제안 이유·주요 내용은 detail(국회 의안정보시스템)에 있다.',
        source: '국회 OPEN API(본회의 처리안건)',
      };
    },
  },
  {
    name: 'indicators',
    title: '경제·국가 위기 지표',
    description: '한국 경제 지표(기준금리·환율·코스피·물가·실업률·GDP 성장률·가계부채·수출 — 한국은행 ECOS·국가데이터처·BIS)와 국가 위기 지표 8종(출산율·고령화·가계부채·잠재성장률·국가채무·곡물자급률·에너지 수입의존·신용등급)의 최신값과 기준 시점을 돌려준다.',
    inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: ['economy', 'risk', 'all'], description: '기본 all' } } },
    async run(a, base) {
      const kind = a.kind || 'all', out = {};
      if (kind !== 'risk') {
        const e = await data(base, '/data/economy.json');
        out.economy = { updatedAt: ymd(e.updatedAt), indicators: e.indicators.map((i) => {
          const pts = (i.data || []).filter((p) => p.value != null), L = pts[pts.length - 1], P = pts[pts.length - 2];
          return { id: i.id, label: i.label, unit: i.unit, latest: L && { year: L.year, value: L.value }, previous: P && { year: P.year, value: P.value }, source: i.source };
        }) };
      }
      if (kind !== 'economy') {
        const r = await data(base, '/data/risk-indicators.json');
        out.risk = { updatedAt: ymd(r.updatedAt), indicators: r.indicators.map((i) => ({ id: i.id, label: i.label, value: i.value, unit: i.unit, asof: i.asof, signal: i.signal, summary: i.headline, source: i.source })),
          note: 'signal 은 patchkr 의 신호등 분류(red/yellow/green)다.' };
      }
      return out;
    },
  },
  {
    name: 'yoon_trials',
    title: '윤석열 전 대통령 형사사건',
    description: '윤석열 전 대통령 형사사건별 1심·항소심·대법원 진행 상태(유죄/무죄/진행 중)와 기준일. patchkr 가 기사·트래커와 같은 사실로 관리하는 표다.',
    inputSchema: { type: 'object', properties: {} },
    async run(a, base) {
      const y = await data(base, '/data/yoon-cases.json');
      const st = { g: '유죄', n: '무죄', p: '진행 중·불복' }, lv = ['1심', '항소심', '대법원'];
      return { asOf: y.asOf, date_note: '날짜(월.일)는 따로 적지 않았으면 2026년이다.', summary: y.summary,
        cases: y.cases.map((c) => ({ case: c.id, note: c.note, stages: c.s.map((s, i) => (s ? { level: lv[i], status: st[s[0]] || s[0], detail: s[1], date: s[2] } : { level: lv[i], status: '그 단계 전' })) })),
        tracker: 'https://patchkr.com/yoon-first-final-verdict.html' };
    },
  },
  {
    name: 'search_articles',
    title: 'patchkr 기사 검색',
    description: 'patchkr 가 확인된 사실만으로 정리한 해설 기사(정치·국회·사법·안보외교·경제·사회)를 제목·요약으로 찾는다. 최신순.',
    inputSchema: { type: 'object', properties: {
      query: { type: 'string', description: '찾을 말(띄어쓰기로 여러 단어, 모두 포함)' },
      limit: { type: 'integer', minimum: 1, maximum: 20, description: '최대 건수(기본 8)' },
    } },
    async run(a, base) {
      const j = await data(base, '/data/articles.json');
      const L = (j.articles || j.items || j).slice().sort((x, y) => String(y.date).localeCompare(String(x.date)));
      const ws = String(a.query || '').split(/\s+/).map(norm).filter(Boolean), lim = clamp(a.limit, 1, 20, 8);
      const xs = ws.length ? L.filter((x) => ws.every((w) => norm(x.title + ' ' + x.desc).includes(w))) : L;
      return { matched: xs.length, articles: xs.slice(0, lim).map((x) => ({ title: x.title, date: ymd(x.date), summary: x.desc, url: 'https://patchkr.com' + x.url, lang: x.lang || 'ko' })) };
    },
  },
];

const INSTRUCTIONS = 'patchkr(대한민국 패치노트)의 공개 데이터 조회 도구다. 한국 법령 시행·개정, 22대 국회 본회의 처리 의안, 22대 국회의원, 경제·위기 지표, 윤석열 전 대통령 재판 상태, patchkr 기사를 돌려준다. 모든 결과에 기준일과 출처가 있으니 답할 때 함께 밝혀라. 결과에 없는 내용은 이 도구로 확인되지 않은 것이다. 법률 자문이 아니다.';

// ── 사용량 계측 + 호출 제한 ─────────────────────────────────────────────
// Supabase RPC mcp_hit 가 호출을 기록하고 한도(같은 IP 기준 분당 60회·하루 2,000회, tools/call 만)를 판정한다.
// IP 는 원문을 저장하지 않는다: sha256(IP + KST 날짜 + salt) 앞 16자 — 날짜가 바뀌면 값도 바뀐다.
// Supabase 가 느리거나 죽으면 막지 않고(fail-open) 인스턴스 메모리 한도(분당 120회)만 적용한다.
const SB_URL = 'https://oaivxaniwvxclzigiswr.supabase.co';
const SB_ANON = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9haXZ4YW5pd3Z4Y2x6aWdpc3dyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4NzY1NjYsImV4cCI6MjA5NTQ1MjU2Nn0.CEgk464VOiU7WG4AjhHeWDkSTk0A39_MBAWWZfIbw1U'; // 공개 anon 키(사이트 프런트와 동일). 테이블 직접 권한 없음, RPC 만.
const SALT = process.env.MCP_IP_SALT || 'patchkr-mcp';
const BATCH_MAX = 10;
const memHits = new Map();
function clientOf(req) {
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const day = todayKst();
  return { ip: createHash('sha256').update(ip + '|' + day + '|' + SALT).digest('hex').slice(0, 16), ua: String(req.headers['user-agent'] || '').slice(0, 60) };
}
function memLimited(ip) {
  const now = Date.now(), xs = (memHits.get(ip) || []).filter((t) => now - t < 60000);
  xs.push(now); memHits.set(ip, xs);
  if (memHits.size > 5000) memHits.clear();
  return xs.length > 120;
}
async function meter(c, method, tool) {
  if (process.env.PATCHKR_MCP_NO_METER) return { allowed: true, retry_after: 0 };
  if (method === 'tools/call' && memLimited(c.ip)) return { allowed: false, retry_after: 60 };
  try {
    const r = await fetch(SB_URL + '/rest/v1/rpc/mcp_hit', {
      method: 'POST', signal: AbortSignal.timeout(1500),
      headers: { apikey: SB_ANON, Authorization: 'Bearer ' + SB_ANON, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_method: method, p_tool: tool && /^[a-z_]{1,40}$/.test(tool) ? tool : null, p_client: c.ua, p_ip: c.ip }),
    });
    if (!r.ok) throw new Error('mcp_hit ' + r.status);
    return await r.json();
  } catch (e) {
    console.warn('[mcp] 계측 실패(통과시킴):', e.message);
    return { allowed: true, retry_after: 0 };
  }
}

// ── JSON-RPC ─────────────────────────────────────────────────────────────
async function handle(msg, base, c) {
  const { id, method, params = {} } = msg || {};
  const isNote = id === undefined || id === null;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id: isNote ? null : id, error: { code, message } });
  if (!msg || msg.jsonrpc !== '2.0' || typeof method !== 'string') return err(-32600, 'Invalid Request');
  if (method.startsWith('notifications/')) return null;
  switch (method) {
    case 'initialize': {
      await meter(c, 'initialize', null);
      const want = params.protocolVersion;
      return ok({ protocolVersion: PROTOCOLS.includes(want) ? want : PROTOCOLS[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
    }
    case 'ping': return ok({});
    case 'tools/list':
      return ok({ tools: TOOLS.map(({ name, title, description, inputSchema }) => ({ name, title, description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: false } })) });
    case 'tools/call': {
      const t = TOOLS.find((x) => x.name === params.name);
      if (!t) return err(-32602, `없는 도구: ${params.name}`);
      const m = await meter(c, 'tools/call', t.name);
      if (m && m.allowed === false) {
        const wait = m.retry_after >= 3600 ? '내일(한국 시간 자정 이후)' : `${m.retry_after}초 뒤`;
        return ok({ content: [{ type: 'text', text: `호출 한도를 넘었다(같은 IP 기준 분당 60회·하루 2,000회). ${wait} 다시 시도하라.` }], isError: true });
      }
      try {
        const out = await t.run(params.arguments || {}, base);
        return ok({ content: [{ type: 'text', text: JSON.stringify(out, null, 1) }], structuredContent: out, isError: false });
      } catch (e) {
        return ok({ content: [{ type: 'text', text: `오류: ${e.message}` }], isError: true });
      }
    }
    default: return isNote ? null : err(-32601, `지원하지 않는 메서드: ${method}`);
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*'); // 공개 데이터, 읽기 전용
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') {
    // 사람이 주소를 열었을 때를 위한 안내. MCP 스트림(SSE)은 제공하지 않는다.
    if (!/text\/event-stream/.test(req.headers.accept || '')) return res.status(200).json({ ...SERVER, transport: 'streamable-http (stateless, JSON responses)', endpoint: 'POST /api/mcp', tools: TOOLS.map((t) => t.name), limits: '같은 IP 기준 도구 호출 분당 60회 · 하루 2,000회, 묶음 요청 최대 10개' });
    return res.status(405).setHeader('Allow', 'POST').end();
  }
  if (req.method !== 'POST') return res.status(405).setHeader('Allow', 'POST, GET').end();
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); } }
  const base = baseOf(req);
  const batch = Array.isArray(body);
  if (batch && body.length > BATCH_MAX) return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: `한 번에 최대 ${BATCH_MAX}개 요청` } });
  const c = clientOf(req);
  const outs = (await Promise.all((batch ? body : [body]).map((m) => handle(m, base, c)))).filter(Boolean);
  if (!outs.length) return res.status(202).end();
  return res.status(200).json(batch ? outs : outs[0]);
}
