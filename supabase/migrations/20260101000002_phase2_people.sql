-- SamajSetu Phase 2: families, members, relationships, documents, storage.
create extension if not exists pg_trgm;

-- Fix from Phase 1: the profile trigger falls back to the email prefix as full_name, which may be 1 character.
alter table public.profiles drop constraint if exists profiles_full_name_check;
alter table public.profiles add constraint profiles_full_name_check check (char_length(trim(full_name)) between 1 and 120);

create type public.gender as enum ('male', 'female', 'other');
create type public.member_status as enum ('active', 'inactive', 'deceased', 'migrated');
create type public.relation_type as enum ('parent', 'spouse', 'sibling', 'other');

create sequence public.family_code_seq;
create sequence public.member_code_seq;

-- families --------------------------------------------------------------------
create table public.families (
  id uuid primary key default gen_random_uuid(),
  family_code text not null unique default ('F-' || lpad(nextval('public.family_code_seq')::text, 6, '0')),
  name text not null check (char_length(trim(name)) between 2 and 150),
  head_member_id uuid,                                   -- FK added after members exists
  address text, village_city text, contact_number text, photo_path text, notes text,
  archived_at timestamptz, archived_by uuid references public.profiles(id),
  created_by uuid default auth.uid() references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_text text generated always as (lower(coalesce(name,'') || ' ' || coalesce(family_code,'') || ' ' || coalesce(village_city,'') || ' ' || coalesce(contact_number,''))) stored
);
create index families_search_trgm on public.families using gin (search_text gin_trgm_ops);
create index families_active_idx on public.families (archived_at);
create index families_village_idx on public.families (village_city);

-- members ---------------------------------------------------------------------
create table public.members (
  id uuid primary key default gen_random_uuid(),
  member_code text not null unique default ('M-' || lpad(nextval('public.member_code_seq')::text, 6, '0')),
  family_id uuid references public.families(id) on delete restrict,
  first_name text not null check (char_length(trim(first_name)) between 1 and 80),
  middle_name text check (char_length(middle_name) <= 80),
  last_name text not null check (char_length(trim(last_name)) between 1 and 80),
  gender public.gender not null,
  date_of_birth date check (date_of_birth is null or date_of_birth <= current_date),
  mobile text check (mobile is null or mobile ~ '^[6-9][0-9]{9}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  father_name text, mother_name text,
  blood_group text check (blood_group is null or blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  education text, occupation text, business_details text,
  current_address text, permanent_address text,
  village text, city text, postal_code text check (postal_code is null or postal_code ~ '^[0-9]{6}$'),
  status public.member_status not null default 'active',
  notes text, photo_path text,
  archived_at timestamptz, archived_by uuid references public.profiles(id),
  created_by uuid default auth.uid() references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_text text generated always as (lower(
    coalesce(first_name,'') || ' ' || coalesce(middle_name,'') || ' ' || coalesce(last_name,'') || ' ' ||
    coalesce(member_code,'') || ' ' || coalesce(mobile,'') || ' ' || coalesce(village,'') || ' ' || coalesce(city,''))) stored
);
create index members_search_trgm on public.members using gin (search_text gin_trgm_ops);
create index members_family_idx on public.members (family_id);
create index members_status_idx on public.members (status) where archived_at is null;
create index members_name_idx on public.members (first_name, last_name);
create index members_village_idx on public.members (village);

alter table public.families add constraint families_head_fk
  foreign key (head_member_id) references public.members(id) on delete set null;

create trigger families_updated before update on public.families for each row execute function public.set_updated_at();
create trigger members_updated  before update on public.members  for each row execute function public.set_updated_at();

-- family membership history ------------------------------------------------------
create table public.member_family_history (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  family_id uuid references public.families(id) on delete set null,
  joined_at timestamptz not null default now(),
  left_at timestamptz
);
create index member_family_history_member_idx on public.member_family_history (member_id, joined_at desc);

create or replace function public.track_family_history() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.family_id is not null then insert into member_family_history (member_id, family_id) values (new.id, new.family_id); end if;
  elsif new.family_id is distinct from old.family_id then
    update member_family_history set left_at = now() where member_id = new.id and left_at is null;
    if new.family_id is not null then insert into member_family_history (member_id, family_id) values (new.id, new.family_id); end if;
  end if;
  return new;
end $$;
create trigger members_family_history after insert or update of family_id on public.members
  for each row execute function public.track_family_history();

-- relationships -----------------------------------------------------------------
-- Canonical meaning: related_member_id IS THE <relation_type> OF member_id.
--   parent : related is a parent of member   spouse/sibling/other : symmetric
-- Father/mother/son/daughter/brother/sister are derived from gender at display time.
create table public.relationships (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  related_member_id uuid not null references public.members(id) on delete cascade,
  relation_type public.relation_type not null,
  notes text,
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  check (member_id <> related_member_id)
);
-- One row per unordered pair and type: blocks duplicates and "A is parent of B" + "B is parent of A".
create unique index relationships_pair_unique on public.relationships
  (least(member_id, related_member_id), greatest(member_id, related_member_id), relation_type);
create index relationships_member_idx on public.relationships (member_id);
create index relationships_related_idx on public.relationships (related_member_id);

-- Prevent ancestry cycles (a person cannot become their own ancestor).
create or replace function public.prevent_parent_cycle() returns trigger
language plpgsql as $$
begin
  if new.relation_type = 'parent' and exists (
    with recursive descendants(id) as (
      select member_id from public.relationships where related_member_id = new.member_id and relation_type = 'parent'
      union
      select r.member_id from public.relationships r join descendants d on r.related_member_id = d.id where r.relation_type = 'parent'
    ) select 1 from descendants where id = new.related_member_id
  ) then raise exception 'Relationship would create a circular family tree' using errcode = '23514'; end if;
  return new;
end $$;
create trigger relationships_no_cycle before insert or update on public.relationships
  for each row execute function public.prevent_parent_cycle();

-- documents ----------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 150),
  file_name text not null,
  storage_path text not null unique,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  uploaded_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now()
);
create index documents_member_idx on public.documents (member_id);

-- summary view (RLS of the caller applies) -----------------------------------------
create view public.family_summary with (security_invoker = true) as
select f.*, (select count(*) from public.members m where m.family_id = f.id and m.archived_at is null)::int as member_count,
       nullif(trim(concat_ws(' ', h.first_name, h.middle_name, h.last_name)), '') as head_name
from public.families f left join public.members h on h.id = f.head_member_id;

-- RLS ----------------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['families','members','relationships','documents','member_family_history'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create or replace function public.is_people_staff() returns boolean language sql stable as $$
  select public.has_role(array['super_admin','secretary']::public.user_role[])
$$;

-- No DELETE policies on families/members: records are archived, never deleted.
create policy "families: staff select" on public.families for select to authenticated using (public.is_people_staff());
create policy "families: staff insert" on public.families for insert to authenticated with check (public.is_people_staff());
create policy "families: staff update" on public.families for update to authenticated using (public.is_people_staff()) with check (public.is_people_staff());
create policy "members: staff select" on public.members for select to authenticated using (public.is_people_staff());
create policy "members: staff insert" on public.members for insert to authenticated with check (public.is_people_staff());
create policy "members: staff update" on public.members for update to authenticated using (public.is_people_staff()) with check (public.is_people_staff());
create policy "relationships: staff select" on public.relationships for select to authenticated using (public.is_people_staff());
create policy "relationships: staff insert" on public.relationships for insert to authenticated with check (public.is_people_staff());
create policy "relationships: staff delete" on public.relationships for delete to authenticated using (public.is_people_staff());
create policy "documents: staff select" on public.documents for select to authenticated using (public.is_people_staff());
create policy "documents: staff insert" on public.documents for insert to authenticated with check (public.is_people_staff());
create policy "documents: staff delete" on public.documents for delete to authenticated using (public.is_people_staff());
create policy "family_history: staff select" on public.member_family_history for select to authenticated using (public.is_people_staff());

-- Private storage bucket ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-files', 'member-files', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

create policy "member-files: staff read" on storage.objects for select to authenticated
  using (bucket_id = 'member-files' and public.is_people_staff());
create policy "member-files: staff upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'member-files' and public.is_people_staff());
create policy "member-files: staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'member-files' and public.is_people_staff());
