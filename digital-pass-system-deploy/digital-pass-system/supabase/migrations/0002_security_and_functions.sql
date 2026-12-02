-- Helpers, RLS, daily pass generation, scan verification and atomic check-in.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Server secret used to derive QR tokens. Set once after migration:
--   insert into private.app_secrets(name, value) values ('pass_token_secret', '<same value as PASS_TOKEN_SECRET env>');
create table private.app_secrets (name text primary key, value text not null);

-- QR token = base64url(HMAC-SHA256(secret, daily_pass_id)). Only sha256(token) is stored.
create function private.token_for(p_pass_id uuid) returns text
language plpgsql stable security definer set search_path = public, extensions as $$
declare s text;
begin
  select value into s from private.app_secrets where name = 'pass_token_secret';
  if s is null then raise exception 'pass_token_secret not configured'; end if;
  return translate(rtrim(encode(hmac(p_pass_id::text::bytea, s::bytea, 'sha256'), 'base64'), '='), '+/', '-_');
end $$;

create function private.hash_token(p_token text) returns text
language sql immutable as $$ select encode(digest(p_token, 'sha256'), 'hex') $$;

create function public.current_ist_date() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- ---------- role helpers ----------
create function public.is_super_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'super_admin' and account_status = 'active') $$;

create function public.is_active_organizer() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'organizer' and account_status = 'active') $$;

create function public.owns_event(p_event uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from events e join profiles p on p.id = e.organizer_id
                 where e.id = p_event and e.organizer_id = auth.uid() and p.account_status = 'active') $$;

create function public.volunteer_assigned(p_event uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from volunteer_event_assignments a
    join volunteers v on v.id = a.volunteer_id
    join profiles p on p.id = v.profile_id
    where a.event_id = p_event and v.profile_id = auth.uid()
      and v.volunteer_status = 'active' and p.account_status = 'active') $$;

-- ---------- idempotent daily pass generation ----------
-- Creates one pass per participant (or per group) per event day. Safe to run repeatedly.
create function public.generate_daily_passes(p_event_id uuid default null) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare r record; d date; n integer := 0; new_id uuid; cnt integer;
begin
  for r in
    select e.id, e.start_date, e.end_date, pt.id as participant_id, pt.group_id
    from events e
    join participants pt on pt.event_id = e.id
    where e.event_status = 'active' and (p_event_id is null or e.id = p_event_id)
      and (pt.group_id is null or exists (select 1 from pass_groups g where g.id = pt.group_id and g.group_leader_id = pt.id))
      and (auth.uid() is null or public.owns_event(e.id) or public.is_super_admin())
  loop
    for d in select generate_series(r.start_date, r.end_date, interval '1 day')::date loop
      new_id := gen_random_uuid();
      insert into daily_passes (id, event_id, participant_id, group_id, event_date, token_hash, expires_at)
      values (new_id, r.id,
              case when r.group_id is null then r.participant_id end,
              r.group_id, d, private.hash_token(private.token_for(new_id)),
              ((d + 1)::timestamp at time zone 'Asia/Kolkata'))
      on conflict do nothing;
      get diagnostics cnt = row_count; n := n + cnt;
    end loop;
  end loop;
  return n;
end $$;
revoke all on function public.generate_daily_passes(uuid) from public, anon;
grant execute on function public.generate_daily_passes(uuid) to authenticated;

-- Daily safety-net job at 00:00 IST (18:30 UTC). Scans never depend on it: validity is checked per scan.
create extension if not exists pg_cron;
select cron.schedule('daily-pass-generation', '30 18 * * *', $$select public.generate_daily_passes(null)$$);

-- ---------- scan verification ----------
-- Returns one row-like jsonb: {result, pass_id, event_name, event_date, leader, members:[{id,name,entered}]}
create function public.verify_pass(p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare dp daily_passes; ev events; today date := public.current_ist_date(); res text := 'valid'; members jsonb; leader text;
begin
  if auth.uid() is null then return jsonb_build_object('result','invalid'); end if;
  p_code := trim(p_code);
  select * into dp from daily_passes
   where token_hash = private.hash_token(p_code) or public_id = upper(p_code) limit 1;
  if not found then return jsonb_build_object('result','invalid'); end if;
  select * into ev from events where id = dp.event_id;
  if not (public.volunteer_assigned(ev.id) or public.owns_event(ev.id) or public.is_super_admin()) then
    return jsonb_build_object('result','invalid');  -- do not reveal existence to unassigned users
  end if;
  if ev.event_status = 'cancelled' or dp.pass_status = 'cancelled' then res := 'cancelled';
  elsif dp.event_date > today then res := 'upcoming';
  elsif dp.event_date < today then res := 'expired'; end if;

  select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name,
           'entered', exists (select 1 from attendance_records a where a.daily_pass_id = dp.id and a.participant_id = p.id))
           order by p.created_at)
    into members
    from participants p
   where (dp.participant_id is not null and p.id = dp.participant_id)
      or (dp.group_id is not null and p.group_id = dp.group_id);

  select p.full_name into leader from participants p
   where p.id = coalesce(dp.participant_id, (select group_leader_id from pass_groups where id = dp.group_id));

  return jsonb_build_object('result', res, 'pass_id', dp.id, 'public_id', dp.public_id, 'event_id', ev.id,
    'event_name', ev.event_name, 'event_date', dp.event_date, 'leader', leader,
    'members', coalesce(members, '[]'::jsonb));
end $$;
revoke all on function public.verify_pass(text) from public, anon;
grant execute on function public.verify_pass(text) to authenticated;

-- ---------- atomic check-in ----------
create function public.confirm_entry(p_pass_id uuid, p_member_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare dp daily_passes; ev events; today date := public.current_ist_date();
        valid_ids uuid[]; inserted integer := 0; already integer := 0; m uuid; ok boolean;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into dp from daily_passes where id = p_pass_id for update;  -- serialises concurrent scans of one pass
  if not found then return jsonb_build_object('result','invalid'); end if;
  select * into ev from events where id = dp.event_id;
  if not (public.volunteer_assigned(ev.id) or public.owns_event(ev.id)) then
    return jsonb_build_object('result','forbidden');
  end if;
  if ev.event_status = 'cancelled' or dp.pass_status = 'cancelled' then return jsonb_build_object('result','cancelled'); end if;
  if dp.event_date > today then return jsonb_build_object('result','upcoming'); end if;
  if dp.event_date < today then return jsonb_build_object('result','expired'); end if;

  select coalesce(array_agg(p.id), '{}') into valid_ids from participants p
   where ((dp.participant_id is not null and p.id = dp.participant_id)
       or (dp.group_id is not null and p.group_id = dp.group_id))
     and p.id = any(p_member_ids);
  if coalesce(array_length(valid_ids,1),0) <> coalesce(array_length(
       (select array_agg(distinct x) from unnest(p_member_ids) x),1),0) then
    return jsonb_build_object('result','invalid_members');
  end if;

  foreach m in array valid_ids loop
    insert into attendance_records (daily_pass_id, participant_id, volunteer_id)
    values (dp.id, m, auth.uid()) on conflict (daily_pass_id, participant_id, scan_type) do nothing;
    get diagnostics inserted = row_count;
    if inserted = 0 then already := already + 1; end if;
  end loop;

  insert into audit_logs (user_id, action, entity_type, entity_id) values (auth.uid(), 'check_in', 'daily_pass', dp.id);
  return jsonb_build_object('result','confirmed',
    'checked_in_now', coalesce(array_length(valid_ids,1),0) - already,
    'already_entered', already) || jsonb_build_object('status', public.verify_pass(dp.public_id));
end $$;
revoke all on function public.confirm_entry(uuid, uuid[]) from public, anon;
grant execute on function public.confirm_entry(uuid, uuid[]) to authenticated;

-- ---------- Row Level Security ----------
alter table profiles enable row level security;
alter table events enable row level security;
alter table participants enable row level security;
alter table pass_groups enable row level security;
alter table daily_passes enable row level security;
alter table attendance_records enable row level security;
alter table volunteers enable row level security;
alter table volunteer_event_assignments enable row level security;
alter table notifications enable row level security;
alter table audit_logs enable row level security;

-- profiles: self, own volunteers, super admin. Role/status changes only via service role or super admin.
create policy profiles_select on profiles for select using (
  id = auth.uid() or public.is_super_admin()
  or exists (select 1 from volunteers v where v.profile_id = profiles.id and v.organizer_id = auth.uid()));
create policy profiles_update_self on profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from profiles where id = auth.uid())
              and account_status = (select account_status from profiles where id = auth.uid()));
create policy profiles_admin_update on profiles for update using (public.is_super_admin()) with check (public.is_super_admin());

-- events
create policy events_select on events for select using (
  organizer_id = auth.uid() or public.volunteer_assigned(id) or public.is_super_admin());
create policy events_insert on events for insert with check (organizer_id = auth.uid() and public.is_active_organizer());
create policy events_update on events for update using (public.owns_event(id)) with check (organizer_id = auth.uid());

-- participants / groups: organizer full access; volunteers read assigned events only
create policy participants_select on participants for select using (
  public.owns_event(event_id) or public.volunteer_assigned(event_id) or public.is_super_admin());
create policy participants_write on participants for all using (public.owns_event(event_id)) with check (public.owns_event(event_id));
create policy groups_select on pass_groups for select using (
  public.owns_event(event_id) or public.volunteer_assigned(event_id) or public.is_super_admin());
create policy groups_write on pass_groups for all using (public.owns_event(event_id)) with check (public.owns_event(event_id));

-- daily passes: read-only for owners/volunteers/admin; writes only through functions
create policy passes_select on daily_passes for select using (
  public.owns_event(event_id) or public.volunteer_assigned(event_id) or public.is_super_admin());

-- attendance: read only; inserts only via confirm_entry
create policy attendance_select on attendance_records for select using (
  volunteer_id = auth.uid()
  or exists (select 1 from daily_passes dp where dp.id = daily_pass_id
             and (public.owns_event(dp.event_id) or public.is_super_admin())));

-- volunteers & assignments: organizer manages own
create policy volunteers_select on volunteers for select using (
  organizer_id = auth.uid() or profile_id = auth.uid() or public.is_super_admin());
create policy volunteers_update on volunteers for update using (organizer_id = auth.uid()) with check (organizer_id = auth.uid());
create policy assignments_select on volunteer_event_assignments for select using (
  public.owns_event(event_id) or public.is_super_admin()
  or exists (select 1 from volunteers v where v.id = volunteer_id and v.profile_id = auth.uid()));
create policy assignments_insert on volunteer_event_assignments for insert with check (
  public.owns_event(event_id) and assigned_by = auth.uid()
  and exists (select 1 from volunteers v where v.id = volunteer_id and v.organizer_id = auth.uid()));
create policy assignments_delete on volunteer_event_assignments for delete using (public.owns_event(event_id));

-- notifications: own
create policy notifications_select on notifications for select using (user_id = auth.uid());
create policy notifications_update on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- audit logs: super admin, or own entries
create policy audit_select on audit_logs for select using (public.is_super_admin() or user_id = auth.uid());
