-- 045 (2026-12-27): limits that keep one bad day (a bug, a script, a hostile account) from becoming a big bill.
-- Safe to re-run. Apply BEFORE deploying the message-email function that uses message_email_sends.

-- 1. One dollar ceiling a day across every AI tool. The per-tool daily counts (021) stay. Finished rows count at their real token use; unfinished ones, or ones with no token count, at a
--    cautious estimate. Change the ceiling in app_settings 'ai_daily_usd' (Table Editor); no deploy needed.
--    Rates: $4 in / $20 out per million tokens, the same as the cost query in 003. Update both if the model changes.
insert into public.app_settings (key, value) values ('ai_daily_usd', '25') on conflict (key) do nothing;

create or replace function public.ai_spend_24h() returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case
    when g.input_tokens is not null and g.output_tokens is not null then (g.input_tokens * 4.0 + g.output_tokens * 20.0) / 1e6
    when g.kind = 'build' then 0.35
    when g.kind = 'edit' then 0.35
    when g.kind = 'import' then 0.25
    else 0.03 end), 0)
  from public.build_generations g
  where g.kind in ('build', 'edit', 'import', 'caption') and g.created_at > now() - interval '24 hours';
$$;

create or replace function public.ai_spend_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  setting text := (select a.value from public.app_settings a where a.key = 'ai_daily_usd');
  -- A missing or mistyped setting falls back to 25, never to "no limit".
  cap numeric := case when setting ~ '^\d{1,6}(\.\d+)?$' then setting::numeric else 25 end;
begin
  if new.kind not in ('build', 'edit', 'import', 'caption') then return new; end if;
  -- Each tool has its own lock (021); this one is shared, so different tools can't pass the check at the same moment.
  perform pg_advisory_xact_lock(hashtext('sogilex_ai_spend'));
  if public.ai_spend_24h() >= cap then
    raise exception 'Sogilex has reached today''s limit for AI work. Please try again tomorrow.';
  end if;
  return new;
end $$;
revoke all on function public.ai_spend_24h() from public, anon, authenticated;
revoke all on function public.ai_spend_check() from public, anon, authenticated;
drop trigger if exists ai_spend_check on public.build_generations;
create trigger ai_spend_check before insert on public.build_generations for each row execute function public.ai_spend_check();

-- 2. Stored photo files: a limit to match the 200-photo library (040). Each photo is 2 files; 420 leaves some room.
create or replace function public.photo_files_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from storage.objects o
          where o.bucket_id = 'site-photos' and o.name like auth.uid()::text || '/%') < 420;
$$;
revoke all on function public.photo_files_ok() from public, anon;
grant execute on function public.photo_files_ok() to authenticated;
drop policy if exists "site photos: add own" on storage.objects;
create policy "site photos: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.photo_files_ok()));

-- 3. Confirmation emails (message-email): sends are counted in their own log. Addresses are kept only as SHA-256; rows
--    older than 2 days go at the next send.
create table if not exists public.message_email_sends (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  email_sha256 text not null,
  created_at timestamptz not null default now()
);
create index if not exists message_email_sends_user on public.message_email_sends (user_id, created_at);
create index if not exists message_email_sends_email on public.message_email_sends (email_sha256, created_at);
alter table public.message_email_sends enable row level security;
revoke all on public.message_email_sends from anon, authenticated;

-- True (and logged) if this confirmation email may be sent: 3 an hour per account, 3 a day per address from anyone.
create or replace function public.claim_confirm_email(p_user uuid, p_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare h text := encode(sha256(convert_to(lower(btrim(p_email)), 'UTF8')), 'hex');
begin
  perform pg_advisory_xact_lock(hashtext('sogilex_confirm_email'));
  delete from public.message_email_sends s where s.created_at < now() - interval '2 days';
  if (select count(*) from public.message_email_sends s where s.user_id = p_user and s.created_at > now() - interval '1 hour') >= 3
    or (select count(*) from public.message_email_sends s where s.email_sha256 = h and s.created_at > now() - interval '1 day') >= 3 then
    return false;
  end if;
  insert into public.message_email_sends (user_id, email_sha256) values (p_user, h);
  return true;
end $$;
revoke all on function public.claim_confirm_email(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_confirm_email(uuid, text) to service_role;

-- 4. Waitlist sign-ups: 200 a day in total.
create or replace function public.waitlist_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.waitlist w where w.created_at > now() - interval '1 day') >= 200 then
    raise exception 'Too many sign-ups today. Please email hello@sogilex.com instead.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.waitlist_check() from public, anon, authenticated;
drop trigger if exists waitlist_check on public.waitlist;
create trigger waitlist_check before insert on public.waitlist for each row execute function public.waitlist_check();
