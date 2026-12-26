-- 주간 법령 메일 신청(2026-12-26, 마이그레이션 law_mail_signup). 화면: assets/law-mail.js
-- 표는 anon 직접 권한 0, 아래 두 함수로만 쓴다. 이메일이 든 표이므로 내용을 저장소·화면·로그에 옮기지 말 것.

create table public.law_mail_subs (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and length(email) between 6 and 120),
  tags text[] not null check (cardinality(tags) between 1 and 15),
  consent_version text not null,
  consented_at timestamptz not null default now(),
  confirmed_at timestamptz,
  token uuid not null default gen_random_uuid(),
  ip_hash text
);
alter table public.law_mail_subs enable row level security;
revoke all on public.law_mail_subs from anon, authenticated;

create function public.law_mail_subscribe(p_email text, p_tags text[], p_consent text)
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

  -- 발송을 시작하지 못한 채 6개월이 지난 미확인 신청은 지운다(개인정보 처리방침 4항)
  delete from law_mail_subs where confirmed_at is null and consented_at < now() - interval '6 months';
  -- 도배 방지용 해시는 하루가 지나면 지운다
  update law_mail_subs set ip_hash = null where ip_hash is not null and consented_at < now() - interval '1 day';

  iph := left(encode(digest(ip || to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD') || 'law-mail', 'sha256'), 'hex'), 16);
  if (select count(*) from law_mail_subs where ip_hash = iph) >= 10
     or (select count(*) from law_mail_subs where consented_at > now() - interval '1 day') >= 500 then
    return json_build_object('ok', false, 'reason', 'busy');
  end if;

  insert into law_mail_subs(email, tags, consent_version, ip_hash) values (e, t, p_consent, iph)
  on conflict (email) do update set tags = excluded.tags, consent_version = excluded.consent_version,
    consented_at = now(), ip_hash = excluded.ip_hash
    where law_mail_subs.confirmed_at is null;
  return json_build_object('ok', true);
end $$;

-- 해지: 주소가 있었는지는 알려 주지 않는다
create function public.law_mail_unsubscribe(p_email text)
returns json language plpgsql security definer set search_path to 'public' as $$
begin
  delete from law_mail_subs where email = lower(trim(coalesce(p_email, '')));
  return json_build_object('ok', true);
end $$;

revoke all on function public.law_mail_subscribe(text, text[], text) from public;
revoke all on function public.law_mail_unsubscribe(text) from public;
grant execute on function public.law_mail_subscribe(text, text[], text) to anon;
grant execute on function public.law_mail_unsubscribe(text) to anon;
