#!/usr/bin/env node
/**
 * 기사에 측정 스크립트(assets/track.js)를 붙이고, 옛 한·영 전환 링크(<!--LANG-->)가 남아 있으면 지운다.
 * 영어 페이지는 2026-12-24 폐지 — 번역은 모든 페이지의 번역 버튼(assets/translate.js, apply-hud.js 가 넣음)이 맡는다.
 * 사용: node scripts/build-lang-links.js [--dry]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const DRY = process.argv.includes('--dry');
let n = 0;
for (const f of fs.readdirSync(ROOT).filter((x) => x.endsWith('.html'))) {
  const p = path.join(ROOT, f);
  const s = fs.readFileSync(p, 'utf8');
  if (!/"@type":"NewsArticle"/.test(s)) continue;
  let t = s.replace(/<!--LANG-->[\s\S]*?<!--\/LANG-->/g, ''); // 옛 언어 링크 제거 — 번역은 assets/translate.js 버튼
  // 측정(UI 개편 5단계) — 기사 조회·'이어서 볼 것' 클릭 기록 스크립트. 한·영 기사 모두.
  if (!t.includes('src="/assets/track.js"')) t = t.replace('</head>', '<script defer src="/assets/track.js"></script></head>');
  if (t !== s) { n++; if (!DRY) fs.writeFileSync(p, t); }
}
console.log(`${DRY ? '(dry) ' : ''}측정 스크립트·옛 언어 링크 ${n}편 갱신`);
