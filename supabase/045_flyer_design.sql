-- Sogilex Flyers, designed by AI (Edge Function design-flyer). Safe to re-run. Needs 021 (plans) and 022.
-- Each design or change is one row in build_generations with kind 'flyer_design' (same usage log and token counts
-- as builds, edits and captions). The plan limit is the new key "designs" (designs and changes together):
--   trial 6 ever (one flyer + five changes, like a website's 1 build + 5 changes), Do it yourself and Done for you
--   60 a month, Basics 30 a month, beta/comp 60 a day, team 300 a day, expired 0.
-- About $0.10-0.25 each at Opus rates (estimate; check token counts with the query at the bottom).
-- Failed designs don't count (at most 10 failures a day); 500 a day for everyone.
alter table public.build_generations drop constraint if exists build_generations_kind_check;
alter table public.build_generations add constraint build_generations_kind_check
  check (kind = any (array['build', 'edit', 'import', 'caption', 'manual', 'flyer_design']));

update public.plans set limits = limits || jsonb_build_object('designs', case id
  when 'trial' then 6 when 'basics' then 30 when 'team' then 300 when 'expired' then 0 else 60 end);

create or replace function public.claim_flyer_design_slot() returns uuid language plpgsql security definer set search_path = '' as $$
declare
  failed_per_day   constant integer := 10;
  everyone_per_day constant integer := 500;
  me uuid := auth.uid();
  allowed integer;
  new_id uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  allowed := public.plan_limit(me, 'designs');
  perform pg_advisory_xact_lock(hashtext('sogilex_flyer_design_slots'));
  if public.plan_used(me, 'flyer_design') >= allowed then
    raise exception '%', public.plan_full(me, allowed, case when allowed = 1 then 'flyer design' else 'flyer designs and changes' end);
  end if;
  if (select count(*) from public.build_generations
      where user_id = me and kind = 'flyer_design' and status = 'failed' and created_at > now() - interval '24 hours') >= failed_per_day then
    raise exception 'Too many flyer designs didn''t work today. Please try again tomorrow.';
  end if;
  if (select count(*) from public.build_generations where kind = 'flyer_design' and created_at > now() - interval '24 hours') >= everyone_per_day then
    raise exception 'Flyer design has reached today''s limit. Please try again tomorrow.';
  end if;
  insert into public.build_generations (user_id, kind) values (me, 'flyer_design') returning id into new_id;
  return new_id;
end $$;

create or replace function public.flyer_design_quota() returns integer language sql stable security definer set search_path = '' as $$
  select greatest(0, public.plan_limit(auth.uid(), 'designs') - public.plan_used(auth.uid(), 'flyer_design'));
$$;

create or replace function public.finish_flyer_design(p_id uuid, ok boolean, in_tokens integer, out_tokens integer, stop text)
returns void language sql security definer set search_path = '' as $$
  update public.build_generations
     set status = case when ok then 'done' else 'failed' end,
         input_tokens = in_tokens, output_tokens = out_tokens, finished_at = now(), stop_reason = left(stop, 40)
   where id = p_id and kind = 'flyer_design' and status = 'started';
$$;

revoke all on function public.claim_flyer_design_slot() from public, anon;
revoke all on function public.flyer_design_quota() from public, anon;
revoke all on function public.finish_flyer_design(uuid, boolean, integer, integer, text) from public, anon, authenticated;
grant execute on function public.claim_flyer_design_slot() to authenticated;
grant execute on function public.flyer_design_quota() to authenticated;
grant execute on function public.finish_flyer_design(uuid, boolean, integer, integer, text) to service_role;

-- Cost check (run by hand):
-- select date_trunc('day', created_at) d, count(*), avg(input_tokens)::int avg_in, avg(output_tokens)::int avg_out,
--        avg(extract(epoch from finished_at - created_at))::int avg_seconds
--   from public.build_generations where kind = 'flyer_design' and status = 'done' group by 1 order by 1 desc;
