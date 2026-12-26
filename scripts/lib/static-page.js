/** 정적 페이지 공용 틀 — build-mp-pages.js · build-official-pages.js 가 함께 쓴다 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '../..'), BASE = 'https://patchkr.com';
const TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const KO = '<style id="ko-type">' + fs.readFileSync(path.join(ROOT, 'assets/ko-type.css'), 'utf8').trim() + '</style>';
const MP_FOOT = '자료: 열린국회정보(국회 OPEN API) 의원 인적사항·발의 법률안. 약력은 의원이 국회에 제출한 내용입니다. 특정 정당이나 의원을 지지하거나 반대하지 않습니다.';
const CSS = `:root{--bg:#fff;--card:#f8fafc;--bd:#e5e7eb;--tx:#1f2937;--dim:#6b7280;--ac:#4c56b8}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);line-height:1.7}.wrap{max-width:760px;margin:0 auto;padding:16px 18px 80px}a{color:var(--ac)}.top{font-size:14px}.top a{text-decoration:none}h1{font-size:28px;line-height:1.35;margin:18px 0 4px}h1 small{font-size:15px;color:var(--dim);font-weight:400;margin-left:8px}.meta{font-size:14px;color:var(--dim)}.lead{background:var(--card);border:1px solid var(--bd);border-radius:10px;padding:14px 16px;margin:16px 0}.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0}.kpi{background:var(--card);border:1px solid var(--bd);border-radius:10px;padding:13px 8px;text-align:center}.kpi .n{font-size:21px;color:var(--ac)}.kpi .l{font-size:13px;color:var(--dim)}h2{font-size:19px;margin:32px 0 8px}.t{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--bd);vertical-align:top}th{color:var(--dim);font-weight:500}td.r,th.r{text-align:right;white-space:nowrap}td.d{white-space:nowrap;color:var(--dim)}ul.c{list-style:none;margin:0;padding:0;font-size:14.5px}ul.c li{padding:5px 0;border-bottom:1px solid var(--bd)}.ch{display:flex;flex-wrap:wrap;gap:8px}.ch a{display:inline-flex;align-items:center;min-height:40px;padding:0 12px;border:1px solid var(--bd);border-radius:8px;text-decoration:none;font-size:14px;gap:6px}.ch span{color:var(--dim);font-size:13px}.note{font-size:13px;color:var(--dim)}footer{margin-top:34px;border-top:1px solid var(--bd);padding-top:12px;font-size:13px;color:var(--dim)}@media(max-width:560px){.kpis{grid-template-columns:1fr 1fr}h1{font-size:25px}}`;
const page = ({ url, title, desc, ld, body, tag, foot, css }) => `<!doctype html><html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${BASE}${url}">
<meta name="robots" content="index,follow">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1352114558631968" crossorigin="anonymous"></script>
<meta property="og:type" content="profile"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${BASE}${url}"><meta property="og:image" content="${BASE}/og-image.png?v=3"><meta property="og:site_name" content="대한민국 패치노트"><meta name="twitter:card" content="summary_large_image">
${ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n')}
<script>try{var t=localStorage.getItem('politik:theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme:dark)').matches))document.documentElement.setAttribute('data-theme','dark')}catch(e){}</script>
<style>${CSS}${css || ''}</style>${KO}<script defer src="/_vercel/insights/script.js"></script></head><body><div class="wrap">
${body}
<footer>${foot || MP_FOOT} <a href="/about">소개</a> · <a href="/privacy">개인정보처리방침</a></footer>
</div></body></html>
${tag}
`;
/** 내용이 그대로면 옛 날짜를 유지하고 파일을 건드리지 않는다 */
function write(file, make) {
  const f = path.join(ROOT, file), hash = crypto.createHash('sha1').update(make('0000-00-00')).digest('hex').slice(0, 10);
  const old = fs.existsSync(f) ? (fs.readFileSync(f, 'utf8').match(/<!-- mp:([0-9a-f]{10}):(\d{4}-\d\d-\d\d) -->/) || []) : [];
  if (old[1] === hash) return { date: old[2], changed: false };
  fs.writeFileSync(f, make(TODAY).replace('<!-- mp -->', `<!-- mp:${hash}:${TODAY} -->`));
  return { date: TODAY, changed: true };
}
const crumbs = (...xs) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: xs.map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: BASE + u })) });

module.exports = { ROOT, BASE, TODAY, esc, page, write, crumbs };
