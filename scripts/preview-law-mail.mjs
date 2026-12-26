#!/usr/bin/env node
// 주간 법령 메일 미리보기 — 아무것도 보내지 않는다. 예: node scripts/preview-law-mail.mjs <저장할 폴더> labor,safety
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { confirmMail, kstToday, weeklyMail } from '../supabase/functions/law-mail/render.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [out, tags = 'labor,safety'] = process.argv.slice(2);
if (!out) { console.error('저장할 폴더를 적어 주세요'); process.exit(1); }
const sub = { token: '00000000-0000-0000-0000-000000000000', tags: tags.split(',') };
const radar = JSON.parse(fs.readFileSync(path.join(root, 'data/law/radar.json'), 'utf8'));
for (const [n, m] of [['confirm', confirmMail(sub)], ['weekly', weeklyMail(sub, radar, kstToday())]]) {
  if (!m) { console.log(n, '보낼 내용 없음'); continue; }
  fs.writeFileSync(path.join(out, `law-mail-${n}.html`), m.html); fs.writeFileSync(path.join(out, `law-mail-${n}.txt`), m.text);
  console.log(n, '|', m.subject, '|', (m.html.length / 1024).toFixed(0) + 'KB');
}
