-- SamajSetu Phase 4: accounts + unified financial ledger.
-- Design: ONE transactions table (income | expense | transfer | adjustment). Balances are DERIVED from it
-- (never stored), so money cannot be double counted. Posted transactions are append-only: fix mistakes by cancelling.

create type public.txn_type as enum ('income', 'expense', 'transfer', 'adjustment');
create type public.account_type as enum ('cash', 'bank');
create type public.payment_method as enum ('cash', 'bank_transfer', 'upi', 'cheque', 'other');
create type public.cheque_status as enum ('pending', 'cleared', 'bounced');
create type public.txn_status as enum ('posted', 'cancelled');
create type public.approval_status as enum ('not_required', 'pending', 'approved', 'rejected');
create type public.category_kind as enum ('income', 'expense');

create sequence public.account_code_seq;
create sequence public.txn_code_seq;
create sequence public.receipt_seq;

-- The Samaj operates in India: "today" for ledger rules is the IST calendar date (Supabase runs in UTC).
create or replace function public.today_ist() returns date language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function public.is_finance_staff() returns boolean language sql stable as $$
  select public.has_role(array['super_admin','treasurer']::public.user_role[])
$$;

-- settings additions ----------------------------------------------------------------------
alter table public.app_settings
  add column expense_approval_threshold numeric(14,2) check (expense_approval_threshold is null or expense_approval_threshold > 0),
  add column receipt_prefix text not null default 'RC' check (receipt_prefix ~ '^[A-Za-z0-9]{1,8}$'),
  add column receipt_footer text check (char_length(receipt_footer) <= 300);

-- accounts ---------------------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  account_code text not null unique default ('AC-' || lpad(nextval('public.account_code_seq')::text, 4, '0')),
  name text not null check (char_length(trim(name)) between 2 and 100),
  type public.account_type not null,
  bank_name text check (char_length(bank_name) <= 100),
  account_last4 text check (account_last4 is null or account_last4 ~ '^[0-9]{4}$'),   -- never store full account numbers
  opening_balance numeric(14,2) not null default 0 check (opening_balance >= 0),
  opening_date date not null default public.today_ist(),
  is_active boolean not null default true,
  notes text check (char_length(notes) <= 500),
  archived_at timestamptz,
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type = 'cash' or bank_name is not null)
);
create unique index accounts_name_key on public.accounts (lower(name));
create trigger accounts_updated before update on public.accounts for each row execute function public.set_updated_at();

-- categories -------------------------------------------------------------------------------
create table public.transaction_categories (
  id uuid primary key default gen_random_uuid(),
  kind public.category_kind not null,
  name text not null check (char_length(trim(name)) between 2 and 80),
  name_gu text check (char_length(name_gu) <= 80),
  sort_order int not null default 100,
  is_active boolean not null default true,
  is_system boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index transaction_categories_key on public.transaction_categories (kind, lower(name));
insert into public.transaction_categories (kind, name, name_gu, sort_order, is_system) values
  ('income','Donations','દાન',10,true), ('income','Meeting contributions','બેઠક ફાળો',20,true), ('income','Membership fees','સભ્યપદ ફી',30,true),
  ('income','Event collections','કાર્યક્રમ ઉઘરાણી',40,true), ('income','Other income','અન્ય આવક',90,true),
  ('expense','Food','ભોજન',10,true), ('expense','Hall rent','હોલ ભાડું',20,true), ('expense','Decoration','સજાવટ',30,true),
  ('expense','Travelling','પ્રવાસ ખર્ચ',40,true), ('expense','Sound system','સાઉન્ડ સિસ્ટમ',50,true), ('expense','Printing','છાપકામ',60,true),
  ('expense','Office expenses','કાર્યાલય ખર્ચ',70,true), ('expense','Other expenses','અન્ય ખર્ચ',90,true);

-- the unified ledger -----------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  txn_code text not null unique default ('TX-' || lpad(nextval('public.txn_code_seq')::text, 7, '0')),
  type public.txn_type not null,
  txn_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  account_id uuid not null references public.accounts(id) on delete restrict,   -- income/expense/adjustment account, or transfer SOURCE
  to_account_id uuid references public.accounts(id) on delete restrict,         -- transfer destination only
  adjustment_sign smallint check (adjustment_sign in (1, -1)),                  -- adjustment only
  category_id uuid references public.transaction_categories(id),
  member_id uuid references public.members(id) on delete restrict,             -- payer (income)
  payer_name text check (char_length(payer_name) <= 150),
  payee_name text check (char_length(payee_name) <= 150),                       -- vendor (expense)
  payment_method public.payment_method not null default 'cash',
  cheque_number text check (cheque_number ~ '^[A-Za-z0-9]{1,20}$'),
  cheque_date date,
  cheque_status public.cheque_status,
  reference_number text check (char_length(reference_number) <= 60),
  meeting_id uuid references public.meetings(id) on delete restrict,           -- link to a meeting/event (NO separate money table)
  notes text check (char_length(notes) <= 500),
  receipt_no text unique,
  approval_status public.approval_status not null default 'not_required',
  approved_by uuid references public.profiles(id), approved_at timestamptz,
  status public.txn_status not null default 'posted',
  cancelled_by uuid references public.profiles(id), cancelled_at timestamptz, cancel_reason text check (char_length(cancel_reason) <= 300),
  idempotency_key uuid unique,                                                 -- blocks double-submits
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((payment_method = 'cheque') = (cheque_number is not null and cheque_date is not null and cheque_status is not null)),
  check (payment_method = 'cheque' or (cheque_number is null and cheque_date is null and cheque_status is null)),
  check ((status = 'cancelled') = (cancelled_at is not null and cancel_reason is not null)),
  check ((type = 'transfer') = (to_account_id is not null)),
  check (type <> 'transfer' or to_account_id <> account_id),
  check ((type = 'adjustment') = (adjustment_sign is not null)),
  check ((type in ('income','expense')) = (category_id is not null))
);
create index transactions_account_idx on public.transactions (account_id, txn_date);
create index transactions_to_account_idx on public.transactions (to_account_id) where to_account_id is not null;
create index transactions_type_date_idx on public.transactions (type, txn_date desc);
create index transactions_meeting_idx on public.transactions (meeting_id) where meeting_id is not null;
create index transactions_member_idx on public.transactions (member_id) where member_id is not null;
create index transactions_cheque_idx on public.transactions (cheque_status) where cheque_status = 'pending';
-- Duplicate guards (only among non-cancelled rows):
create unique index transactions_ref_unique on public.transactions (account_id, lower(reference_number)) where reference_number is not null and status = 'posted';
create unique index transactions_cheque_unique on public.transactions (type, lower(cheque_number), cheque_date, amount, account_id) where cheque_number is not null and status = 'posted';
create trigger transactions_updated before update on public.transactions for each row execute function public.set_updated_at();

create table public.transaction_attachments (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  file_name text not null, storage_path text not null unique, mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  uploaded_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now()
);
create index transaction_attachments_txn_idx on public.transaction_attachments (transaction_id);

create table public.reconciliations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete restrict,
  as_of_date date not null check (as_of_date <= public.today_ist()),
  statement_balance numeric(14,2) not null,
  system_balance numeric(14,2) not null,
  difference numeric(14,2) generated always as (statement_balance - system_balance) stored,
  adjustment_txn_id uuid references public.transactions(id),
  notes text check (char_length(notes) <= 500),
  reconciled_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now()
);
create index reconciliations_account_idx on public.reconciliations (account_id, as_of_date desc);

-- effectiveness: does a transaction currently move money? ------------------------------------
create or replace function public.txn_is_effective(p_status public.txn_status, p_approval public.approval_status, p_method public.payment_method, p_cheque public.cheque_status)
returns boolean language sql immutable as $$
  select p_status = 'posted' and p_approval in ('not_required','approved') and (p_method <> 'cheque' or p_cheque = 'cleared')
$$;

-- Ledger entries: each effective transaction -> signed per-account rows. Transfers = one debit + one credit (net zero). ----
create view public.ledger_entries with (security_invoker = true) as
select t.id as txn_id, t.account_id, t.txn_date, t.created_at,
       case t.type when 'income' then t.amount when 'expense' then -t.amount when 'transfer' then -t.amount
                   when 'adjustment' then t.adjustment_sign * t.amount end as delta
from public.transactions t where public.txn_is_effective(t.status, t.approval_status, t.payment_method, t.cheque_status)
union all
select t.id, t.to_account_id, t.txn_date, t.created_at, t.amount
from public.transactions t where t.type = 'transfer' and public.txn_is_effective(t.status, t.approval_status, t.payment_method, t.cheque_status);

create view public.account_balances with (security_invoker = true) as
select a.id as account_id, a.account_code, a.name, a.type, a.bank_name, a.account_last4, a.is_active, a.archived_at, a.opening_balance, a.opening_date,
  a.opening_balance + coalesce((select sum(le.delta) from public.ledger_entries le where le.account_id = a.id), 0) as balance,
  coalesce((select sum(t.amount) from public.transactions t where t.account_id = a.id and t.type = 'income'  and t.status = 'posted' and t.payment_method = 'cheque' and t.cheque_status = 'pending'), 0) as pending_in,
  coalesce((select sum(t.amount) from public.transactions t where t.account_id = a.id and t.type = 'expense' and t.status = 'posted' and t.payment_method = 'cheque' and t.cheque_status = 'pending'), 0) as pending_out
from public.accounts a;

create view public.account_statement with (security_invoker = true) as
select le.account_id, le.txn_id, le.txn_date, le.created_at, le.delta,
       a.opening_balance + sum(le.delta) over (partition by le.account_id order by le.txn_date, le.created_at, le.txn_id) as running_balance,
       t.txn_code, t.type, t.payment_method, t.receipt_no, t.notes, t.payer_name, t.payee_name, c.name as category_name, c.name_gu as category_name_gu
from public.ledger_entries le
join public.accounts a on a.id = le.account_id
join public.transactions t on t.id = le.txn_id
left join public.transaction_categories c on c.id = t.category_id;

create or replace function public.account_balance_asof(p_account uuid, p_date date) returns numeric
language sql stable as $$
  select a.opening_balance + coalesce((select sum(le.delta) from public.ledger_entries le where le.account_id = a.id and le.txn_date <= p_date), 0)
  from public.accounts a where a.id = p_account
$$;

-- Read-only directories so the Treasurer can pick payers/meetings WITHOUT access to private member records -----
create view public.member_directory as
select m.id, m.member_code, m.first_name, m.middle_name, m.last_name, m.gender, m.village, m.city, m.status, m.archived_at,
       nullif(trim(concat_ws(' ', m.first_name, m.middle_name, m.last_name)), '') as member_name,
       lower(coalesce(m.first_name,'') || ' ' || coalesce(m.middle_name,'') || ' ' || coalesce(m.last_name,'') || ' ' || coalesce(m.member_code,'') || ' ' || coalesce(m.village,'') || ' ' || coalesce(m.city,'')) as search_text
from public.members m
where public.has_role(array['super_admin','secretary','treasurer']::public.user_role[]);

-- Names only, so entries show WHO recorded them to any staff member without exposing profiles (emails, roles).
create view public.staff_directory as
select p.id, p.full_name from public.profiles p
where p.is_active and public.has_role(array['super_admin','secretary','treasurer']::public.user_role[]);

create view public.meeting_directory as
select mt.id, mt.meeting_code, mt.title, mt.starts_at, mt.status, mt.archived_at, mt.search_text
from public.meetings mt
where public.has_role(array['super_admin','secretary','treasurer']::public.user_role[]);

-- Listing view with display names + effectiveness ------------------------------------------------
create view public.transaction_list with (security_invoker = true) as
select t.*, c.name as category_name, c.name_gu as category_name_gu, a.name as account_name, ta.name as to_account_name,
       md.member_name as member_display, mt.title as meeting_title,
       public.txn_is_effective(t.status, t.approval_status, t.payment_method, t.cheque_status) as is_effective,
       lower(concat_ws(' ', t.txn_code, t.receipt_no, t.payer_name, t.payee_name, md.member_name, md.member_code, t.reference_number, t.cheque_number, c.name, c.name_gu)) as search_text
from public.transactions t
left join public.transaction_categories c on c.id = t.category_id
join public.accounts a on a.id = t.account_id
left join public.accounts ta on ta.id = t.to_account_id
left join public.member_directory md on md.id = t.member_id
left join public.meeting_directory mt on mt.id = t.meeting_id;

-- Aggregates (effective money only) ---------------------------------------------------------------
create or replace function public.txn_list_total(p_type public.txn_type, p_from date, p_to date, p_category uuid, p_account uuid, p_method public.payment_method, p_meeting uuid, p_q text)
returns table (total numeric, cnt bigint) language sql stable as $$
  select coalesce(sum(amount) filter (where is_effective), 0), count(*)
  from public.transaction_list
  where type = p_type and (p_from is null or txn_date >= p_from) and (p_to is null or txn_date <= p_to)
    and (p_category is null or category_id = p_category) and (p_account is null or account_id = p_account)
    and (p_method is null or payment_method = p_method) and (p_meeting is null or meeting_id = p_meeting)
    and (p_q is null or search_text like '%' || p_q || '%') and status = 'posted'
$$;

create or replace function public.finance_summary(p_from date, p_to date)
returns table (income numeric, expense numeric, pending_in numeric, pending_out numeric)
language sql stable as $$
  select
    coalesce(sum(t.amount) filter (where t.type = 'income'  and public.txn_is_effective(t.status, t.approval_status, t.payment_method, t.cheque_status)), 0),
    coalesce(sum(t.amount) filter (where t.type = 'expense' and public.txn_is_effective(t.status, t.approval_status, t.payment_method, t.cheque_status)), 0),
    coalesce(sum(t.amount) filter (where t.type = 'income'  and t.status = 'posted' and t.payment_method = 'cheque' and t.cheque_status = 'pending'), 0),
    coalesce(sum(t.amount) filter (where t.type = 'expense' and t.status = 'posted' and t.payment_method = 'cheque' and t.cheque_status = 'pending'), 0)
  from public.transactions t
  where (p_from is null or t.txn_date >= p_from) and (p_to is null or t.txn_date <= p_to)
$$;

create view public.meeting_finance with (security_invoker = true) as
select t.meeting_id,
  coalesce(sum(t.amount) filter (where t.type = 'income'  and public.txn_is_effective(t.status, t.approval_status, t.payment_method, t.cheque_status)), 0) as income_total,
  coalesce(sum(t.amount) filter (where t.type = 'expense' and public.txn_is_effective(t.status, t.approval_status, t.payment_method, t.cheque_status)), 0) as expense_total,
  count(*) filter (where t.status = 'posted')::int as txn_count
from public.transactions t where t.meeting_id is not null group by t.meeting_id;

-- Write guard: validation on INSERT, immutability on UPDATE --------------------------------------------------
create or replace function public.txn_guard() returns trigger language plpgsql as $$
declare a_from public.accounts; a_to public.accounts; ck public.category_kind; thr numeric; is_admin boolean; pfx text;
begin
  is_admin := public.has_role(array['super_admin']::public.user_role[]);
  if tg_op = 'INSERT' then
    new.status := 'posted'; new.cancelled_at := null; new.cancelled_by := null; new.cancel_reason := null; new.approved_by := null; new.approved_at := null;
    new.created_by := coalesce(auth.uid(), new.created_by);
    select * into a_from from public.accounts where id = new.account_id;
    if not found or not a_from.is_active or a_from.archived_at is not null then raise exception 'Account is not active' using errcode = '23514'; end if;
    if new.txn_date > public.today_ist() then raise exception 'Future-dated transactions are not allowed' using errcode = '23514'; end if;
    if new.txn_date < a_from.opening_date then raise exception 'Transaction date is before the account opening date' using errcode = '23514'; end if;

    if new.type in ('income','expense') then
      select kind into ck from public.transaction_categories where id = new.category_id and is_active;
      if ck is null or ck::text <> new.type::text then raise exception 'Category does not match the transaction type' using errcode = '23514'; end if;
    end if;
    if new.type = 'transfer' then
      select * into a_to from public.accounts where id = new.to_account_id;
      if not found or not a_to.is_active or a_to.archived_at is not null then raise exception 'Destination account is not active' using errcode = '23514'; end if;
      if new.txn_date < a_to.opening_date then raise exception 'Transaction date is before the destination account opening date' using errcode = '23514'; end if;
      if new.payment_method = 'cheque' then raise exception 'Transfers cannot be cheques' using errcode = '23514'; end if;
    end if;
    if new.type = 'adjustment' then
      if not is_admin then raise exception 'Only a Super Admin can post adjustments' using errcode = '42501'; end if;
      if new.notes is null or char_length(trim(new.notes)) < 5 then raise exception 'An adjustment needs a reason in notes' using errcode = '23514'; end if;
    end if;
    -- payment method must match the account kind
    if new.type <> 'transfer' then
      if new.payment_method = 'cash' and a_from.type <> 'cash' then raise exception 'Cash payments must use a cash account' using errcode = '23514'; end if;
      if new.payment_method in ('bank_transfer','upi','cheque') and a_from.type <> 'bank' then raise exception 'This payment method requires a bank account' using errcode = '23514'; end if;
    end if;
    if new.payment_method = 'cheque' then new.cheque_status := coalesce(new.cheque_status, 'pending'); end if;
    if new.type = 'income' then
      select coalesce(receipt_prefix, 'RC') into pfx from public.app_settings limit 1;
      new.receipt_no := coalesce(pfx, 'RC') || '-' || lpad(nextval('public.receipt_seq')::text, 6, '0');
    else new.receipt_no := null; end if;
    -- approval is decided HERE (not by the client)
    if new.type = 'expense' then
      select expense_approval_threshold into thr from public.app_settings limit 1;
      if thr is not null and new.amount >= thr then
        if is_admin then new.approval_status := 'approved'; new.approved_by := auth.uid(); new.approved_at := now();
        else new.approval_status := 'pending'; end if;
      else new.approval_status := 'not_required'; end if;
    else new.approval_status := 'not_required'; end if;
    return new;
  end if;

  -- UPDATE: posted transactions are append-only
  if old.status = 'cancelled' then raise exception 'Cancelled transactions cannot be modified' using errcode = '23514'; end if;
  if new.type is distinct from old.type or new.txn_date is distinct from old.txn_date or new.amount is distinct from old.amount
     or new.account_id is distinct from old.account_id or new.to_account_id is distinct from old.to_account_id
     or new.category_id is distinct from old.category_id or new.adjustment_sign is distinct from old.adjustment_sign
     or new.payment_method is distinct from old.payment_method or new.cheque_number is distinct from old.cheque_number
     or new.cheque_date is distinct from old.cheque_date or new.receipt_no is distinct from old.receipt_no
     or new.txn_code is distinct from old.txn_code or new.created_by is distinct from old.created_by
     or new.idempotency_key is distinct from old.idempotency_key or new.created_at is distinct from old.created_at then
    raise exception 'Financial fields of a posted transaction cannot be changed; cancel it and enter a new one' using errcode = '23514';
  end if;
  if new.cheque_status is distinct from old.cheque_status then
    if old.cheque_status is distinct from 'pending' then raise exception 'Only a pending cheque can change status' using errcode = '23514'; end if;
    if new.cheque_status = 'pending' then raise exception 'Invalid cheque status change' using errcode = '23514'; end if;
  end if;
  if new.approval_status is distinct from old.approval_status then
    if not is_admin then raise exception 'Only a Super Admin can approve or reject expenses' using errcode = '42501'; end if;
    if old.approval_status <> 'pending' or new.approval_status not in ('approved','rejected') then raise exception 'Invalid approval change' using errcode = '23514'; end if;
    new.approved_by := auth.uid(); new.approved_at := now();
  end if;
  if new.status = 'cancelled' then
    if new.cancel_reason is null or char_length(trim(new.cancel_reason)) < 3 then raise exception 'A cancellation reason is required' using errcode = '23514'; end if;
    new.cancelled_by := auth.uid(); new.cancelled_at := now();
  end if;
  return new;
end $$;
create trigger transactions_guard before insert or update on public.transactions for each row execute function public.txn_guard();

-- Balance protection: no account may end below zero (also blocks cancelling income that was already spent) ----
create or replace function public.txn_check_balance() returns trigger language plpgsql as $$
declare acc uuid; bal numeric;
begin
  foreach acc in array array[new.account_id, new.to_account_id] loop
    if acc is null then continue; end if;
    perform pg_advisory_xact_lock(hashtext(acc::text));               -- serialise concurrent postings per account
    select balance into bal from public.account_balances where account_id = acc;
    if bal < 0 then raise exception 'Insufficient balance in the account' using errcode = '23514'; end if;
  end loop;
  return null;
end $$;
create trigger transactions_balance after insert or update on public.transactions for each row execute function public.txn_check_balance();

-- Opening balance/type cannot change once the account has ledger activity -----------------------------------------
create or replace function public.accounts_guard() returns trigger language plpgsql as $$
begin
  if (new.opening_balance is distinct from old.opening_balance or new.opening_date is distinct from old.opening_date or new.type is distinct from old.type)
     and exists (select 1 from public.transactions t where t.account_id = old.id or t.to_account_id = old.id) then
    raise exception 'Opening balance, date and type cannot change after transactions exist; post an adjustment instead' using errcode = '23514';
  end if;
  if new.archived_at is not null and old.archived_at is null then
    if (select balance from public.account_balances where account_id = old.id) <> 0 then raise exception 'Only an account with a zero balance can be archived' using errcode = '23514'; end if;
    if exists (select 1 from public.transactions t where (t.account_id = old.id) and t.cheque_status = 'pending' and t.status = 'posted') then raise exception 'Resolve pending cheques before archiving' using errcode = '23514'; end if;
    new.is_active := false;
  end if;
  return new;
end $$;
create trigger accounts_guard_trg before update on public.accounts for each row execute function public.accounts_guard();

-- RLS: finance staff only (Super Admin + Treasurer). No DELETE policies on any finance table. -------------------
alter table public.accounts enable row level security;
alter table public.transaction_categories enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_attachments enable row level security;
alter table public.reconciliations enable row level security;

create policy "accounts: finance select" on public.accounts for select to authenticated using (public.is_finance_staff());
create policy "accounts: finance insert" on public.accounts for insert to authenticated with check (public.is_finance_staff());
create policy "accounts: finance update" on public.accounts for update to authenticated using (public.is_finance_staff()) with check (public.is_finance_staff());
create policy "categories: finance select" on public.transaction_categories for select to authenticated using (public.is_finance_staff());
create policy "categories: admin write" on public.transaction_categories for all to authenticated using (public.has_role(array['super_admin']::public.user_role[])) with check (public.has_role(array['super_admin']::public.user_role[]));
create policy "transactions: finance select" on public.transactions for select to authenticated using (public.is_finance_staff());
create policy "transactions: finance insert" on public.transactions for insert to authenticated with check (public.is_finance_staff());
create policy "transactions: finance update" on public.transactions for update to authenticated using (public.is_finance_staff()) with check (public.is_finance_staff());
create policy "attachments: finance select" on public.transaction_attachments for select to authenticated using (public.is_finance_staff());
create policy "attachments: finance insert" on public.transaction_attachments for insert to authenticated with check (public.is_finance_staff());
create policy "attachments: admin delete" on public.transaction_attachments for delete to authenticated using (public.has_role(array['super_admin']::public.user_role[]));
create policy "reconciliations: finance select" on public.reconciliations for select to authenticated using (public.is_finance_staff());
create policy "reconciliations: finance insert" on public.reconciliations for insert to authenticated with check (public.is_finance_staff());

-- Private storage bucket for receipts and bills ------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('finance-files', 'finance-files', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;
create policy "finance-files: read" on storage.objects for select to authenticated using (bucket_id = 'finance-files' and public.is_finance_staff());
create policy "finance-files: upload" on storage.objects for insert to authenticated with check (bucket_id = 'finance-files' and public.is_finance_staff());
create policy "finance-files: admin delete" on storage.objects for delete to authenticated using (bucket_id = 'finance-files' and public.has_role(array['super_admin']::public.user_role[]));
