// 주간 법령 메일 발송. 호출: POST {"mode":"confirm"|"weekly","dry":true} + x-run-key(볼트 law_mail_run_key).
// 메일 앱의 '구독 취소' 버튼: POST ?off=<토큰>. 스스로 인증하므로 verify_jwt 는 끈다.
// 필요한 비밀값: RESEND_API_KEY(patchkr.com 발송 전용). 없으면 아무것도 보내지 않는다. 이메일 주소를 로그·응답에 남기지 말 것.
import { confirmMail, kstToday, SITE, weeklyMail } from './render.mjs';

const DB = Deno.env.get('SUPABASE_URL')! + '/rest/v1/', SR = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const FN = Deno.env.get('SUPABASE_URL')! + '/functions/v1/law-mail';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const BATCH = 90; // 무료 한도 하루 100통
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
async function db(path: string, init: RequestInit = {}) {
  const r = await fetch(DB + path, { ...init, headers: { apikey: SR, Authorization: `Bearer ${SR}`, 'Content-Type': 'application/json', ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`db ${r.status}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const rpc = (fn: string, body: unknown) => db('rpc/' + fn, { method: 'POST', body: JSON.stringify(body) });

Deno.serve(async (req) => {
  const off = new URL(req.url).searchParams.get('off');
  if (off) {
    if (!UUID.test(off)) return json({ ok: false }, 400);
    if (req.method !== 'POST') return Response.redirect(`${SITE}/law-radar.html#lm-off=${off}`, 302);
    await rpc('law_mail_token', { p_token: off, p_act: 'off' });
    return json({ ok: true });
  }
  if (req.method !== 'POST') return json({ ok: false }, 405);
  if (!(await rpc('law_mail_check_key', { p_key: req.headers.get('x-run-key') || '' }))) return json({ ok: false }, 401);

  const { mode, dry } = await req.json().catch(() => ({}));
  if (mode !== 'confirm' && mode !== 'weekly') return json({ ok: false, error: 'mode' }, 400);
  await rpc('law_mail_purge', {});
  const today = kstToday();
  let radar: any = null;
  if (mode === 'weekly') {
    radar = await fetch(`${SITE}/data/law/radar.json`).then((r) => { if (!r.ok) throw new Error('radar'); return r.json(); });
    // 수집이 멈춰 오래된 자료면 틀린 안내가 되므로 보내지 않는다
    if (Date.now() - Date.parse(radar.generatedAt) > 3 * 864e5) return json({ ok: false, error: 'stale radar', asOf: radar.asOf }, 503);
  }
  const week = new Date(Date.now() - 6 * 864e5).toISOString();
  const where = mode === 'confirm' ? 'confirm_sent_at=is.null&or=(confirmed_at.is.null,pending_tags.not.is.null)'
    : `confirmed_at=not.is.null&or=(last_sent_at.is.null,last_sent_at.lt.${week})`;
  const subs = await db(`law_mail_subs?select=id,email,tags,pending_tags,token&${where}&order=consented_at&limit=${BATCH}`);
  const KEY = Deno.env.get('RESEND_API_KEY');
  if (dry || !KEY) return json({ ok: !!dry, dry: true, hasKey: !!KEY, waiting: subs.length });

  let sent = 0, skipped = 0, failed = 0;
  for (const s of subs) {
    const m = mode === 'confirm' ? confirmMail(s) : weeklyMail(s, radar, today);
    if (!m) { skipped++; continue; }
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      // 같은 날 같은 메일이 두 번 나가지 않게 한다
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `${mode}-${s.id}-${today}` },
      body: JSON.stringify({
        from: '대한민국 패치노트 <law@patchkr.com>', to: [s.email], reply_to: 'minsoo500101@gmail.com', ...m,
        headers: { 'List-Unsubscribe': `<${FN}?off=${s.token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      }),
    });
    await r.body?.cancel();
    if (r.ok) {
      sent++;
      await db(`law_mail_subs?id=eq.${s.id}`, { method: 'PATCH', body: JSON.stringify({ [mode === 'confirm' ? 'confirm_sent_at' : 'last_sent_at']: new Date().toISOString() }) });
    } else { failed++; console.error('resend', r.status); if (r.status === 401 || r.status === 403 || r.status === 429) break; }
    await new Promise((f) => setTimeout(f, 150));
  }
  return json({ ok: !failed, mode, sent, skipped, failed });
});
