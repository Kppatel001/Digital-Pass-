#!/usr/bin/env bash
# Database integration tests. Run against a scratch Postgres (NOT a production database).
# Usage: PGHOST=... PGPORT=... PGUSER=... PGDATABASE=dpm supabase/tests/db_tests.sh
# It stubs Supabase's auth schema/roles, applies the migrations, then asserts behaviour.
set -euo pipefail
cd "$(dirname "$0")/../.."
P="psql -v ON_ERROR_STOP=1 -qtA"
FAILS=0
ok()   { echo "PASS  $1"; }
bad()  { echo "FAIL  $1  (got: $2)"; FAILS=$((FAILS+1)); }
eq()   { [ "$2" = "$3" ] && ok "$1" || bad "$1" "$2, expected $3"; }

$P <<'SQL'
drop schema if exists public cascade; create schema public;
drop schema if exists private cascade; drop schema if exists auth cascade; drop schema if exists cron cascade; drop schema if exists extensions cascade;
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $f$;
create schema extensions; create schema cron;
create function cron.schedule(text,text,text) returns bigint language sql as $f$ select 1::bigint $f$;
SQL

$P -f supabase/migrations/0001_schema.sql
grep -v "create extension if not exists pg_cron" supabase/migrations/0002_security_and_functions.sql | $P
$P <<'SQL'
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
insert into private.app_secrets values ('pass_token_secret','test-secret-value');
SQL

# ---------- fixtures ----------
read -r ORG OUTSIDER VOL VOL2 ADMIN < <($P -F' ' -c "
  insert into auth.users(email) values ('org@t.io'),('outsider@t.io'),('vol@t.io'),('vol2@t.io'),('admin@t.io');
  select (select id from auth.users where email='org@t.io'),(select id from auth.users where email='outsider@t.io'),
         (select id from auth.users where email='vol@t.io'),(select id from auth.users where email='vol2@t.io'),
         (select id from auth.users where email='admin@t.io');" | tail -1)
$P <<SQL
update profiles set role='volunteer' where id in ('$VOL','$VOL2');
update profiles set role='super_admin' where id='$ADMIN';
insert into volunteers(profile_id, organizer_id) values ('$VOL','$ORG'),('$VOL2','$ORG');
SQL
TODAY=$($P -c "select public.current_ist_date()")
EV=$($P -c "
  insert into events(organizer_id,event_name,event_category,location,start_date,end_date,start_time,end_time)
  values ('$ORG','Test Meal','Wedding','Hall', '$TODAY'::date-1, '$TODAY'::date+1, '09:00','21:00') returning id" | head -1)
$P <<SQL
insert into volunteer_event_assignments(volunteer_id,event_id,assigned_by)
  select id,'$EV','$ORG' from volunteers where profile_id='$VOL';
insert into pass_groups(id,event_id,group_name) values ('aaaaaaaa-0000-0000-0000-000000000001','$EV','Patel family');
insert into participants(event_id,group_id,full_name,mobile_number) values
 ('$EV','aaaaaaaa-0000-0000-0000-000000000001','Rahul Patel','9999999999'),
 ('$EV','aaaaaaaa-0000-0000-0000-000000000001','Amit Patel',null),
 ('$EV','aaaaaaaa-0000-0000-0000-000000000001','Neha Patel',null),
 ('$EV','aaaaaaaa-0000-0000-0000-000000000001','Riya Patel',null),
 ('$EV','aaaaaaaa-0000-0000-0000-000000000001','Karan Patel',null);
update pass_groups set group_leader_id=(select id from participants where full_name='Rahul Patel') where id='aaaaaaaa-0000-0000-0000-000000000001';
insert into participants(event_id,full_name,mobile_number) values ('$EV','Solo Person','8888888888');
SQL

as() { local u="$1"; shift; $P -c "set role authenticated; select set_config('request.jwt.claim.sub','$u',false); $*" | tail -n +2; }
asq() { local u="$1"; shift; $P <<SQL | tail -n +2
set role authenticated; select set_config('request.jwt.claim.sub','$u',false);
$*
SQL
}

# ---------- role assignment ----------
eq "new auth users default to organizer role" "$($P -c "select role from profiles where email='outsider@t.io'")" "organizer"

# ---------- idempotent daily pass generation ----------
N1=$(as "$ORG" "select public.generate_daily_passes('$EV')")
N2=$(as "$ORG" "select public.generate_daily_passes('$EV')")
eq "first run creates 6 passes (2 holders x 3 days)" "$N1" "6"
eq "second run creates none (idempotent)" "$N2" "0"
eq "exactly one pass per holder per date" "$($P -c "select count(*) from (select 1 from daily_passes group by coalesce(participant_id,group_id), event_date having count(*)>1) x")" "0"
eq "a non-owner cannot generate passes" "$(as "$OUTSIDER" "select public.generate_daily_passes('$EV')")" "0"

GP_TODAY=$($P -c "select id from daily_passes where group_id is not null and event_date='$TODAY'")
GP_YEST=$($P -c "select id from daily_passes where group_id is not null and event_date='$TODAY'::date-1")
GP_TOM=$($P -c "select id from daily_passes where group_id is not null and event_date='$TODAY'::date+1")
TOKEN=$($P -c "select private.token_for('$GP_TODAY')")
eq "only a hash of the token is stored" "$($P -c "select token_hash=encode(digest('$TOKEN','sha256'),'hex') and token_hash<>'$TOKEN' from daily_passes where id='$GP_TODAY'")" "t"

# ---------- scan verification ----------
V=$(as "$VOL" "select public.verify_pass('$TOKEN')->>'result'")
eq "assigned volunteer: today's pass is valid" "$V" "valid"
eq "valid group pass lists all 5 members" "$(as "$VOL" "select jsonb_array_length(public.verify_pass('$TOKEN')->'members')")" "5"
eq "unassigned volunteer sees invalid" "$(as "$VOL2" "select public.verify_pass('$TOKEN')->>'result'")" "invalid"
eq "unknown token is invalid" "$(as "$VOL" "select public.verify_pass('not-a-real-token')->>'result'")" "invalid"
eq "yesterday's QR is expired" "$(as "$VOL" "select public.verify_pass('$($P -c "select private.token_for('$GP_YEST')")')->>'result'")" "expired"
eq "tomorrow's QR is upcoming" "$(as "$VOL" "select public.verify_pass('$($P -c "select private.token_for('$GP_TOM')")')->>'result'")" "upcoming"
PUB=$($P -c "select public_id from daily_passes where id='$GP_TODAY'")
eq "manual pass-ID lookup works" "$(as "$VOL" "select public.verify_pass('$PUB')->>'result'")" "valid"

# ---------- confirm entry ----------
M=( $($P -c "select id from participants where group_id is not null order by created_at") )
OTHER=$($P -c "select id from participants where full_name='Solo Person'")
R1=$(as "$VOL" "select public.confirm_entry('$GP_TODAY', array['${M[0]}','${M[1]}','${M[2]}']::uuid[])->>'checked_in_now'")
eq "confirming 3 present members checks in 3" "$R1" "3"
eq "absent members remain not entered" "$($P -c "select count(*) from attendance_records where daily_pass_id='$GP_TODAY'")" "3"
R2=$(as "$VOL" "select public.confirm_entry('$GP_TODAY', array['${M[0]}','${M[1]}','${M[2]}']::uuid[])->>'checked_in_now'")
eq "re-confirming same members counts 0 new" "$R2" "0"
R3=$(as "$VOL" "select public.confirm_entry('$GP_TODAY', array['${M[0]}','${M[3]}','${M[4]}']::uuid[])->>'checked_in_now'")
eq "later confirm only counts the 2 remaining" "$R3" "2"
eq "no duplicate attendance rows (5 members, 5 rows)" "$($P -c "select count(*) from attendance_records where daily_pass_id='$GP_TODAY'")" "5"
eq "rescan shows latest status (all entered)" "$(as "$VOL" "select count(*) from jsonb_array_elements(public.verify_pass('$TOKEN')->'members') m where (m->>'entered')::boolean")" "5"
eq "member from another pass is rejected" "$(as "$VOL" "select public.confirm_entry('$GP_TODAY', array['$OTHER']::uuid[])->>'result'")" "invalid_members"
eq "unassigned volunteer cannot confirm" "$(as "$VOL2" "select public.confirm_entry('$GP_TODAY', array['${M[0]}']::uuid[])->>'result'")" "forbidden"
eq "expired pass cannot be confirmed" "$(as "$VOL" "select public.confirm_entry('$GP_YEST', array['${M[0]}']::uuid[])->>'result'")" "expired"
eq "upcoming pass cannot be confirmed" "$(as "$VOL" "select public.confirm_entry('$GP_TOM', array['${M[0]}']::uuid[])->>'result'")" "upcoming"

# ---------- concurrency: two volunteers confirm the same fresh pass at once ----------
SOLO_PASS=$($P -c "select id from daily_passes where participant_id='$OTHER' and event_date='$TODAY'")
$P -c "update volunteers set volunteer_status='active'; insert into volunteer_event_assignments(volunteer_id,event_id,assigned_by) select id,'$EV','$ORG' from volunteers where profile_id='$VOL2' on conflict do nothing"
( as "$VOL"  "select public.confirm_entry('$SOLO_PASS', array['$OTHER']::uuid[])->>'checked_in_now'" > /tmp/c1.out ) &
( as "$VOL2" "select public.confirm_entry('$SOLO_PASS', array['$OTHER']::uuid[])->>'checked_in_now'" > /tmp/c2.out ) &
wait
eq "concurrent scans create exactly one attendance row" "$($P -c "select count(*) from attendance_records where daily_pass_id='$SOLO_PASS'")" "1"
eq "concurrent scans: exactly one reports a new check-in" "$(( $(cat /tmp/c1.out) + $(cat /tmp/c2.out) ))" "1"

# ---------- RLS ----------
eq "other organizer sees no events" "$(as "$OUTSIDER" "select count(*) from events")" "0"
eq "other organizer sees no participants" "$(as "$OUTSIDER" "select count(*) from participants")" "0"
eq "other organizer sees no passes" "$(as "$OUTSIDER" "select count(*) from daily_passes")" "0"
eq "owner sees own event" "$(as "$ORG" "select count(*) from events")" "1"
eq "assigned volunteer sees the event" "$(as "$VOL" "select count(*) from events")" "1"
eq "unassigned volunteer sees no events" "$($P -c "delete from volunteer_event_assignments where volunteer_id=(select id from volunteers where profile_id='$VOL2')"; as "$VOL2" "select count(*) from events")" "0"
eq "unassigned volunteer sees no participants" "$(as "$VOL2" "select count(*) from participants")" "0"
# Use a member with no attendance row yet so only RLS (not the unique constraint) can reject it.
FRESH=$($P -c "select id from participants where full_name='Solo Person'")
$P -c "delete from attendance_records where participant_id='$FRESH'"
INS_OUT=$(asq "$VOL" "insert into attendance_records(daily_pass_id,participant_id,volunteer_id) values ('$SOLO_PASS','$FRESH','$VOL');" 2>&1 || true)
case "$INS_OUT" in *"row-level security"*) ok "direct attendance insert is blocked by RLS";; *) bad "direct attendance insert is blocked by RLS" "$INS_OUT";; esac
asq "$ORG" "update profiles set role='super_admin' where id='$ORG';" >/dev/null 2>&1 || true
eq "user cannot escalate own role" "$($P -c "select role from profiles where id='$ORG'")" "organizer"
eq "super admin can read all events" "$(as "$ADMIN" "select count(*) from events")" "1"
eq "volunteer sees only own scan records (not other volunteers')" "$(as "$VOL2" "select count(*) from attendance_records where volunteer_id <> '$VOL2'")" "0"

# ---------- cancelled event ----------
$P -c "update events set event_status='cancelled' where id='$EV'"
eq "cancelled event: scan result is cancelled" "$(as "$VOL" "select public.verify_pass('$TOKEN')->>'result'")" "cancelled"
eq "cancelled event: confirm is refused" "$(as "$VOL" "select public.confirm_entry('$GP_TODAY', array['${M[0]}']::uuid[])->>'result'")" "cancelled"

echo; [ "$FAILS" = 0 ] && echo "ALL DB TESTS PASSED" || { echo "$FAILS FAILED"; exit 1; }
