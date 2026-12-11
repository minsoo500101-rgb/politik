#!/usr/bin/env node
/**
 * 홈 첫 화면에 중요 사안 고정 — data/home-pin.json 을 쓰고 data/eye.json 을 다시 만든다.
 *
 *   node scripts/pin-home.js <기사 slug 또는 /경로.html> [일수=7]   고정(기한 = 오늘 + 일수, KST)
 *   node scripts/pin-home.js --clear                                 고정 해제(날짜순으로)
 *   node scripts/pin-home.js --show                                  지금 고정 상태
 *
 * 기한이 지나면 build-eye-data.js(매일 자동 동기화)가 알아서 날짜순으로 되돌린다.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const P = path.join(ROOT, 'data/home-pin.json');
const NOTE = '홈 첫 화면 제목 고정. until(KST 날짜)까지만 유효하고, 지나면 날짜순으로 돌아간다. scripts/pin-home.js 로 바꾼다.';
const [arg, daysArg] = process.argv.slice(2);
const todayKst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const load = () => { try { return JSON.parse(fs.readFileSync(P, 'utf8')); } catch { return { _note: NOTE, pins: [] }; } };

if (!arg || arg === '--show') {
  const j = load(); const on = (j.pins || []).filter((p) => p.until >= todayKst);
  console.log(on.length ? on.map((p) => `고정 중: ${p.href} (~${p.until})`).join('\n') : '고정 없음 — 날짜순');
  process.exit(0);
}
let pins = [];
if (arg !== '--clear') {
  const href = arg.startsWith('/') ? arg : `/${arg.replace(/\.html$/, '')}.html`;
  if (!fs.existsSync(path.join(ROOT, href.slice(1)))) { console.error(`❌ 파일 없음: ${href}`); process.exit(1); }
  const days = Math.max(1, Math.min(30, parseInt(daysArg || '7', 10) || 7));
  const until = new Date(Date.now() + 9 * 3600e3 + days * 864e5).toISOString().slice(0, 10);
  pins = [{ href, until, pinnedAt: todayKst }];
}
fs.writeFileSync(P, JSON.stringify({ _note: NOTE, pins }, null, 2) + '\n');
execFileSync(process.execPath, [path.join(__dirname, 'build-eye-data.js')], { stdio: 'inherit' });
console.log(pins.length ? `📌 ${pins[0].href} 고정 (~${pins[0].until})` : '고정 해제 — 날짜순');
