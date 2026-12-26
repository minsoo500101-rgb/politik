// 주간 법령 메일 본문 — 순수 함수만 둔다(로컬 미리보기: node scripts/preview-law-mail.mjs).
// 판단·해석은 쓰지 않는다. 무엇이 언제 바뀌는지만 싣는다(변호사법).
export const SITE = 'https://patchkr.com';
const LABEL = { labor: '인사·노무', safety: '안전·보건', privacy: '개인정보·정보보안', tax: '세무·회계', contract: '계약·거래', corp: '회사·자금', build: '건설·부동산', env: '환경·에너지', food: '식품·위생', health: '의료·복지', logi: '운수·물류', edu: '교육·보육', ict: 'IT·통신·콘텐츠', agri: '농림·수산', public: '공공·행정' };
const MAX = 8; // 분야마다 싣는 최대 건수, 나머지는 사이트 링크로
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) / 864e5;
const md = (s) => `${+s.slice(4, 6)}월 ${+s.slice(6, 8)}일`;
export const kstToday = (now = new Date()) => new Date(now.getTime() + 9 * 36e5).toISOString().slice(0, 10).replace(/-/g, '');
const labels = (tags) => Object.keys(LABEL).filter((t) => tags.includes(t)).map((t) => LABEL[t]).join(', ');

const frame = (title, body, foot) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;background:#f4f5f8;color:#1b1d23;font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;word-break:keep-all">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e4ea;border-radius:12px"><tr><td style="padding:24px 22px">
<div style="font-size:13px;color:#5a6070;margin-bottom:10px">대한민국 패치노트</div>
<h1 style="font-size:21px;line-height:1.4;margin:0 0 12px">${esc(title)}</h1>
${body}
</td></tr></table>
<div style="max-width:600px;font-size:12px;line-height:1.7;color:#5a6070;padding:16px 8px;text-align:left">${foot}<br>상호 한양텍(HYT) · 대표 차민수 · 사업자등록번호 555-46-01185<br>서울특별시 도봉구 도봉로 110다길 38 · 010-2320-8041 · minsoo500101@gmail.com</div>
</td></tr></table></body></html>`;
const button = (href, text) => `<p style="margin:20px 0"><a href="${href}" style="display:inline-block;background:#5e6ad2;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 20px;border-radius:8px">${text}</a></p>`;

/** 주소 확인 메일. sub: {token, tags, pending_tags} */
export function confirmMail(sub) {
  const ok = `${SITE}/law-radar.html#lm-ok=${sub.token}`, off = `${SITE}/law-radar.html#lm-off=${sub.token}`;
  const f = labels(sub.pending_tags || sub.tags);
  const subject = '주간 법령 메일 신청을 확인해 주세요';
  return {
    subject,
    html: frame(subject, `<p style="font-size:15px;line-height:1.7;margin:0">patchkr.com에서 이 주소로 주간 법령 메일을 신청했습니다.<br>고른 분야: <b>${f}</b></p>${button(ok, '신청 확인하기')}<p style="font-size:14px;line-height:1.7;color:#5a6070;margin:0">확인해야 메일이 시작됩니다. 신청한 적이 없다면 이 메일을 무시하셔도 됩니다. 확인하지 않은 신청은 6개월 뒤 삭제합니다.</p>`,
      `<a href="${off}" style="color:#5a6070">신청 내역 바로 삭제하기</a>`),
    text: `patchkr.com에서 이 주소로 주간 법령 메일을 신청했습니다.\n고른 분야: ${f}\n\n신청 확인하기: ${ok}\n\n확인해야 메일이 시작됩니다. 신청한 적이 없다면 무시하셔도 됩니다.\n신청 내역 바로 삭제하기: ${off}\n\n대한민국 패치노트 · 한양텍(HYT) · minsoo500101@gmail.com`,
  };
}

/** 주간 메일. 고른 분야에 30일 안 시행 법령이 하나도 없으면 null(보내지 않는다). */
export function weeklyMail(sub, radar, today) {
  const t0 = day(today), left = (it) => day(it.ef) - t0;
  const soon = radar.items.filter((it) => left(it) > 0 && left(it) <= 30);
  const off = `${SITE}/law-radar.html#lm-off=${sub.token}`;
  let html = '', text = ''; const seen = new Set();
  for (const tag of Object.keys(LABEL)) {
    if (!sub.tags.includes(tag)) continue;
    // 같은 날 시행되는 같은 법의 개정이 여러 건이면 한 줄로(바뀌는 조문이 많은 쪽)
    const by = new Map();
    for (const it of soon) if (it.tags.includes(tag)) { const k = it.name + it.ef, o = by.get(k); if (!o || it.n > o.n) by.set(k, it); }
    const rows = [...by.values()];
    const url = `${SITE}/law-radar/${tag}.html`;
    if (!rows.length) continue;
    rows.forEach((r) => seen.add(r.name + r.ef));
    html += `<h2 style="font-size:16px;margin:24px 0 4px;padding-top:16px;border-top:1px solid #e2e4ea">${LABEL[tag]} <span style="color:#5a6070;font-weight:400">${rows.length}건</span></h2>`;
    text += `\n[${LABEL[tag]}] ${rows.length}건\n`;
    for (const it of rows.slice(0, MAX)) {
      const link = it.slug ? `${SITE}/law/${encodeURIComponent(it.slug)}.html` : url;
      const arts = it.arts.length ? it.arts.slice(0, 3).join(', ') + (it.n > 3 ? ` 외 ${it.n - 3}개 조문` : '') : it.rev === '제정' ? '새로 만든 법령' : '';
      html += `<p style="margin:12px 0;font-size:15px;line-height:1.55"><a href="${link}" style="color:#1b1d23;font-weight:600">${esc(it.name)}</a><br><span style="font-size:13px;color:#b4232a;font-weight:600">${md(it.ef)} 시행 (${left(it)}일 뒤)</span><span style="font-size:13px;color:#5a6070"> · ${esc(it.rev)} · ${esc(it.dept)}</span>${arts ? `<br><span style="font-size:13px;color:#5a6070">${esc(arts)}</span>` : ''}</p>`;
      text += `- ${it.name}: ${md(it.ef)} 시행 (${left(it)}일 뒤)\n  ${link}\n`;
    }
    html += `<p style="margin:12px 0;font-size:14px"><a href="${url}" style="color:#4a55b8">${rows.length > MAX ? `나머지 ${rows.length - MAX}건과 ` : ''}30일 뒤 시행 법령까지 보기 →</a></p>`;
    text += `  더 보기: ${url}\n`;
  }
  if (!seen.size) return null;
  const subject = `[주간 법령] 30일 안에 시행되는 법령 ${seen.size}건 (${md(today)})`;
  const lead = '고른 분야에서 앞으로 30일 안에 시행되는 법령입니다. 법제처 신구조문대비표를 정리한 정보이며 법률 자문이 아닙니다. 시행일은 부칙에 따라 조문마다 다를 수 있습니다.';
  return {
    subject,
    html: frame(`30일 안에 시행되는 법령 ${seen.size}건`, `<p style="font-size:14px;line-height:1.7;color:#5a6070;margin:0">${lead}</p>${html}`,
      `patchkr.com에서 ${labels(sub.tags)} 분야를 신청해 보내 드립니다. <a href="${off}" style="color:#5a6070">해지하기</a> · <a href="${SITE}/law-radar.html#law-mail" style="color:#5a6070">분야 바꾸기</a>`),
    text: `30일 안에 시행되는 법령 ${seen.size}건\n\n${lead}\n${text}\n해지하기: ${off}\n\n대한민국 패치노트 · 한양텍(HYT) · minsoo500101@gmail.com`,
  };
}
