-- SamajSetu Phase 3: meetings and attendance.
-- Meeting-linked income/expense will be ledger transactions referencing meetings.id (Phase 4); no parallel money tables here.

create type public.meeting_status as enum ('scheduled', 'completed', 'cancelled');
create type public.attendance_status as enum ('invited', 'present', 'absent', 'excused');

create sequence public.meeting_code_seq;

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  meeting_code text not null unique default ('MT-' || lpad(nextval('public.meeting_code_seq')::text, 6, '0')),
  title text not null check (char_length(trim(title)) between 3 and 150),
  starts_at timestamptz not null,
  ends_at timestamptz,
  venue text check (char_length(venue) <= 200),
  description text check (char_length(description) <= 2000),
  agenda text check (char_length(agenda) <= 5000),
  decisions text check (char_length(decisions) <= 5000),
  status public.meeting_status not null default 'scheduled',
  archived_at timestamptz, archived_by uuid references public.profiles(id),
  created_by uuid default auth.uid() references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at),
  search_text text generated always as (lower(coalesce(title,'') || ' ' || coalesce(meeting_code,'') || ' ' || coalesce(venue,''))) stored
);
create index meetings_starts_idx on public.meetings (starts_at desc) where archived_at is null;
create index meetings_status_idx on public.meetings (status);
create index meetings_search_trgm on public.meetings using gin (search_text gin_trgm_ops);
create trigger meetings_updated before update on public.meetings for each row execute function public.set_updated_at();

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete restrict,
  status public.attendance_status not null default 'invited',
  notes text check (char_length(notes) <= 300),
  marked_by uuid references public.profiles(id),
  marked_at timestamptz,
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (meeting_id, member_id)                        -- prevents duplicate attendance
);
create index attendance_member_idx on public.attendance (member_id);
create index attendance_meeting_status_idx on public.attendance (meeting_id, status);
create trigger attendance_updated before update on public.attendance for each row execute function public.set_updated_at();

-- Views (caller's RLS applies) -------------------------------------------------------
create view public.meeting_summary with (security_invoker = true) as
select m.*,
  (select count(*) from public.attendance a where a.meeting_id = m.id)::int as total_count,
  (select count(*) from public.attendance a where a.meeting_id = m.id and a.status = 'present')::int as present_count,
  (select count(*) from public.attendance a where a.meeting_id = m.id and a.status = 'absent')::int as absent_count,
  (select count(*) from public.attendance a where a.meeting_id = m.id and a.status = 'excused')::int as excused_count,
  (select count(*) from public.attendance a where a.meeting_id = m.id and a.status = 'invited')::int as invited_count
from public.meetings m;

create view public.meeting_roster with (security_invoker = true) as
select a.id, a.meeting_id, a.member_id, a.status, a.notes, a.marked_at,
       m.member_code, m.first_name, m.village, m.city, m.mobile, m.photo_path,
       nullif(trim(concat_ws(' ', m.first_name, m.middle_name, m.last_name)), '') as member_name,
       f.name as family_name,
       (m.search_text || ' ' || lower(coalesce(f.name, ''))) as search_text
from public.attendance a
join public.members m on m.id = a.member_id
left join public.families f on f.id = m.family_id;

create view public.member_meeting_history with (security_invoker = true) as
select a.member_id, a.status, mt.id as meeting_id, mt.meeting_code, mt.title, mt.starts_at, mt.venue, mt.status as meeting_status
from public.attendance a join public.meetings mt on mt.id = a.meeting_id
where mt.archived_at is null;

-- Bulk helpers: single atomic statements, RLS applies (security invoker) ---------------------
create or replace function public.assert_open_meeting(p_meeting uuid) returns void
language plpgsql as $$
begin
  if not exists (select 1 from public.meetings where id = p_meeting and archived_at is null) then
    raise exception 'Meeting not found or archived' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.add_family_attendees(p_meeting uuid, p_family uuid) returns int
language plpgsql as $$
declare n int;
begin
  perform public.assert_open_meeting(p_meeting);
  insert into public.attendance (meeting_id, member_id)
  select p_meeting, m.id from public.members m
  where m.family_id = p_family and m.archived_at is null and m.status = 'active'
  on conflict (meeting_id, member_id) do nothing;
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.add_all_active_attendees(p_meeting uuid) returns int
language plpgsql as $$
declare n int;
begin
  perform public.assert_open_meeting(p_meeting);
  insert into public.attendance (meeting_id, member_id)
  select p_meeting, m.id from public.members m where m.archived_at is null and m.status = 'active'
  on conflict (meeting_id, member_id) do nothing;
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.bulk_set_attendance(p_meeting uuid, p_from public.attendance_status, p_to public.attendance_status) returns int
language plpgsql as $$
declare n int;
begin
  perform public.assert_open_meeting(p_meeting);
  update public.attendance set status = p_to, marked_by = auth.uid(), marked_at = now()
  where meeting_id = p_meeting and status = p_from;
  get diagnostics n = row_count; return n;
end $$;

-- RLS -----------------------------------------------------------------------------------
alter table public.meetings enable row level security;
alter table public.attendance enable row level security;
-- Meetings are never deleted (archive only). Attendance rows may be removed (not a financial record).
create policy "meetings: staff select" on public.meetings for select to authenticated using (public.is_people_staff());
create policy "meetings: staff insert" on public.meetings for insert to authenticated with check (public.is_people_staff());
create policy "meetings: staff update" on public.meetings for update to authenticated using (public.is_people_staff()) with check (public.is_people_staff());
create policy "attendance: staff select" on public.attendance for select to authenticated using (public.is_people_staff());
create policy "attendance: staff insert" on public.attendance for insert to authenticated with check (public.is_people_staff());
create policy "attendance: staff update" on public.attendance for update to authenticated using (public.is_people_staff()) with check (public.is_people_staff());
create policy "attendance: staff delete" on public.attendance for delete to authenticated using (public.is_people_staff());
