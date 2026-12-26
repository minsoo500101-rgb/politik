-- 주간 법령 메일 발송용 변경(마이그레이션 law_mail_sending). 2026-12-26 적용.
-- 열 3개를 더하고 함수 5개를 만들거나 바꾼다. 기존 행을 지우는 문장은 law_mail_purge(6개월 지난 미확인 신청)와 해지 처리뿐이다.
alter table public.law_mail_subs
  add column pending_tags text[],
  add column confirm_sent_at timestamptz,
  add column last_sent_at timestamptz;

create function public.law_mail_purge() returns void
language sql security definer set search_path to 'public' as $$
  delete from law_mail_subs where confirmed_at is null and consented_at < now() - interval '6 months';
  update law_mail_subs set ip_hash = null where ip_hash is not null and consented_at < now() - interval '1 day';
$$;

create or replace function public.law_mail_subscribe(p_email text, p_tags text[], p_consent text)
returns json language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
  t text[];
  h json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  ip text := coalesce(h->>'cf-connecting-ip', split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1));
  iph text;
begin
  if length(e) not between 6 and 120 or e !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' then
    return json_build_object('ok', false, 'reason', 'email');
  end if;
  select array_agg(distinct x) into t from unnest(p_tags) x
   where x in ('labor','safety','privacy','tax','contract','corp','build','env','food','health','logi','edu','ict','agri','public');
  if t is null then return json_build_object('ok', false, 'reason', 'tags'); end if;
  if p_consent is distinct from '2026-12-26' then return json_build_object('ok', false, 'reason', 'consent'); end if;

  perform law_mail_purge();
  iph := left(encode(digest(ip || to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD') || 'law-mail', 'sha256'), 'hex'), 16);
  if (select count(*) from law_mail_subs where ip_hash = iph) >= 10
     or (select count(*) from law_mail_subs where consented_at > now() - interval '1 day') >= 500 then
    return json_build_object('ok', false, 'reason', 'busy');
  end if;

  insert into law_mail_subs as s (email, tags, consent_version, ip_hash) values (e, t, p_consent, iph)
  on conflict (email) do update set
    -- 이미 확인된 주소는 남이 분야를 바꿀 수 없게, 새 분야를 따로 두고 확인 메일을 거쳐 바꾼다
    tags = case when s.confirmed_at is null then excluded.tags else s.tags end,
    pending_tags = case when s.confirmed_at is null then null else excluded.tags end,
    consent_version = excluded.consent_version, consented_at = now(), ip_hash = excluded.ip_hash,
    -- 확인 메일은 같은 주소에 하루 한 번까지만 다시 보낸다
    confirm_sent_at = case when s.confirm_sent_at < now() - interval '1 day' then null else s.confirm_sent_at end;
  return json_build_object('ok', true);
end $$;

-- 메일 속 링크(무작위 토큰)로 하는 확인·해지
create function public.law_mail_token(p_token uuid, p_act text) returns json
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if p_act = 'ok' then
    update law_mail_subs set confirmed_at = coalesce(confirmed_at, now()), tags = coalesce(pending_tags, tags), pending_tags = null where token = p_token;
  elsif p_act = 'off' then
    delete from law_mail_subs where token = p_token;
  else raise exception 'bad act';
  end if;
  get diagnostics n = row_count;
  return json_build_object('ok', n > 0);
end $$;

-- 발송 함수(edge function law-mail)를 부르는 열쇠. DB 안에서 만들고 밖으로 꺼내지 않는다.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'law_mail_run_key', 'edge function law-mail 호출용');
create function public.law_mail_check_key(p_key text) returns boolean
language sql security definer set search_path to 'public' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'law_mail_run_key' and decrypted_secret = p_key);
$$;

revoke all on function public.law_mail_purge(), public.law_mail_token(uuid, text), public.law_mail_check_key(text) from public, anon, authenticated;
grant execute on function public.law_mail_token(uuid, text) to anon;
grant execute on function public.law_mail_purge(), public.law_mail_check_key(text), public.law_mail_token(uuid, text) to service_role;

-- 자동 발송(마이그레이션 law_mail_schedule, 2026-12-26 적용). 멈추려면: select cron.unschedule('law-mail-weekly'); select cron.unschedule('law-mail-confirm');
create function public.law_mail_run(p_mode text) returns bigint
language sql security definer set search_path to 'public' as $$
  select net.http_post(
    url := 'https://oaivxaniwvxclzigiswr.supabase.co/functions/v1/law-mail',
    body := jsonb_build_object('mode', p_mode),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-run-key',
      (select decrypted_secret from vault.decrypted_secrets where name = 'law_mail_run_key')),
    timeout_milliseconds := 60000);
$$;
revoke all on function public.law_mail_run(text) from public, anon, authenticated;
-- 확인 메일: 매시 5분 / 주간 메일: 월요일 08:00 KST(일요일 23:00 UTC)
select cron.schedule('law-mail-confirm', '5 * * * *', $$select public.law_mail_run('confirm')$$);
select cron.schedule('law-mail-weekly', '0 23 * * 0', $$select public.law_mail_run('weekly')$$);
