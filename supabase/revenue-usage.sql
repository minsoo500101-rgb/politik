-- 수익 점검용 집계(최근 30일) — Supabase SQL 편집기에서 실행. 기록은 assets/track.js (2026-12-26 시작).

-- 법령 쪽: 방문자·조회 많은 순
select page_id, count(distinct user_id) as visitors, count(*) as views from page_views
 where page_type = 'article' and (page_id like 'law/%' or page_id like 'law-%' or page_id = 'business') and viewed_at > now() - interval '30 days'
 group by 1 order by 2 desc, 3 desc limit 50;

-- 자체 광고 클릭: 서비스별
select split_part(page_id, '>ad:', 2) as service, count(*) as clicks, count(distinct user_id) as visitors from page_views
 where page_type = 'article_next' and page_id like '%>ad:%' and viewed_at > now() - interval '30 days'
 group by 1 order by 2 desc;
