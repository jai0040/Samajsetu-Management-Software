-- SamajSetu Phase 1: roles, profiles, login history, settings, RLS.

create type public.user_role as enum ('super_admin', 'secretary', 'treasurer', 'member');

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- profiles: one row per auth user ------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null,
  role public.user_role not null default 'member',
  is_active boolean not null default true,
  preferred_locale text not null default 'gu' check (preferred_locale in ('gu','en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- helper functions (SECURITY DEFINER avoids RLS recursion) -------------------
create or replace function public.current_app_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.has_role(roles public.user_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.current_app_role() = any(roles), false)
$$;

-- profiles RLS ---------------------------------------------------------------
alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles: super admin reads all" on public.profiles
  for select to authenticated using (public.has_role(array['super_admin']::public.user_role[]));
create policy "profiles: super admin updates all" on public.profiles
  for update to authenticated
  using (public.has_role(array['super_admin']::public.user_role[]))
  with check (public.has_role(array['super_admin']::public.user_role[]));
-- No INSERT/DELETE policy: profiles are created only by the trigger / service role.

-- Users may change ONLY their own preferred_locale (not role / is_active).
create or replace function public.guard_profile_self_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() is null for SQL editor / service role (trusted); otherwise only super admins may change these.
  if auth.uid() is not null and not public.has_role(array['super_admin']::public.user_role[]) then
    if new.role is distinct from old.role or new.is_active is distinct from old.is_active
       or new.email is distinct from old.email or new.full_name is distinct from old.full_name then
      raise exception 'Not allowed to change protected profile fields';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_self_update();
create policy "profiles: update own locale" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Auto-create profile when an auth user is created (by service role only; signup is disabled).
-- Role is taken from raw_app_meta_data (only settable server-side), default least privilege.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.user_role;
begin
  r := coalesce((new.raw_app_meta_data->>'role')::public.user_role, 'member');
  insert into public.profiles (id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), new.email, r);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- login history --------------------------------------------------------------
create table public.login_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  logged_in_at timestamptz not null default now(),
  ip_address text,
  user_agent text
);
create index login_history_user_idx on public.login_history (user_id, logged_in_at desc);
alter table public.login_history enable row level security;
create policy "login_history: own read" on public.login_history
  for select to authenticated using (user_id = auth.uid());
create policy "login_history: admin read" on public.login_history
  for select to authenticated using (public.has_role(array['super_admin']::public.user_role[]));
create policy "login_history: insert own" on public.login_history
  for insert to authenticated with check (user_id = auth.uid());

-- app settings (single row) --------------------------------------------------
create table public.app_settings (
  id boolean primary key default true check (id),   -- enforces exactly one row
  samaj_name text not null default 'SamajSetu',
  samaj_name_gu text not null default 'સમાજસેતુ',
  address text, phone text, email text, logo_path text,
  default_locale text not null default 'gu' check (default_locale in ('gu','en')),
  currency text not null default 'INR' check (currency = 'INR'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (true);
create trigger app_settings_updated before update on public.app_settings
  for each row execute function public.set_updated_at();
alter table public.app_settings enable row level security;
create policy "settings: active users read" on public.app_settings
  for select to authenticated using (public.current_app_role() is not null);
create policy "settings: super admin update" on public.app_settings
  for update to authenticated
  using (public.has_role(array['super_admin']::public.user_role[]))
  with check (public.has_role(array['super_admin']::public.user_role[]));
