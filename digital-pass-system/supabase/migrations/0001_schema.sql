-- Digital Pass Management System: core schema
create extension if not exists pgcrypto;

create type user_role as enum ('super_admin', 'organizer', 'volunteer');
create type account_status as enum ('active', 'suspended', 'deactivated');
create type event_status as enum ('active', 'cancelled', 'completed');
create type pass_status as enum ('active', 'cancelled');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  mobile_number text,
  role user_role not null default 'organizer',
  account_status account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table events (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references profiles(id) on delete restrict,
  event_name text not null check (length(event_name) between 2 and 200),
  event_category text not null check (event_category in
    ('Public Community Meal','Wedding','Religious Event','Society Event','Cultural Program','School Event','Other')),
  description text,
  location text not null,
  start_date date not null,
  end_date date not null,
  start_time time not null,
  end_time time not null,
  timezone text not null default 'Asia/Kolkata',
  image_url text,
  event_status event_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index events_organizer_idx on events(organizer_id);

create table pass_groups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  group_name text,
  group_leader_id uuid,
  group_status pass_status not null default 'active',
  created_at timestamptz not null default now()
);
create index pass_groups_event_idx on pass_groups(event_id);

create table participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  group_id uuid references pass_groups(id) on delete cascade,
  full_name text not null check (length(full_name) between 1 and 120),
  mobile_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index participants_event_idx on participants(event_id);
create index participants_group_idx on participants(group_id);

alter table pass_groups
  add constraint pass_groups_leader_fk foreign key (group_leader_id)
  references participants(id) on delete set null deferrable initially deferred;

-- public_id is the short pass ID shown on the pass and used for manual lookup.
-- token_hash is sha256 of the QR token (the token itself is never stored).
create table daily_passes (
  id uuid primary key default gen_random_uuid(),
  public_id text not null unique default upper(encode(gen_random_bytes(5), 'hex')),
  event_id uuid not null references events(id) on delete cascade,
  participant_id uuid references participants(id) on delete cascade,
  group_id uuid references pass_groups(id) on delete cascade,
  event_date date not null,
  token_hash text not null unique,
  pass_status pass_status not null default 'active',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check ((participant_id is not null)::int + (group_id is not null)::int = 1)
);
create unique index daily_passes_participant_date_uq on daily_passes(participant_id, event_date) where participant_id is not null;
create unique index daily_passes_group_date_uq on daily_passes(group_id, event_date) where group_id is not null;
create index daily_passes_event_date_idx on daily_passes(event_id, event_date);

create table volunteers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references profiles(id) on delete cascade,
  organizer_id uuid not null references profiles(id) on delete cascade,
  volunteer_status text not null default 'active' check (volunteer_status in ('active','inactive')),
  created_at timestamptz not null default now()
);
create index volunteers_organizer_idx on volunteers(organizer_id);

create table volunteer_event_assignments (
  id uuid primary key default gen_random_uuid(),
  volunteer_id uuid not null references volunteers(id) on delete cascade,
  event_id uuid not null references events(id) on delete cascade,
  assigned_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  unique (volunteer_id, event_id)
);

create table attendance_records (
  id uuid primary key default gen_random_uuid(),
  daily_pass_id uuid not null references daily_passes(id) on delete cascade,
  participant_id uuid not null references participants(id) on delete cascade,
  volunteer_id uuid not null references profiles(id),
  scan_type text not null default 'entry' check (scan_type in ('entry')),
  attendance_status text not null default 'entered' check (attendance_status in ('entered')),
  checked_in_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (daily_pass_id, participant_id, scan_type)
);
create index attendance_pass_idx on attendance_records(daily_pass_id);
create index attendance_volunteer_idx on attendance_records(volunteer_id);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications(user_id, is_read);

create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on audit_logs(created_at desc);

-- updated_at trigger
create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger profiles_updated before update on profiles for each row execute function set_updated_at();
create trigger events_updated before update on events for each row execute function set_updated_at();
create trigger participants_updated before update on participants for each row execute function set_updated_at();

-- New auth users always become organizers. Role is never read from client metadata.
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email, mobile_number, role)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
          new.email,
          new.raw_user_meta_data->>'mobile_number',
          'organizer');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();
