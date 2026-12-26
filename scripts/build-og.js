#!/usr/bin/env node
// 공유 미리보기 이미지(1200x630) 3장 — 홈(assets/home.css)과 같은 색·글꼴·카드 모양으로 굽는다.
//   og-image.png(기본) · og-image-en.png(영어) · og-law-radar.png(곧 시행되는 법령)
//
// - 색은 home.css 의 :root 토큰을 그대로 읽어 쓴다. 테마를 바꾸면 다시 돌리기만 하면 된다.
// - 날마다 바뀌는 숫자는 넣지 않는다. 이미지는 자동으로 다시 굽지 않아 옛 숫자가 남는다(1,595건이 반년 남아 있었다).
// - 로컬 전용: 설치된 Edge/Chrome 을 화면 없이 띄워 찍는다. CI 에 걸지 말고 PNG 를 커밋할 것.
// - 그림을 바꾸면 og:image 주소의 ?v= 를 올려야 카톡·X 가 새로 받는다.
//
// 사용: node scripts/build-og.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const BROWSER = [
  process.env.OG_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => p && fs.existsSync(p));
if (!BROWSER) { console.error('Chrome/Edge 를 찾지 못함 — OG_BROWSER 로 경로 지정'); process.exit(1); }

const tokens = fs.readFileSync(path.join(ROOT, 'assets/home.css'), 'utf8').match(/:root\{[\s\S]*?\n\}/)[0];

const CSS = `${tokens}
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden}
body{background:var(--bg);color:var(--ink);font-family:var(--sans);word-break:keep-all;-webkit-font-smoothing:antialiased;display:flex;flex-direction:column}
.top{display:flex;align-items:center;justify-content:space-between;height:84px;padding:0 60px;border-bottom:1px solid var(--line);font-size:26px;font-weight:600}
.top span{font-size:22px;font-weight:500;color:var(--muted)}
.main{flex:1;display:grid;align-items:center;gap:52px;padding:0 60px}
h1{font-weight:600;line-height:1.16;letter-spacing:-.03em}
p{margin-top:24px;font-size:26px;line-height:1.5;color:var(--ink-2)}
.card{border:1px solid var(--line-2);border-radius:16px;background:var(--surface);overflow:hidden}
.row{display:grid;align-items:baseline;gap:18px;padding:17px 26px;font-size:22px;color:var(--muted)}
.row+.row{border-top:1px solid var(--line)}
.row b{font-size:26px;font-weight:600;color:var(--ink)}
.row.hot{background:var(--tint)}.row.hot b{color:var(--accent-hi)}
.chips{display:flex;flex-wrap:wrap;gap:12px;margin-top:38px}
.chips i{font-style:normal;font-size:24px;color:var(--ink-2);padding:10px 20px;border:1px solid var(--line-2);border-radius:12px;background:var(--surface)}
.chips i.hot{background:var(--tint);color:var(--accent-hi)}`;

const FONTS = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Noto+Sans+KR:wght@400;500;600&display=block';
const page = (lang, brand, body) => `<!doctype html><html lang="${lang}"><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>${CSS}</style><body><div class="top">${brand}<span>patchkr.com</span></div>${body}</body></html>`;
const split = (cols, size, label, title, sub, rows) => `<div class="main" style="grid-template-columns:${cols}"><div><h1 style="font-size:${size}px">${title}</h1><p>${sub}</p></div><div class="card">${rows.map(([a, b], i) => `<div class="row${i ? '' : ' hot'}" style="grid-template-columns:${label}px 1fr"><b>${a}</b>${b}</div>`).join('')}</div></div>`;

const OUT = {
  'og-image.png': page('ko', '대한민국 패치노트', split('1fr 486px', 68, 62,
    '국회·법령·재판을<br>공식 데이터로<br>한 화면에', '무료 · 가입 없이 바로 보기', [
      ['법안', '무엇이 통과됐고 누가 찬성했나'],
      ['법령', '곧 시행되는 법, 바뀐 조문'],
      ['인물', '의원 · 장관 · 단체장 정보'],
      ['재판', '주요 사건 진행 상황'],
      ['경제', '환율 · 코스피 · 위기 지표'],
      ['지역', '우리 동네 선거와 사안'],
    ])),
  'og-image-en.png': page('en', 'Korea Patch Notes', split('1fr 510px', 62, 128,
    'Korean politics,<br>law and economy<br>on one screen', 'Free. No sign-up.', [
      ['Bills', 'What passed, who voted yes'],
      ['Laws', 'What takes effect next'],
      ['People', 'Lawmakers and ministers'],
      ['Courts', 'Where major cases stand'],
      ['Economy', 'Won, KOSPI, risk signals'],
    ])),
  'og-law-radar.png': page('ko', '대한민국 패치노트', `<div class="main"><div><h1 style="font-size:76px">이미 공포됐고,<br>시행일만 남았습니다</h1><p>곧 시행되는 법령을 내 업무 분야만 골라 보세요</p><div class="chips">${['인사·노무', '안전·보건', '개인정보', '세무·회계', '계약·거래', '건설·부동산', '환경·에너지', '의료·복지', '교육·보육'].map((t, i) => `<i${i ? '' : ' class="hot"'}>${t}</i>`).join('')}<i>외 6개 분야</i></div></div></div>`),
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-'));
for (const [name, html] of Object.entries(OUT)) {
  const src = path.join(tmp, name + '.html');
  const out = path.join(ROOT, name);
  const shot = path.join(tmp, name);
  fs.writeFileSync(src, html);
  execFileSync(BROWSER, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1200,630',
    '--virtual-time-budget=8000', `--user-data-dir=${path.join(tmp, 'profile')}`, `--screenshot=${shot}`, pathToFileURL(src).href], { stdio: 'ignore', timeout: 60000 });
  const png = fs.readFileSync(shot);
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  if (w !== 1200 || h !== 630) throw new Error(`${name}: ${w}x${h} (1200x630 이어야 함)`);
  fs.writeFileSync(out, png);
  console.log(`${name} ${w}x${h} ${(png.length / 1024).toFixed(0)}KB`);
}
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 브라우저가 아직 잡고 있으면 임시 폴더에 남는다 */ }
