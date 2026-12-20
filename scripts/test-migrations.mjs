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

await su();
ok("exactly one app_settings row enforced", await db.exec(`insert into app_settings (id) values (false)`).then(() => false, () => true));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
