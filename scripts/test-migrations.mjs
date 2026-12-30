// Applies all migrations to an in-memory Postgres (PGlite) with stubbed Supabase auth/storage and checks DB-level rules.
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { readdirSync, readFileSync } from "node:fs";

const db = new PGlite({ extensions: { pg_trgm } });
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n}`); };
const rejects = async (n, sql, re) => { try { await db.exec(sql); ok(n, false); } catch (e) { ok(`${n}  [${String(e.message).slice(0, 60)}]`, !re || re.test(e.message)); } };

await db.exec(`
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated; grant usage on schema public, auth to authenticated;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
`);
for (const f of readdirSync("supabase/migrations").sort()) { await db.exec(readFileSync(`supabase/migrations/${f}`, "utf8")); console.log("applied", f); }
await db.exec(`grant all on all tables in schema public to authenticated; grant all on all sequences in schema public to authenticated; grant execute on all functions in schema public to authenticated;`);

// users (profile rows are created by trigger; default role = member)
const mk = async (email, role) => (await db.query(`insert into auth.users (email, raw_app_meta_data) values ($1, $2) returning id`, [email, JSON.stringify({ role })])).rows[0].id;
const admin = await mk("a@x.in", "super_admin"), sec = await mk("s@x.in", "secretary"), tre = await mk("t@x.in", "treasurer"), mem = await mk("m@x.in", "member");
ok("profile auto-created with role from app_metadata", (await db.query(`select role from profiles where id=$1`, [sec])).rows[0].role === "secretary");

const as = async (uid) => { await db.exec(`reset role; select set_config('request.jwt.claim.sub','${uid ?? ""}',false); set role authenticated;`); };
const su = async () => db.exec(`reset role; select set_config('request.jwt.claim.sub','',false)`);

// ---- RLS ----
await as(sec);
const fam = (await db.query(`insert into families (name, village_city) values ('Patel Parivar','Surat') returning id, family_code`)).rows[0];
ok("secretary can create family; code auto-generated", /^F-\d{6}$/.test(fam.family_code));
const mkM = async (f, l, g, extra = "") => (await db.query(`insert into members (family_id, first_name, last_name, gender ${extra ? "," + extra.split("=")[0] : ""}) values ($1,$2,$3,$4 ${extra ? "," + extra.split("=")[1] : ""}) returning id, member_code`, [fam.id, f, l, g])).rows[0];
const grandpa = await mkM("Ramesh", "Patel", "male"), dad = await mkM("Suresh", "Patel", "male"), kid = await mkM("Amit", "Patel", "male"), mum = await mkM("Geeta", "Patel", "female");
ok("member code auto-generated and unique", /^M-\d{6}$/.test(grandpa.member_code) && grandpa.member_code !== dad.member_code);
ok("family history recorded on insert", +(await db.query(`select count(*) c from member_family_history where member_id=$1`, [dad.id])).rows[0].c === 1);

await as(tre);
ok("treasurer sees NO families", (await db.query(`select * from families`)).rows.length === 0);
ok("treasurer sees NO members", (await db.query(`select * from members`)).rows.length === 0);
await rejects("treasurer cannot insert member", `insert into members (first_name,last_name,gender) values ('x','y','male')`, /row-level security/);
await as(mem);
ok("member role sees no members", (await db.query(`select * from members`)).rows.length === 0);
await rejects("member role cannot insert family", `insert into families (name) values ('Nope')`, /row-level security/);
await as(sec);
await db.exec(`delete from members where id='${kid.id}'`); // RLS: no DELETE policy => silently deletes 0 rows
ok("delete is a silent no-op under RLS (row still exists)", (await db.query(`select 1 from members where id=$1`, [kid.id])).rows.length === 1);
ok("secretary cannot escalate own role", await db.exec(`update profiles set role='super_admin' where id='${sec}'`).then(() => false, () => true));

// ---- constraints ----
await rejects("invalid mobile rejected", `insert into members (first_name,last_name,gender,mobile) values ('a','b','male','12345')`, /check/);
await rejects("future DOB rejected", `insert into members (first_name,last_name,gender,date_of_birth) values ('a','b','male','2999-01-01')`, /check/);
await rejects("bad postal code rejected", `insert into members (first_name,last_name,gender,postal_code) values ('a','b','male','12')`, /check/);
await rejects("bad blood group rejected", `insert into members (first_name,last_name,gender,blood_group) values ('a','b','male','Z+')`, /check/);

// ---- relationships ----
const rel = (m, r, t) => `insert into relationships (member_id, related_member_id, relation_type) values ('${m}','${r}','${t}')`;
await db.exec(rel(dad.id, grandpa.id, "parent"));   // grandpa is parent of dad
await db.exec(rel(kid.id, dad.id, "parent"));        // dad is parent of kid
ok("valid parent relationships inserted", true);
await rejects("duplicate relationship rejected", rel(dad.id, grandpa.id, "parent"), /unique|duplicate/);
await rejects("reverse parent (A parent of B + B parent of A) rejected", rel(grandpa.id, dad.id, "parent"), /unique|duplicate|circular/);
await rejects("self relationship rejected", rel(dad.id, dad.id, "spouse"), /check/);
await rejects("cycle: grandchild as parent of grandparent rejected", rel(grandpa.id, kid.id, "parent"), /circular/);
await db.exec(rel(dad.id, mum.id, "spouse"));
await rejects("spouse stored twice in opposite direction rejected", rel(mum.id, dad.id, "spouse"), /unique|duplicate/);

// ---- family change history ----
const fam2 = (await db.query(`insert into families (name) values ('Shah Parivar') returning id`)).rows[0];
await db.exec(`update members set family_id='${fam2.id}' where id='${kid.id}'`);
const h = (await db.query(`select family_id, left_at from member_family_history where member_id=$1 order by joined_at`, [kid.id])).rows;
ok("moving family closes old history row and opens a new one", h.length === 2 && h[0].left_at && !h[1].left_at && h[1].family_id === fam2.id);

// ---- search + view ----
await db.exec(`update families set head_member_id='${dad.id}' where id='${fam.id}'`);
const fs = (await db.query(`select member_count, head_name from family_summary where id=$1`, [fam.id])).rows[0];
ok("family_summary counts members & resolves head", fs.member_count === 3 && fs.head_name === "Suresh Patel");
ok("members search_text matches by name", (await db.query(`select 1 from members where search_text ilike '%ramesh%'`)).rows.length === 1);
ok("members search_text matches by member code", (await db.query(`select 1 from members where search_text ilike $1`, [`%${dad.member_code.toLowerCase()}%`])).rows.length === 1);

// ---- Phase 3: meetings & attendance ----
await as(sec);
const mt = (await db.query(`insert into meetings (title, starts_at, venue) values ('Annual General Meeting', '2026-12-25T10:00:00+05:30', 'Samaj Hall') returning id, meeting_code`)).rows[0];
ok("meeting created with auto code", /^MT-\d{6}$/.test(mt.meeting_code));
await rejects("meeting ending before it starts rejected", `insert into meetings (title, starts_at, ends_at) values ('Bad times','2026-12-25T10:00:00+05:30','2026-12-25T09:00:00+05:30')`, /check/);
await rejects("meeting title too short rejected", `insert into meetings (title, starts_at) values ('ab','2026-12-25T10:00:00+05:30')`, /check/);
await db.exec(`insert into attendance (meeting_id, member_id) values ('${mt.id}','${dad.id}')`);
await rejects("duplicate attendance rejected", `insert into attendance (meeting_id, member_id) values ('${mt.id}','${dad.id}')`, /unique|duplicate/);
const n1 = (await db.query(`select public.add_family_attendees($1,$2) n`, [mt.id, fam.id])).rows[0].n;
ok("add_family_attendees adds only the missing active family members (grandpa, mum)", n1 === 2);
ok("add_family_attendees is idempotent", (await db.query(`select public.add_family_attendees($1,$2) n`, [mt.id, fam.id])).rows[0].n === 0);
const n2 = (await db.query(`select public.add_all_active_attendees($1) n`, [mt.id])).rows[0].n;
ok("add_all_active_attendees adds remaining active members without duplicates", n2 === 1);
ok("roster has 4 unique members", +(await db.query(`select count(*) c from attendance where meeting_id=$1`, [mt.id])).rows[0].c === 4);
const n3 = (await db.query(`select public.bulk_set_attendance($1,'invited','present') n`, [mt.id])).rows[0].n;
ok("bulk_set_attendance updated all 4 invited rows", n3 === 4);
const sum = (await db.query(`select total_count, present_count, invited_count from meeting_summary where id=$1`, [mt.id])).rows[0];
ok("meeting_summary counts correct", sum.total_count === 4 && sum.present_count === 4 && sum.invited_count === 0);
await db.exec(`update attendance set status='absent' where meeting_id='${mt.id}' and member_id='${kid.id}'`);
ok("roster search matches member name", (await db.query(`select 1 from meeting_roster where meeting_id=$1 and search_text ilike '%geeta%'`, [mt.id])).rows.length === 1);
ok("roster search matches FAMILY name", (await db.query(`select 1 from meeting_roster where meeting_id=$1 and search_text ilike '%patel parivar%'`, [mt.id])).rows.length === 3);
ok("member meeting history view", (await db.query(`select title, status from member_meeting_history where member_id=$1`, [kid.id])).rows[0]?.status === "absent");
await db.exec(`delete from attendance where meeting_id='${mt.id}' and member_id='${kid.id}'`);
ok("attendee can be removed", +(await db.query(`select count(*) c from attendance where meeting_id=$1`, [mt.id])).rows[0].c === 3);
await db.exec(`update meetings set archived_at=now() where id='${mt.id}'`);
await rejects("bulk helpers refuse archived meetings", `select public.bulk_set_attendance('${mt.id}','present','absent')`, /archived|not found/);
await as(tre);
ok("treasurer sees no meetings", (await db.query(`select * from meetings`)).rows.length === 0);
ok("treasurer sees no attendance", (await db.query(`select * from attendance`)).rows.length === 0);
await rejects("treasurer cannot create meeting", `insert into meetings (title, starts_at) values ('Sneaky','2026-12-25T10:00:00+05:30')`, /row-level security/);
await as(mem);
await rejects("member role cannot mark attendance", `insert into attendance (meeting_id, member_id) values ('${mt.id}','${dad.id}')`, /row-level security/);
await as(sec);
await db.exec(`delete from meetings where id='${mt.id}'`);   // no DELETE policy -> 0 rows
ok("meetings cannot be deleted (archive only)", (await db.query(`select 1 from meetings where id=$1`, [mt.id])).rows.length === 1);


// ---- Phase 4: accounts & unified ledger ----
await as(tre);
const TODAY = (await db.query(`select to_char(public.today_ist(),'YYYY-MM-DD') d`)).rows[0].d;
const q1 = async (sql, params) => (await db.query(sql, params)).rows[0];
const catId = async (kind, name) => (await q1(`select id from transaction_categories where kind=$1 and name=$2`, [kind, name])).id;
const cDon = await catId("income", "Donations"), cMeet = await catId("income", "Meeting contributions"), cFood = await catId("expense", "Food"), cHall = await catId("expense", "Hall rent");
const cash = await q1(`insert into accounts (name, type, opening_balance) values ('Cash in hand','cash',10000) returning id, account_code`);
const bank = await q1(`insert into accounts (name, type, bank_name, account_last4, opening_balance) values ('SBI Main','bank','SBI','1234',50000) returning id`);
ok("accounts created with auto code", /^AC-\d{4}$/.test(cash.account_code));
await rejects("bank account without bank name rejected", `insert into accounts (name, type) values ('NoBank','bank')`, /check/);
await rejects("full account number cannot be stored (last 4 digits only)", `insert into accounts (name,type,bank_name,account_last4) values ('Bad','bank','X','12345678')`, /check/);
await rejects("duplicate account name rejected (case-insensitive)", `insert into accounts (name, type) values ('cash IN hand','cash')`, /unique|duplicate/);
await rejects("negative opening balance rejected", `insert into accounts (name, type, opening_balance) values ('Neg','cash',-5)`, /check/);
const bal = async (id) => +(await q1(`select balance from account_balances where account_id=$1`, [id])).balance;
ok("opening balances", (await bal(cash.id)) === 10000 && (await bal(bank.id)) === 50000);

const tx = async (o) => {
  const f = { txn_date: TODAY, payment_method: "cash", ...o };
  const keys = Object.keys(f); const vals = keys.map((k) => f[k]);
  return q1(`insert into transactions (${keys.join(",")}) values (${keys.map((_, i) => "$" + (i + 1)).join(",")}) returning id, txn_code, receipt_no, approval_status, status`, vals);
};
// income (cash)
const inc1 = await tx({ type: "income", amount: 5000, account_id: cash.id, category_id: cDon, payer_name: "Ramesh Shah" });
ok("cash income increases cash balance", (await bal(cash.id)) === 15000);
ok("income gets a receipt number; txn code assigned", /^RC-\d{6}$/.test(inc1.receipt_no) && /^TX-\d{7}$/.test(inc1.txn_code));
// cheque income
const chq = await tx({ type: "income", amount: 2000, account_id: bank.id, category_id: cDon, payer_name: "Cheque Payer", payment_method: "cheque", cheque_number: "123456", cheque_date: TODAY });
ok("PENDING cheque does NOT change the balance", (await bal(bank.id)) === 50000);
ok("pending cheque is tracked separately", +(await q1(`select pending_in from account_balances where account_id=$1`, [bank.id])).pending_in === 2000);
await rejects("same cheque cannot be entered twice", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name,payment_method,cheque_number,cheque_date) values ('income',public.today_ist(),2000,'${bank.id}','${cDon}','Dup','cheque','123456',public.today_ist())`, /unique|duplicate/);
await db.exec(`update transactions set cheque_status='cleared' where id='${chq.id}'`);
ok("CLEARED cheque now counts", (await bal(bank.id)) === 52000);
await rejects("cleared cheque status cannot change again", `update transactions set cheque_status='bounced' where id='${chq.id}'`, /pending cheque/);
const chq2 = await tx({ type: "income", amount: 700, account_id: bank.id, category_id: cDon, payer_name: "Bouncer", payment_method: "cheque", cheque_number: "999001", cheque_date: TODAY });
await db.exec(`update transactions set cheque_status='bounced' where id='${chq2.id}'`);
ok("BOUNCED cheque never counts", (await bal(bank.id)) === 52000);
// expense via bank transfer + approval not needed
const ex1 = await tx({ type: "expense", amount: 3000, account_id: bank.id, category_id: cFood, payee_name: "Caterer", payment_method: "bank_transfer", reference_number: "UTR0001" });
ok("expense decreases balance", (await bal(bank.id)) === 49000);
await rejects("same bank reference on same account rejected", `insert into transactions (type,txn_date,amount,account_id,category_id,payee_name,payment_method,reference_number) values ('expense',public.today_ist(),10,'${bank.id}','${cFood}','x','upi','utr0001')`, /unique|duplicate/);
const idem = "11111111-1111-1111-1111-111111111111";
await tx({ type: "income", amount: 100, account_id: cash.id, category_id: cDon, payer_name: "Idem", idempotency_key: idem });
await rejects("double-submit with same idempotency key rejected", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name,idempotency_key) values ('income',public.today_ist(),100,'${cash.id}','${cDon}','Idem','${idem}')`, /unique|duplicate/);
ok("cash balance after small income", (await bal(cash.id)) === 15100);

// transfers are NOT income/expense
const before = await q1(`select * from finance_summary(null,null)`);
const tr = await tx({ type: "transfer", amount: 4000, account_id: cash.id, to_account_id: bank.id });
const after = await q1(`select * from finance_summary(null,null)`);
ok("transfer moves money between accounts (cash -4000, bank +4000)", (await bal(cash.id)) === 11100 && (await bal(bank.id)) === 53000);
ok("transfer is NOT counted as income or expense", +before.income === +after.income && +before.expense === +after.expense);
ok("total money unchanged by transfer", (await bal(cash.id)) + (await bal(bank.id)) === 64100);
await rejects("transfer to same account rejected", `insert into transactions (type,txn_date,amount,account_id,to_account_id) values ('transfer',public.today_ist(),1,'${cash.id}','${cash.id}')`, /check/);
await rejects("transfer cannot carry a category", `insert into transactions (type,txn_date,amount,account_id,to_account_id,category_id) values ('transfer',public.today_ist(),1,'${cash.id}','${bank.id}','${cDon}')`, /check/);
await rejects("transfer cannot be a cheque", `insert into transactions (type,txn_date,amount,account_id,to_account_id,payment_method,cheque_number,cheque_date) values ('transfer',public.today_ist(),1,'${bank.id}','${cash.id}','cheque','55555',public.today_ist())`, /cheque/);

// overdraft / validation
await rejects("expense larger than balance rejected (no negative balances)", `insert into transactions (type,txn_date,amount,account_id,category_id,payee_name) values ('expense',public.today_ist(),1000000,'${cash.id}','${cHall}','Big')`, /Insufficient/);
await rejects("transfer larger than source balance rejected", `insert into transactions (type,txn_date,amount,account_id,to_account_id) values ('transfer',public.today_ist(),999999,'${cash.id}','${bank.id}')`, /Insufficient/);
await rejects("cash payment on a bank account rejected", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name,payment_method) values ('income',public.today_ist(),10,'${bank.id}','${cDon}','x','cash')`, /cash account/);
await rejects("cheque on a cash account rejected", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name,payment_method,cheque_number,cheque_date) values ('income',public.today_ist(),10,'${cash.id}','${cDon}','x','cheque','777',public.today_ist())`, /bank account/);
await rejects("income with an EXPENSE category rejected", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name) values ('income',public.today_ist(),10,'${cash.id}','${cFood}','x')`, /Category/);
await rejects("income without category rejected", `insert into transactions (type,txn_date,amount,account_id,payer_name) values ('income',public.today_ist(),10,'${cash.id}','x')`, /check|Category/);
await rejects("zero amount rejected", `insert into transactions (type,txn_date,amount,account_id,category_id) values ('income',public.today_ist(),0,'${cash.id}','${cDon}')`, /check/);
await rejects("future-dated transaction rejected", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name) values ('income',public.today_ist()+1,10,'${cash.id}','${cDon}','x')`, /Future/);
await rejects("transaction before account opening date rejected", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name) values ('income',public.today_ist()-1,10,'${cash.id}','${cDon}','x')`, /opening date/);
await rejects("cheque without number/date rejected", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name,payment_method) values ('income',public.today_ist(),10,'${bank.id}','${cDon}','x','cheque')`, /check/);
await rejects("cheque fields on non-cheque rejected", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name,payment_method,cheque_number,cheque_date,cheque_status) values ('income',public.today_ist(),10,'${cash.id}','${cDon}','x','cash','1',public.today_ist(),'pending')`, /check/);
{
  const forged = await q1(`insert into transactions (type,txn_date,amount,account_id,category_id,payer_name,status,cancelled_at,cancel_reason,approval_status) values ('income',public.today_ist(),10,'${cash.id}','${cDon}','Forger','cancelled',now(),'sneaky','approved') returning id, status, cancelled_at, approval_status`);
  ok("forged status/approval on insert is neutralised (forced to posted, not_required)", forged.status === "posted" && forged.cancelled_at === null && forged.approval_status === "not_required");
  await db.exec(`update transactions set status='cancelled', cancel_reason='test cleanup' where id='${forged.id}'`);
  ok("cleanup of forged row leaves balance unchanged", (await bal(cash.id)) === 11100);
}

// immutability & cancellation
await rejects("amount of a posted transaction cannot be edited", `update transactions set amount=1 where id='${inc1.id}'`, /cannot be changed/);
await rejects("account of a posted transaction cannot be edited", `update transactions set account_id='${bank.id}' where id='${inc1.id}'`, /cannot be changed/);
await rejects("date of a posted transaction cannot be edited", `update transactions set txn_date = public.today_ist() - 1 where id='${inc1.id}'`, /cannot be changed/);
await db.exec(`update transactions set notes='Checked by treasurer', payer_name='Ramesh R. Shah' where id='${inc1.id}'`);
ok("descriptive fields (notes, payer name) may be edited", (await q1(`select notes from transactions where id=$1`, [inc1.id])).notes === "Checked by treasurer");
await rejects("cancellation needs a reason", `update transactions set status='cancelled' where id='${inc1.id}'`, /check|reason/);
await db.exec(`update transactions set status='cancelled', cancel_reason='Entered twice by mistake' where id='${inc1.id}'`);
const c1 = await q1(`select status, cancelled_by, cancelled_at from transactions where id=$1`, [inc1.id]);
ok("cancelled: status, who and when recorded; row still exists", c1.status === "cancelled" && c1.cancelled_by === tre && !!c1.cancelled_at);
ok("cancellation reverses the balance (cash 11100 -> 6100)", (await bal(cash.id)) === 6100);
await rejects("a cancelled transaction cannot be modified", `update transactions set notes='again' where id='${inc1.id}'`, /Cancelled/);
{
  const S1 = await q1(`insert into accounts (name,type,opening_balance) values ('Scratch cash','cash',0) returning id`);
  const S2 = await q1(`insert into accounts (name,type,bank_name,opening_balance) values ('Scratch bank','bank','HDFC',0) returning id`);
  const i5 = await tx({ type: "income", amount: 5000, account_id: S1.id, category_id: cDon, payer_name: "Scratch" });
  const t3 = await tx({ type: "transfer", amount: 3000, account_id: S1.id, to_account_id: S2.id });
  ok("scratch: transfer applied (S1 2000, S2 3000)", (await bal(S1.id)) === 2000 && (await bal(S2.id)) === 3000);
  await db.exec(`update transactions set status='cancelled', cancel_reason='Wrong account' where id='${t3.id}'`);
  ok("cancelling a transfer restores BOTH accounts (S1 5000, S2 0)", (await bal(S1.id)) === 5000 && (await bal(S2.id)) === 0);
  const t4 = await tx({ type: "transfer", amount: 3000, account_id: S1.id, to_account_id: S2.id });
  await tx({ type: "expense", amount: 3000, account_id: S2.id, category_id: cFood, payee_name: "Spent it", payment_method: "bank_transfer", reference_number: "SCR-1" });
  await rejects("cancelling a transfer whose funds were already spent is blocked", `update transactions set status='cancelled', cancel_reason='too late' where id='${t4.id}'`, /Insufficient/);
  await rejects("cancelling income that funded later spending is blocked", `update transactions set status='cancelled', cancel_reason='too late' where id='${i5.id}'`, /Insufficient/);
  ok("blocked cancellations left everything intact", (await bal(S1.id)) === 2000 && (await bal(S2.id)) === 0);
}
await db.exec(`delete from transactions where id='${ex1.id}'`);
ok("transactions cannot be deleted (no DELETE policy)", (await q1(`select 1 x from transactions where id=$1`, [ex1.id])) !== undefined);

// approval workflow
await as(admin);
await db.exec(`update app_settings set expense_approval_threshold = 10000`);
await as(tre);
const big = await tx({ type: "expense", amount: 12000, account_id: bank.id, category_id: cHall, payee_name: "Hall Owner", payment_method: "bank_transfer", reference_number: "UTR-BIG" });
ok("large expense by treasurer is created PENDING approval", big.approval_status === "pending");
ok("pending-approval expense does not touch the balance", (await bal(bank.id)) === 53000);
await rejects("treasurer cannot approve an expense", `update transactions set approval_status='approved' where id='${big.id}'`, /Super Admin/);
await as(admin);
await db.exec(`update transactions set approval_status='approved' where id='${big.id}'`);
ok("approved expense now reduces the balance", (await bal(bank.id)) === 41000);
const ap = await q1(`select approved_by from transactions where id=$1`, [big.id]);
ok("approver recorded", ap.approved_by === admin);
const adminBig = await tx({ type: "expense", amount: 11000, account_id: bank.id, category_id: cHall, payee_name: "Admin vendor", payment_method: "bank_transfer", reference_number: "UTR-ADM" });
ok("expense created by Super Admin is auto-approved", adminBig.approval_status === "approved");
await as(tre);
const small = await tx({ type: "expense", amount: 500, account_id: cash.id, category_id: cFood, payee_name: "Tea stall" });
ok("below-threshold expense needs no approval", small.approval_status === "not_required");

// adjustments
await rejects("treasurer cannot post an adjustment", `insert into transactions (type,txn_date,amount,account_id,adjustment_sign,notes) values ('adjustment',public.today_ist(),100,'${cash.id}',1,'bank charges reconcile')`, /Super Admin/);
await as(admin);
await rejects("adjustment without a reason rejected", `insert into transactions (type,txn_date,amount,account_id,adjustment_sign) values ('adjustment',public.today_ist(),100,'${cash.id}',-1)`, /reason|check/);
const cashBefore = await bal(cash.id);
const sumBefore = await q1(`select * from finance_summary(null,null)`);
await tx({ type: "adjustment", amount: 100, account_id: cash.id, adjustment_sign: -1, notes: "Cash count shortfall found at reconciliation" });
ok("negative adjustment lowers the balance by exactly the amount", (await bal(cash.id)) === cashBefore - 100);
const sumAfter = await q1(`select * from finance_summary(null,null)`);
ok("adjustment is neither income nor expense", +sumBefore.income === +sumAfter.income && +sumBefore.expense === +sumAfter.expense);

// meeting link, statement, as-of
const mtg = (await db.query(`insert into meetings (title, starts_at) values ('Diwali Snehmilan','2026-11-01T10:00:00+05:30') returning id`)).rows[0];
await as(tre);
await tx({ type: "income", amount: 1500, account_id: cash.id, category_id: cMeet, payer_name: "Mehta", meeting_id: mtg.id });
await tx({ type: "expense", amount: 400, account_id: cash.id, category_id: cFood, payee_name: "Snacks", meeting_id: mtg.id });
const mf = await q1(`select income_total, expense_total, txn_count from meeting_finance where meeting_id=$1`, [mtg.id]);
ok("meeting-wise income/expense derived from the ONE ledger (no duplicate rows)", +mf.income_total === 1500 && +mf.expense_total === 400 && mf.txn_count === 2);
const stmt = await db.query(`select running_balance from account_statement where account_id=$1 order by txn_date, created_at, txn_id`, [cash.id]);
ok("statement running balance ends at the account balance", +stmt.rows.at(-1).running_balance === (await bal(cash.id)));
ok("balance as-of a past date = opening balance", +(await q1(`select public.account_balance_asof($1, public.today_ist() - 30) b`, [cash.id])).b === 10000);
ok("balance as-of today = current balance", +(await q1(`select public.account_balance_asof($1, public.today_ist()) b`, [cash.id])).b === (await bal(cash.id)));
const lt = await q1(`select * from txn_list_total('income', null, null, null, $1, null, null, null)`, [cash.id]);
ok("list total only sums effective, non-cancelled income", +lt.total === 100 + 1500);
ok("meeting-linked contributions listed by search", +(await q1(`select count(*) c from transaction_list where search_text like '%mehta%'`)).c === 1);

// accounts guards
await rejects("opening balance cannot change once transactions exist", `update accounts set opening_balance=1 where id='${cash.id}'`, /Opening balance/);
await rejects("account with a non-zero balance cannot be archived", `update accounts set archived_at=now() where id='${cash.id}'`, /zero balance/);
const empty = await q1(`insert into accounts (name,type,opening_balance) values ('Spare cash','cash',0) returning id`);
await db.exec(`update accounts set archived_at=now() where id='${empty.id}'`);
ok("empty account can be archived (and becomes inactive)", (await q1(`select is_active from accounts where id=$1`, [empty.id])).is_active === false);
await rejects("posting to an archived account rejected", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name) values ('income',public.today_ist(),10,'${empty.id}','${cDon}','x')`, /not active/);
// reconciliation record
await db.exec(`insert into reconciliations (account_id, as_of_date, statement_balance, system_balance) values ('${bank.id}', public.today_ist(), 40000, 41000)`);
ok("reconciliation stores the difference", +(await q1(`select difference from reconciliations where account_id=$1`, [bank.id])).difference === -1000);

// access control
ok("treasurer CANNOT read private member table", (await db.query(`select * from members`)).rows.length === 0);
ok("treasurer CAN read the limited member directory (for payer selection)", (await db.query(`select member_name from member_directory`)).rows.length >= 3);
ok("directory exposes no phone/address/DOB", !Object.keys((await db.query(`select * from member_directory limit 1`)).fields.reduce((o, f) => ({ ...o, [f.name]: 1 }), {})).some((c) => ["mobile", "date_of_birth", "current_address", "email"].includes(c)));
ok("staff_directory shows names only (traceability for entries made by others)", (await db.query(`select * from staff_directory`)).rows.length >= 3 && !("email" in (await db.query(`select * from staff_directory limit 1`)).rows[0]));
await as(sec);
ok("secretary sees NO accounts", (await db.query(`select * from accounts`)).rows.length === 0);
ok("secretary sees NO transactions", (await db.query(`select * from transactions`)).rows.length === 0);
ok("secretary sees NO transaction list/balances via views", (await db.query(`select * from account_balances`)).rows.length === 0 && (await db.query(`select * from transaction_list`)).rows.length === 0);
await rejects("secretary cannot post a transaction", `insert into transactions (type,txn_date,amount,account_id,category_id,payer_name) values ('income',public.today_ist(),10,'${cash.id}','${cDon}','x')`, /row-level security|not active/);
await as(mem);
ok("member role sees nothing financial", (await db.query(`select * from transactions`)).rows.length === 0 && (await db.query(`select * from member_directory`)).rows.length === 0);
await su();

await su();
ok("exactly one app_settings row enforced", await db.exec(`insert into app_settings (id) values (false)`).then(() => false, () => true));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
