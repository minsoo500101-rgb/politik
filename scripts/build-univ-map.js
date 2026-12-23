#!/usr/bin/env node
/**
 * 대학별 학생 표결 지도 — data/univ-votes.json 을 읽어 기사 HTML 의 핵심 숫자(.kpis) 아래에 지도·목록을 넣는다.
 *
 * 기사 본문은 build-article.js 로 만들고, 이 스크립트는 <!-- UMAP:START/END --> 사이만 바꾼다(멱등).
 * 새 표결이 나오면 data/univ-votes.json 만 고치고 다시 돌리면 된다.
 * 윤곽: data/kr-outline.json (southkorea-maps 통계청 2018 경계를 단순화 — 정치 분포 지도와 같은 원본).
 *
 * 사용: node scripts/build-univ-map.js <기사.html>
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const file = process.argv[2];
if (!file) { console.error('사용: node scripts/build-univ-map.js <기사.html>'); process.exit(1); }
const D = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/univ-votes.json'), 'utf8'));
const G = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/kr-outline.json'), 'utf8'));
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nf = (n) => Number(n).toLocaleString('ko-KR');
const ST = { passed: '가결', rejected: '부결', failed_quorum: '무산', scheduled: '예정', statement: '성명·조사' };
const ORDER = { passed: 0, rejected: 1, failed_quorum: 2, scheduled: 3, statement: 4 };
// 성명·의견조사는 규탄 안건 표결이 아니다 → 찬성률 막대·원 크기에 쓰지 않고 상세에만 적는다
const main = (s) => (s.status === 'passed' || s.status === 'rejected') ? (s.votes || []).find((v) => v.total) || null : null;

// 검산: 찬+반+기권+무효 = 총투표, 찬성률
for (const s of D.schools) {
  if (!ST[s.status]) throw new Error('상태 값: ' + s.name + ' ' + s.status);
  if (!(s.lat > 33 && s.lat < 38.7 && s.lon > 125.8 && s.lon < 129.7)) throw new Error('좌표: ' + s.name);
  for (const v of s.votes || []) {
    const parts = [v.for, v.against, v.abstain, v.invalid];
    if (v.total && parts.slice(0, 3).every((x) => x != null) && !v.sumNote) {
      const sum = parts.reduce((a, x) => a + (x || 0), 0);
      if (sum !== v.total) throw new Error(`합계 불일치: ${s.name} ${sum} ≠ ${v.total}`);
    }
    if (v.total && v.for != null) v.pct = Math.round((v.for / v.total) * 1000) / 10;
  }
}
const schools = D.schools.slice().sort((a, b) => ORDER[a.status] - ORDER[b.status] || ((main(b) || {}).total || 0) - ((main(a) || {}).total || 0) || a.name.localeCompare(b.name, 'ko'));
schools.forEach((s, i) => { s._i = i; });

const METRO = { x0: 126.885, x1: 127.125, y0: 37.435, y1: 37.655 };
const inMetro = (s) => s.lon > METRO.x0 && s.lon < METRO.x1 && s.lat > METRO.y0 && s.lat < METRO.y1;
function view(b, W) {
  const k = Math.cos(((b.y0 + b.y1) / 2) * Math.PI / 180), sc = W / ((b.x1 - b.x0) * k);
  return { W, H: Math.round((b.y1 - b.y0) * sc), p: (lon, lat) => [(lon - b.x0) * k * sc, (b.y1 - lat) * sc] };
}
function land(v, b, pad) {
  return G.prov.map((pr) => {
    const d = pr.r.filter((r) => r.some(([x, y]) => x > b.x0 - pad && x < b.x1 + pad && y > b.y0 - pad && y < b.y1 + pad))
      .map((r) => 'M' + r.map(([x, y]) => v.p(x, y).map((n) => n.toFixed(1)).join(' ')).join('L') + 'Z').join('');
    return d ? `<path d="${d}"/>` : '';
  }).join('');
}
const maxT = Math.max(1, ...schools.map((s) => (main(s) || {}).total || 0));
const rad = (s) => { const m = main(s); return m ? 5 + 12 * Math.sqrt(m.total / maxT) : 5; };
function marks(list, v, fs0) {
  const pts = list.map((s) => { const [x, y] = v.p(s.lon, s.lat); return { s, x, y, ax: x, ay: y, r: rad(s) }; });
  // 겹치는 원은 조금씩 밀어낸다(실제 위치는 가는 선으로 잇는다)
  for (let n = 0; n < 200; n++) for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const a = pts[i], b = pts[j]; let dx = b.x - a.x, dy = b.y - a.y; let d = Math.hypot(dx, dy); if (!d) { dx = 1; d = 1; }
    const need = a.r + b.r + 3; if (d < need) { const m = (need - d) / 2 / d; a.x -= dx * m; a.y -= dy * m; b.x += dx * m; b.y += dy * m; }
  }
  const boxes = pts.map((p) => [p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r]);
  const hit = (q) => q[0] < 2 || q[2] > v.W - 2 || q[1] < 2 || q[3] > v.H - 2 || boxes.some((b) => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1]);
  return pts.sort((a, b) => a.s._i - b.s._i).map((p) => {
    const nm = p.s.short || p.s.name.replace(/\(.*\)/, '').replace(/^국립/, ''), w = nm.length * fs0 * 0.95, h = fs0;
    const cand = [[p.x + p.r + 4, p.y - h / 2, 'start'], [p.x - p.r - 4 - w, p.y - h / 2, 'end'], [p.x - w / 2, p.y + p.r + 3, 'middle'], [p.x - w / 2, p.y - p.r - 3 - h, 'middle']];
    let t = '';
    for (const [bx, by, an] of cand) {
      const q = [bx, by, bx + w, by + h]; if (hit(q)) continue; boxes.push(q);
      t = `<text x="${(an === 'start' ? bx : an === 'end' ? bx + w : bx + w / 2).toFixed(1)}" y="${(by + h * 0.84).toFixed(1)}" text-anchor="${an}" font-size="${fs0}">${esc(nm)}</text>`; break;
    }
    const far = Math.hypot(p.x - p.ax, p.y - p.ay) > 4 ? `<line x1="${p.ax.toFixed(1)}" y1="${p.ay.toFixed(1)}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}"/>` : '';
    return `<g class="um-m um-${p.s.status}" data-i="${p.s._i}">${far}<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.r.toFixed(1)}"/>${t}</g>`;
  }).join('');
}
const KR = { x0: 125.95, x1: 129.75, y0: 33.05, y1: 38.65 };
const vk = view(KR, 400), vm = view(METRO, 400);
const metro = schools.filter(inMetro), rest = schools.filter((s) => !inMetro(s));
const [mx0, my0] = vk.p(METRO.x0, METRO.y1), [mx1, my1] = vk.p(METRO.x1, METRO.y0);
const kr = `<svg viewBox="0 0 ${vk.W} ${vk.H}" role="img" aria-label="서울 밖 대학 ${rest.length}곳의 위치와 표결 상태"><g class="um-l">${land(vk, KR, 0.1)}</g><rect class="um-box" x="${mx0.toFixed(1)}" y="${my0.toFixed(1)}" width="${(mx1 - mx0).toFixed(1)}" height="${(my1 - my0).toFixed(1)}"/>${marks(rest, vk, 14)}</svg>`;
const mt = `<svg viewBox="0 0 ${vm.W} ${vm.H}" role="img" aria-label="서울 대학 ${metro.length}곳의 위치와 표결 상태"><g class="um-l">${land(vm, METRO, 0.3)}</g>${marks(metro, vm, 13)}</svg>`;

const cnt = {}; for (const s of schools) cnt[s.status] = (cnt[s.status] || 0) + 1;
const chips = ['passed', 'rejected', 'failed_quorum', 'scheduled', 'statement'].filter((k) => cnt[k]).map((k) => `<button type="button" class="um-c um-${k}" data-s="${k}" aria-pressed="false"><i></i>${ST[k]} ${cnt[k]}</button>`).join('');
const row = (s) => {
  const m = main(s), others = (s.votes || []).filter((v) => v !== m);
  const bar = m && m.for != null ? `<span class="um-b" aria-hidden="true"><i class="f" style="width:${(m.for / m.total * 100).toFixed(2)}%"></i><i class="a" style="width:${((m.against || 0) / m.total * 100).toFixed(2)}%"></i></span>` : '';
  const num = m && m.for != null ? `찬성 <b>${nf(m.for)}</b> / ${nf(m.total)}표 · <b>${m.pct}%</b>${m.against != null ? ` · 반대 ${nf(m.against)}` : ''}${m.abstain != null ? ` · 기권 ${nf(m.abstain)}` : ''}${m.invalid ? ` · 무효 ${nf(m.invalid)}` : ''}` : '';
  const det = [
    m && m.agenda && `안건: ${esc(m.agenda)}`,
    ...others.map((v) => `${esc(v.agenda)}${v.for != null && v.total ? `: ${s.status === 'statement' ? '동의' : '찬성'} ${nf(v.for)}/${nf(v.total)}명(${v.pct}%)${v.result === 'rejected' ? ' — 부결' : ''}${v.single ? ' (비공식 학생 집계)' : ''}` : v.result ? `: ${esc(v.result)}` : ''}`),
    s.quorum && `정족수: ${esc(typeof s.quorum === 'number' ? nf(s.quorum) + '명' : s.quorum)}`,
    s.note && esc(s.note), s.conflict && `<b>보도 엇갈림</b> ${esc(s.conflict)}`, m && m.single && '표결 수는 비공식 학생 집계 기준', s.single && '한 곳의 보도·집계로만 확인',
  ].filter(Boolean).map((t) => `<li>${t}</li>`).join('');
  const src = (s.urls || []).slice(0, 3).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener nofollow">출처 ${i + 1}</a>`).join(' ');
  return `<details class="um-r um-${s.status}" id="um-${s._i}" data-s="${s.status}"><summary><span class="um-h"><b>${esc(s.name)}</b><span class="um-t">${ST[s.status]}</span><span class="um-d">${esc((s.dateLabel || s.date || '').replace(/^2026-/, '').replace(/^0/, '').replace('-0', '/').replace('-', '/'))}${s.format ? ' · ' + esc(s.format) : ''}</span></span>${bar}${num ? `<span class="um-n">${num}</span>` : ''}</summary><ul>${det}</ul><p class="um-s">${esc(s.campus)} ${src}</p></details>`;
};
const css = `.um{margin:22px 0;border:1px solid var(--bd);border-radius:12px;background:var(--card);padding:16px}.um-g{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}.um figure{margin:0;min-width:0}.um figcaption{font-size:13px;color:var(--dim);margin-bottom:6px}.um svg{display:block;width:100%;height:auto;border-radius:8px;overflow:hidden}.um-l path{fill:var(--bd);stroke:var(--card);stroke-width:1}.um-box{fill:none;stroke:var(--dim);stroke-dasharray:3 3}.um-m text{fill:var(--tx);font-weight:600;paint-order:stroke;stroke:var(--card);stroke-width:3px}.um-m{cursor:pointer}.um-m line{stroke:var(--dim);stroke-width:1}.um{--sp:var(--ac);--sr:var(--red,#d64545);--sq:var(--amb,#b7791f);--ss:var(--dim);--st:var(--grn,#27864a)}.um-passed{--c:var(--sp)}.um-rejected{--c:var(--sr)}.um-failed_quorum{--c:var(--sq)}.um-scheduled{--c:var(--ss)}.um-statement{--c:var(--st)}.um-m circle{fill:var(--c);stroke:var(--card);stroke-width:1.5}.um-m.um-scheduled circle{fill:var(--card);stroke:var(--c);stroke-width:2}.um-m.on circle{stroke:var(--tx);stroke-width:3}.um-m.off{opacity:.15}.um-cs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}.um-c{display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:0 13px;border:1px solid var(--bd);border-radius:8px;background:transparent;color:var(--tx);font:inherit;font-size:14px;cursor:pointer}.um-c i{width:10px;height:10px;border-radius:50%;background:var(--c)}.um-c.um-scheduled i{background:transparent;border:2px solid var(--c)}.um-c[aria-pressed=true]{border-color:var(--c);box-shadow:inset 0 0 0 1px var(--c)}.um-ls{margin-top:16px;border-top:1px solid var(--bd)}.um-r{border-bottom:1px solid var(--bd)}.um-r[hidden]{display:none}.um-r summary{cursor:pointer;padding:11px 0;list-style:none;display:grid;gap:6px}.um-r summary::-webkit-details-marker{display:none}.um-h{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}.um-t{font-size:13px;font-weight:600;color:var(--c)}.um-d,.um-n{font-size:13px;color:var(--dim)}.um-n b{color:var(--tx)}.um-b{display:flex;height:6px;border-radius:3px;overflow:hidden;background:var(--bd)}.um-b .f{background:var(--sp)}.um-b .a{background:var(--sr)}.um-r ul{margin:0 0 8px;padding-left:18px;font-size:14px}.um-s,.um-f{font-size:13px;color:var(--dim);margin:0 0 12px}.um-s a{margin-left:6px}.um-f{margin:12px 0 0}@media(max-width:640px){.um{padding:12px}.um-g{grid-template-columns:1fr}.um-g figure+figure{max-width:340px;width:100%;margin:0 auto}}`;
const js = `(function(){var r=document.querySelector('.um');if(!r)return;var ms=[].slice.call(r.querySelectorAll('.um-m')),ls=[].slice.call(r.querySelectorAll('.um-r')),cs=[].slice.call(r.querySelectorAll('.um-c')),f=null;function on(i){ms.forEach(function(m){m.classList.toggle('on',m.dataset.i===i)})}ms.forEach(function(m){m.addEventListener('click',function(){var i=m.dataset.i,d=document.getElementById('um-'+i);ls.forEach(function(x){if(x!==d)x.open=false});d.hidden=false;d.open=true;on(i);d.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})})});ls.forEach(function(d){d.querySelector('summary').addEventListener('click',function(){on(d.id.slice(3))})});cs.forEach(function(c){c.addEventListener('click',function(){f=f===c.dataset.s?null:c.dataset.s;cs.forEach(function(x){x.setAttribute('aria-pressed',String(x.dataset.s===f))});ls.forEach(function(x){x.hidden=!!f&&x.dataset.s!==f});ms.forEach(function(m){m.classList.toggle('off',!!f&&!m.classList.contains('um-'+f))})})})})();`;
const block = `<!-- UMAP:START --><section class="um" aria-label="대학별 표결 지도"><style>${css}</style><div class="um-cs" role="group" aria-label="상태로 거르기">${chips}</div><div class="um-g"><figure><figcaption>서울 ${metro.length}곳</figcaption>${mt}</figure><figure><figcaption>서울 밖 ${rest.length}곳 (점선 안은 서울 지도)</figcaption>${kr}</figure></div><p class="um-f">원이 클수록 표결 참여가 많습니다. 원이나 학교 이름을 누르면 안건·정족수·출처가 열립니다. ${esc(D.asOf.replace(/^2026-/, '').replace('-', '/'))} 기준.</p><div class="um-ls">${schools.map(row).join('')}</div><script>${js}</script></section><!-- UMAP:END -->`;

const f = path.join(ROOT, file); let h = fs.readFileSync(f, 'utf8');
if (h.includes('<!-- UMAP:START -->')) h = h.replace(/<!-- UMAP:START -->[\s\S]*?<!-- UMAP:END -->/, () => block);
else { const m = h.match(/<div class="kpis">[\s\S]*?<\/div>\s*<\/div>\s*\n(?=[\s\S]*?<h2)/); const i = h.indexOf('<h2'); if (!m || i < 0) throw new Error('넣을 자리 없음'); h = h.slice(0, i) + block + '\n' + h.slice(i); }
fs.writeFileSync(f, h);
console.log(`지도 ${schools.length}곳(서울 ${metro.length}) · ${JSON.stringify(cnt)} · ${(block.length / 1024).toFixed(0)}KB`);
