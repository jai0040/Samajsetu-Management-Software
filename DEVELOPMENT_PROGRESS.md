# SamajSetu – Development Progress

## Phase 1 – Foundation  ✅ (code complete; live-auth test pending your Supabase keys)
- [x] Next.js 15 + TypeScript + Tailwind initialized
- [x] Design system (tokens, Button, Input, Card, Badge, StatCard, EmptyState), Noto Sans Gujarati + Inter self-hosted
- [x] Gujarati (default) / English switcher, centralized dictionaries, localized validation
- [x] Login via Supabase Auth (server action, generic error, inactive-account block, login history)
- [x] Middleware session validation; no public signup route
- [x] Roles + permission matrix; server guards (`requireRole`); DB helper functions + RLS on profiles
- [x] Responsive shell: desktop sidebar, mobile drawer, header with language switcher / profile / logout
- [x] Dashboard with honest data (real counts when tables exist, "Not available" otherwise)
- [x] Migration 0001: profiles, login_history, app_settings, RLS, triggers
- [x] Unit tests (permissions, translation parity), production build, HTTP smoke tests
- [ ] Verify login/role flow against a real Supabase project (needs your keys)
- [ ] Header global search (disabled until Phase 2)
- [ ] User management UI/creation (needs service-role server action) – scheduled with Phase 1 follow-up / before Phase 5

## Phase 2 – Families, Members, Relationships, Family tree  ✅ (code complete; UI flows need live-Supabase verification)
- [x] Migration 0002: families, members, relationships, documents, member_family_history, family_summary view, private `member-files` bucket, RLS (Super Admin + Secretary only, no DELETE policies)
- [x] DB integrity: auto member/family codes, CHECKs (mobile, DOB, postal, blood group), trigram search column, unique relationship pair index, parent-cycle trigger, family-history trigger
- [x] Families: list (search, village filter, sort, pagination, archived toggle), create, edit, profile, archive/restore (blocked while active members exist), head selection, photo
- [x] Members: full profile form (all required fields), list with search by name/ID/phone/village/family, filters (status, gender, village, family), sort, pagination, detail page, archive/restore, photo
- [x] Relationships: father/mother/son/daughter/spouse/brother/sister/other; canonical storage, gender checks, duplicate + cycle prevention; server-backed member picker
- [x] Visual multi-generation family tree (+ one hop outside the family, unlinked members listed)
- [x] Documents: private upload (≤5 MB, magic-byte validated JPG/PNG/WebP/PDF), signed-URL access, delete
- [x] Family relationship history per member
- [x] Header search now works (members)
- [x] Tests: 18 unit tests, 26 database-level tests (real Postgres engine), build, route-guard smoke tests
- [ ] Visual check of tree layout / forms in a real browser (no browser in build sandbox)
- [ ] Treasurer read access to a minimal member list (needed for "payer" in Phase 4 – will add a column-limited view)
- [ ] Member "meeting history" and "contribution history" panels are labelled placeholders until Phases 3 and 4
- [ ] Audit log entries for people edits (Phase 5; created_by/updated_by are stored now)
- [ ] Bulk import of existing member lists (CSV) – not in scope yet; recommended before go-live with thousands of records

## Phase 3 – Meetings & Attendance  ✅ (code complete; UI flows need live-Supabase verification)
- [x] Migration 0003: meetings, attendance (unique per meeting+member), views (meeting_summary, meeting_roster, member_meeting_history), atomic bulk helpers, RLS (Super Admin + Secretary; meetings never deleted)
- [x] Meetings: create, edit, view, archive/restore, status (scheduled/completed/cancelled), agenda, decisions, venue; times handled in IST
- [x] Meeting list: search, status / upcoming-past / date-range filters, sorting, pagination, archived toggle
- [x] Attendance: add member (server-backed picker), add whole family, add all active members, per-member Present/Absent/Excused, bulk "mark invited as present/absent", remove attendee (with confirmation), roster search (member OR family name) + status filter + pagination
- [x] Summary counts and attendance rate per meeting
- [x] Member-wise meeting history (member page); dashboard now shows real meeting counts and upcoming meetings
- [x] Tests: 24 unit, 46 database-level, build, route guards
- [ ] **Meeting contributions / expenses are deliberately NOT built here**: they are ledger transactions (Phase 4) linked via meetings.id, so no duplicate money tables exist. The meeting page shows a labelled placeholder.
- [ ] Meeting-wise PDF/Excel report (Phase 5)
- [ ] Browser/visual verification and live-Supabase verification (needs your project)
- [ ] Audit log entries for meeting/attendance edits (Phase 5; created_by/updated_by/marked_by stored now)

## Phase 4 – Ledger, Income, Expenses, Accounts, Cheques, Receipts  ✅ (code complete; UI flows need live-Supabase verification)
- [x] Migration 0004: accounts, categories (13 seeded, EN+GU), unified `transactions` ledger (income/expense/transfer/adjustment), attachments, reconciliations, private `finance-files` bucket, RLS (Super Admin + Treasurer only, no DELETE policies)
- [x] Balances are DERIVED from the ledger (views), never stored; transfers net to zero and are never income/expense
- [x] Effective-money rule: pending/bounced cheques, expenses awaiting approval and cancelled entries do not move balances
- [x] Append-only: financial fields immutable after posting; cancel with reason (who/when/why stored); cheque status only from pending; approval only by Super Admin
- [x] Guards: no negative balances (incl. cancelling spent income), no future dates (IST), no date before account opening, cash/bank method must match account type, categories must match type
- [x] Duplicate protection: idempotency key (double-submit), bank reference per account, cheque number+date+amount
- [x] Meeting link via meetings.id on the ledger (no parallel money tables); meeting-wise totals derived (meeting_finance)
- [x] Accounts: list/balances, create/edit/archive, statement with running balance, cash deposit/withdrawal/bank transfers, cheque tracker, reconciliation (+ optional Super-Admin adjustment)
- [x] Income & expense: list (search, date/category/account/method/state filters, totals), create, detail, attachments, printable receipt (receipt numbers, cancelled watermark)
- [x] Treasurer reads members/meetings only through limited directory views (no phone/address/DOB)
- [x] Dashboard: real income/expense (month/year/all), balance, recent transactions; member contribution history; meeting finance panel
- [x] Tests: 29 unit, 128 database-level, build, route guards, secret scan
- [ ] Expense approval threshold has no settings screen yet: set with SQL (see README) until Settings (Phase 5)
- [ ] Category management screen (Settings, Phase 5); categories are seeded and Super Admin can already write them in the DB
- [ ] Receipt is browser-print (Print/Save as PDF); formatted PDF/Excel exports are Phase 5
- [ ] Financial audit log (previous/new values) – Phase 5 (cancellations/approvals/cheque changes already store who/when on the row)
- [ ] Browser/visual and live-Supabase verification (needs your project)

## Phase 5 – Reports, PDF/Excel, Audit logs, Backup/Restore  ⏳
## Phase 6 – Testing, responsive polish, performance, deployment  ⏳
