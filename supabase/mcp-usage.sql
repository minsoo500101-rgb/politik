-- patchkr MCP(/api/mcp) 사용량 보기 — Supabase SQL 편집기에서 실행(테이블은 anon 접근 불가).
-- 계측 구조: api/mcp.js → RPC public.mcp_hit(method, tool, client, ip_hash) 가 기록 + 한도 판정.
-- 한도: 같은 ip_hash 기준 tools/call 분당 60회·하루(KST) 2,000회. ip_hash 는 날마다 바뀐다(장기 추적 불가).
-- 보유: 90일(mcp_hit 이 약 100회에 한 번 오래된 행 삭제, privacy.html 4항).

-- 최근 30일 일별: 연결 수 · 도구 호출 수 · 고유 사용자(그날 기준) · 차단 수
select (at at time zone 'Asia/Seoul')::date as day,
       count(*) filter (where method = 'initialize')            as connects,
       count(*) filter (where method = 'tools/call' and allowed) as calls,
       count(distinct ip_hash)                                   as users,
       count(*) filter (where not allowed)                       as blocked
  from mcp_calls where at > now() - interval '30 days'
 group by 1 order by 1 desc;

-- 도구별 인기(30일)
select tool, count(*) as calls from mcp_calls
 where method = 'tools/call' and allowed and at > now() - interval '30 days'
 group by 1 order by 2 desc;

-- 어떤 클라이언트(User-Agent 앞부분)로 쓰나(30일)
select client, count(*) from mcp_calls where at > now() - interval '30 days' group by 1 order by 2 desc limit 20;
