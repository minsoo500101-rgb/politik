#!/usr/bin/env python3
"""
sitemap.xml 생성기 - 클린 경로(History API)만 출력.
구 #/ 해시 URL은 레거시(구글이 # 무시 → 홈 중복)라 전부 제외.
politicians.json의 주요 인물/정당을 클린 경로로 포함.
"""
import json
import urllib.parse
import os
import io
import re
from datetime import datetime
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent  # 저장소 루트 — CI(리눅스)에서도 동작하도록 절대경로 하드코딩 금지

BASE = "https://patchkr.com"
TODAY = datetime.now().strftime("%Y-%m-%d")

# 색인 가능한 실제 페이지 (클린 경로). 구 #/그룹·#/history 도 클린으로 전환.
STATIC_PAGES = [
    {"path": "/korea-laws-assembly-2026-in-numbers.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/sunset-laws-five-promulgated-three-unpassed-dec-31-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/korea-exports-inflation-2026-annual-results.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/party-leaders-new-year-impeachment-ppp-leadership-jan-1-2027.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/nec-special-counsel-warrants-16-of-18-rejected-dec-31-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/kim-jong-un-new-year-speech-no-south-us-mention-jan-1-2027.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/new-year-cold-snap-crashes-charcoal-poisoning-jan-1-2027.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/martial-law-act-decree-changes-2025-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/plenary-three-sunset-bills-passed-five-filibuster-dec-29-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/chief-justice-cho-impeachment-first-hearing-2026-12-29.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/industrial-activity-nov-2026-production-up-retail-down-dec-30-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/jeju-air-muan-crash-second-anniversary-interim-report-dec-29-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/north-korea-supreme-peoples-assembly-dec-28-29-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/korea-rules-changing-january-1-2027.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/lee-filibuster-withdrawal-request-ppp-rejects-dec-26-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/ppp-leadership-dispute-bae-hyunjin-ruling-dec-26-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/north-korea-party-plenary-nuclear-posture-dec-18-21-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/jindo-donggeochado-tanker-collision-oil-spill-dec-25-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/kim-myung-soo-jcs-first-trial-acquittal-dec-24-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/nec-special-counsel-warrants-14-of-16-rejected-dec-23-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/gallup-approval-31-party-support-crossover-dec-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/births-oct-2026-population-trends-dec-23-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/consumer-sentiment-dec-24-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/yoon-myung-poll-supreme-court-acquittal-dec-24-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/public-agency-relocation-174-dec-23-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/workout-act-extended-eight-sunset-bills-stalled-dec-24-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/cabinet.html", "priority": "0.8", "freq": "weekly"},
    {"path": "/agency-heads.html", "priority": "0.8", "freq": "weekly"},
    {"path": "/governors.html", "priority": "0.8", "freq": "weekly"},
    {"path": "/university-student-votes-impeachment-map-dec-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/chief-justice-cho-impeachment-trial-witnesses-2026-12-23.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/economic-policy-direction-2027-livelihood-50tn-dec-22-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/korea-us-summit-mar-a-lago-dec-18-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/choi-minhee-dp-suspension-confirmed-dec-21-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/seocheon-earthquake-m36-dec-22-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/chief-justice-cho-impeachment-passed-2026-12-10.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/csat-cheating-10-year-ban-higher-education-act-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/kim-manbae-journalists-ruling-2026-12-11.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/north-korea-missile-second-day-ncg-backlash-dec-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/exports-dec-1-10-2026-record.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/csat-2027-score-results-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/cho-hee-dae-impeachment-motion-reported-2026-12-09.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/budget-2027-passed-825trillion-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/pyongyang-drone-appeal-yoon-23-years-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/north-korea-srbm-launch-dec9-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/exports-nov-2026-record-121bn-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/births-sep-2026-population-trends-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/cho-heedae-impeachment-draft-oct-19-22-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/assembly-steering-committee-audit-witnesses-oct-21-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/park-sung-jae-appeal-9-years-kim-keon-hee-full-bench-oct-21-22-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/korea-ukraine-embassy-staff-withdrawal-oct-20-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/exports-oct-1-20-616bn-semiconductor-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/industrial-accident-deaths-q3-366-oct-20-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/kospi-october-2026-plunge-7000-to-5600-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/dp-chief-justice-impeachment-talks-oct16-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/jungsucheong-first-chief-kim-jiyong-oct16-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/national-audit-midpoint-seoul-high-court-warrant-oct16-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/employment-sep-2026-manufacturing-up-youth-47months-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/bucheon-factory-fire-firefighter-death-oct-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/nk-tactical-ballistic-missile-oct12-hgv-dispute-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/gallup-oct-6-8-approval-37-economy-reversal-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/yoon-myung-poll-appeal-acquittal-oct7-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/national-audit-opens-supreme-court-oath-refusal-oct6-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/dmz-landmine-nk-final-probe-un-missile-oct-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/exports-september-2026-record-120bn.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/chuseok-2026-traffic-30-75m-accidents-half-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/july-births-24275-25-months-rise-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/kim-keonhee-appeal-5-years-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/unga81-lee-trump-summit-opcon-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/cabinet-appointments-four-of-six-sep22-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/exports-sep-1-20-record-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/prosecution-reform-followup-51-bills-sep17-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/chungmun-superweek-sep15-16-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/daejeongbu-questions-sep9-14-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/yoon-lee-jongsup-escape-acquittal-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/freedom-edge-end-nk-missile-sep12-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/employment-aug-2026-youth-46months.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/busan-tugboat-capsize-search-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/",                        "priority": "1.0",  "freq": "daily"},
    {"path": "/bills",                   "priority": "0.95", "freq": "daily"},
    {"path": "/analysis.html",           "priority": "0.92", "freq": "weekly"},
    {"path": "/hak-ja-han-appeal-detention-extension.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/kim-minseok-first-floor-speech-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/freedom-edge-2026-jeju.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/supreme-court-nominee-standoff-day12.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/itaewon-special-act-extension-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/auto-insurance-8week-rule-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/kospi-7000-recovery-sep9-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/nepal-ut1-tunnel-rescue-day10.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/kospi-week-sep4-2026-fear-index-low.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/nepal-flood-9-missing-koreans-day11.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/gongsocheong-8412-org-chart-first.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/gaegak-6-chungmun-superweek-gallup.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/defense-budget-2027-73tn-nuclear-sub.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/assembly-sep3-17-bills-nis-law.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/cpi-2026-08-headline-3-1-core-3-4.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/regular-session-2026-100-days-calendar.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/exports-august-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/unification-church-first-verdict-taskforce-end.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/cabinet-reshuffle-2026-08-30-six-ministries.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/birth-statistics-2025-confirmed-2026-h1.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/ufs-2026-scaled-down.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/unconstitutional-laws-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/bok-rate-3percent-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/export-semiconductor-share-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/msia-launch-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/election-analysis-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/assembly-22-composition.html","priority": "0.9", "freq": "monthly"},
    {"path": "/economy-2026-review.html",     "priority": "0.9", "freq": "weekly"},
    {"path": "/gwangju-jeonnam-merge.html",   "priority": "0.9", "freq": "weekly"},
    {"path": "/yellow-envelope-100days.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/korea-security-2026.html",     "priority": "0.9", "freq": "weekly"},
    {"path": "/dmz-frontline-2026.html",      "priority": "0.9", "freq": "weekly"},
    {"path": "/fake-news-law-2026.html",       "priority": "0.9", "freq": "weekly"},
    {"path": "/prosecution-reform-2026.html", "priority": "0.9", "freq": "weekly"},
    {"path": "/kim-keonhee-verdict-2026.html","priority": "0.9", "freq": "weekly"},
    {"path": "/han-seongsuk-pm-2026.html",    "priority": "0.9", "freq": "weekly"},
    {"path": "/hynix-us-listing-2026.html",   "priority": "0.9", "freq": "weekly"},
    {"path": "/yoon-first-final-verdict.html","priority": "0.9", "freq": "weekly"},
    {"path": "/dp-convention-2026.html",      "priority": "0.9", "freq": "weekly"},
    {"path": "/realestate-policy-2026.html",  "priority": "0.9", "freq": "weekly"},
    {"path": "/heatwave-flood-2026.html",     "priority": "0.9", "freq": "weekly"},
    {"path": "/fasttrack-reform-2026.html",   "priority": "0.9", "freq": "weekly"},
    {"path": "/economy-superweek-jul2026.html","priority": "0.9","freq": "weekly"},
    {"path": "/worldcup-2026.html",      "priority": "0.9",  "freq": "daily"},
    {"path": "/drone-treason.html",      "priority": "0.9",  "freq": "weekly"},
    {"path": "/president-1year.html",     "priority": "0.9",  "freq": "weekly"},
    {"path": "/memorial-day.html",       "priority": "0.85", "freq": "monthly"},
    {"path": "/nvidia-huang.html",       "priority": "0.88", "freq": "weekly"},
    {"path": "/law-diff.html",           "priority": "0.95", "freq": "daily"},
    {"path": "/law-radar.html",          "priority": "0.95", "freq": "daily"},
    {"path": "/law-citation.html",       "priority": "0.9",  "freq": "daily"},
    # /eye.html 은 홈(/)과 같은 페이지(정본 /) — 따로 싣지 않는다
    {"path": "/law-radar/labor.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/safety.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/privacy.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/tax.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/contract.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/corp.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/build.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/env.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/food.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/health.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/logi.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/edu.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/ict.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/agri.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-radar/public.html", "priority": "0.85", "freq": "daily"},
    {"path": "/law-changes.html",        "priority": "0.9",  "freq": "daily"},
    {"path": "/election2026",            "priority": "0.9",  "freq": "weekly"},
    {"path": "/crisis.html",             "priority": "0.9",  "freq": "weekly"},
    {"path": "/martial-law.html",        "priority": "0.9",  "freq": "weekly"},
    {"path": "/dex",                     "priority": "0.85", "freq": "weekly"},
    {"path": "/ballot-shortage.html",    "priority": "0.85", "freq": "weekly"},
    {"path": "/judiciary.html",          "priority": "0.8",  "freq": "weekly"},
    {"path": "/economy",                 "priority": "0.8",  "freq": "daily"},
    {"path": "/committees",              "priority": "0.8",  "freq": "weekly"},
    {"path": "/map",                     "priority": "0.8",  "freq": "weekly"},
    {"path": "/glossary",                "priority": "0.7",  "freq": "monthly"},
    {"path": "/about",                   "priority": "0.7",  "freq": "monthly"},
    {"path": "/business",                "priority": "0.55", "freq": "monthly"},
    {"path": "/privacy",                 "priority": "0.4",  "freq": "yearly"},
    {"path": "/world",                   "priority": "0.7",  "freq": "monthly"},
    {"path": "/relations",               "priority": "0.65", "freq": "weekly"},
    {"path": "/pledge-tracker",          "priority": "0.6",  "freq": "monthly"},
    {"path": "/history/parties",         "priority": "0.6",  "freq": "monthly"},
    {"path": "/group/legislative",       "priority": "0.6",  "freq": "weekly"},
    {"path": "/group/executive",         "priority": "0.6",  "freq": "weekly"},
    {"path": "/group/judicial",          "priority": "0.55", "freq": "weekly"},
    {"path": "/group/local",             "priority": "0.6",  "freq": "weekly"},
    {"path": "/group/historical",        "priority": "0.5",  "freq": "monthly"},
]


def real_lastmod(path):
    """실제 수정일을 lastmod로 사용.

    기존에는 모든 URL에 TODAY를 찍어, 바뀌지 않은 기사까지 매 빌드마다
    '오늘 갱신됨'으로 보내는 잘못된 신호를 줬다. 기사 HTML은 ld+json의
    dateModified를, 그 외 파일은 파일 mtime을 쓴다. 파일이 없으면 TODAY.
    """
    f = path.lstrip('/') or 'index.html'
    if not os.path.exists(f):
        return TODAY
    if f.endswith('.html'):
        try:
            h = io.open(f, encoding='utf-8').read(200000)
            m = re.search(r'"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})', h)
            if m:
                return m.group(1)
        except Exception:
            pass
    return datetime.fromtimestamp(os.path.getmtime(f)).strftime('%Y-%m-%d')

def own_file(path):
    """이 주소로 요청했을 때 서버가 '제 내용이 담긴' HTML 을 주면 그 파일 경로, 홈 앱(index.html) 껍데기를 주면 None.

    /m/·/party/·/bills 같은 앱 경로는 서버가 모두 index.html 을 그대로 준다(제목·canonical 이 홈).
    2026-12-23 서치콘솔: 색인 4 · 미색인 386 — 사이트맵 388개 중 258개가 이런 홈 복사본이었다.
    그런 주소는 사이트맵에 넣지 않는다. 정적 HTML 을 만들고 canonical 을 제 주소로 달면 자동으로 다시 들어온다.
    """
    p = urllib.parse.unquote(path)
    if p == '/':
        return 'index.html'
    f = p.lstrip('/')
    if not f.endswith('.html'):
        rw = {r["source"]: r["destination"].lstrip('/') for r in json.load(open(ROOT / 'vercel.json', encoding='utf-8')).get('rewrites', [])}
        f = rw.get(p, '')
    if not f or f == 'index.html' or not (ROOT / f).exists():
        return None
    h = open(ROOT / f, encoding='utf-8').read(200000)
    if re.search(r'<meta[^>]*name="robots"[^>]*noindex', h, re.I):
        return None
    c = re.search(r'rel="canonical"[^>]*href="([^"]*)', h, re.I)
    if c and urllib.parse.unquote(c.group(1)) != BASE + p:
        return None
    return f

def url_entry(path, priority="0.5", freq="weekly", lastmod=None):
    loc = BASE + path
    out = ["  <url>"]
    out.append(f"    <loc>{escape(loc)}</loc>")
    out.append(f"    <changefreq>{freq}</changefreq>")
    out.append(f"    <priority>{priority}</priority>")
    if lastmod:
        out.append(f"    <lastmod>{lastmod}</lastmod>")
    out.append("  </url>")
    return "\n".join(out)


def build():
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']

    # 1) 메인 + 정적 + 그룹 페이지 (클린 경로)
    out.append("\n  <!-- 메인 + 정적/그룹 페이지 (클린 경로, History API) -->")
    skipped = []
    for p in STATIC_PAGES:
        if not own_file(p["path"]):
            skipped.append(p["path"])
            continue
        out.append(url_entry(p["path"], p["priority"], p["freq"], real_lastmod(p["path"])))

    POL_LASTMOD = TODAY
    try:
        pj = json.load(open("data/politicians.json", encoding="utf-8"))
        POL_LASTMOD = (pj.get("syncedAt") or TODAY)[:10]

        # 2) 정당 페이지 - /party/{name}
        parties = list(pj.get("parties", {}).keys())
        if parties:
            out.append("\n  <!-- 정당 페이지 (/party/) -->")
            for name in parties:
                enc = urllib.parse.quote(name, safe='')
                if not own_file(f"/party/{enc}"):
                    skipped.append(f"/party/{name}")
                    continue
                out.append(url_entry(f"/party/{enc}", "0.55", "weekly", POL_LASTMOD))

        # 3) 주요 인물 detail - /m/{id}  (큐레이션: 핵심 직책자만)
        IMPORTANT_TYPES = {
            'president', 'prime_minister', 'minister', 'vice_minister',
            'chief_of_staff', 'agency_head', 'judge',
            'assembly_leader', 'committee_chair',
            'local_gov_head', 'local_council_speaker', 'edu_superintendent',
            'former_president', 'former_pm', 'former_party_leader', 'former_judge'
        }
        people = [p for p in pj.get("people", []) if p.get("type") in IMPORTANT_TYPES and p.get("id")]
        if people:
            out.append(f"\n  <!-- 주요 인물 detail (/m/, {len(people)}명) -->")
            PRI = {
                "president": "0.75", "prime_minister": "0.7",
                "minister": "0.55", "agency_head": "0.5", "judge": "0.5",
                "local_gov_head": "0.6", "assembly_leader": "0.6",
                "committee_chair": "0.55", "former_president": "0.5",
            }
            for person in people:
                enc = urllib.parse.quote(person["id"], safe='')
                if not own_file(f"/m/{enc}"):
                    skipped.append(f"/m/{person['id']}")
                    continue
                pri = PRI.get(person.get("type", ""), "0.45")
                out.append(url_entry(f"/m/{enc}", pri, "monthly", POL_LASTMOD))
    except Exception as e:
        print(f"[WARN] politicians.json 파싱 실패: {e}")

    out.append("</urlset>")
    content = "\n".join(out)
    if open(ROOT / "sitemap.xml", "rb").read().endswith(b"\n"):
        content += "\n"
    open(ROOT / "sitemap.xml", "w", encoding="utf-8", newline="").write(content)

    print(f"[INFO] 홈 복사본·noindex 라 제외 {len(skipped)}개 (예: {', '.join(skipped[:18])})")
    url_count = content.count("<url>")
    hash_count = content.count("/#/")
    size_kb = len(content.encode("utf-8")) / 1024
    print(f"[OK] sitemap.xml 생성 - URL {url_count}개, 해시(/#/) {hash_count}개, {size_kb:.1f} KB")


if __name__ == "__main__":
    build()
