# SamajSetu (સમાજસેતુ)

Single-Samaj management system: families, members, meetings and finances.
Stack: Next.js 15 (App Router) · TypeScript · Tailwind CSS · Supabase (Postgres, Auth, Storage).
Free-tier friendly: Supabase Free + Vercel Hobby (or any Node host). Only a domain may cost money.

## 1. Prerequisites
Node.js 20+ and a free Supabase project (https://supabase.com).

## 2. Configure
```bash
cp .env.example .env.local   # then fill in values from Supabase → Project Settings → API
npm install
```
| Variable | Where used | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | public, protected by RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | **never** expose; needed from the Users module onward |

## 3. Database
Apply migrations in `supabase/migrations/` in filename order, either
- Supabase Dashboard → SQL Editor → paste & run each file, or
- Supabase CLI: `npx supabase link --project-ref <ref> && npx supabase db push`.

In Supabase → Authentication → Providers → Email: **disable "Allow new users to sign up"** (no public registration).

## 4. Create the first Super Admin (one-time)
1. Supabase → Authentication → Users → **Add user** (email + password, auto-confirm).
2. SQL Editor:
   ```sql
   update public.profiles set role = 'super_admin', full_name = 'Your Name' where lower(email) = lower('you@example.com');
   ```
   (A profile row is created automatically by a trigger with the least-privileged `member` role, which has no staff access.)

## Finance setup notes
- Apply migrations 0001–0004 in order. Then create your cash/bank accounts in the app (Accounts → Add account) with their opening balances.
- Optional expense approval: expenses at or above a threshold wait for Super Admin approval. Enable in the SQL editor:
  `update public.app_settings set expense_approval_threshold = 10000;`  (use `null` to disable)
- Receipt number prefix / footer: `update public.app_settings set receipt_prefix = 'SS', receipt_footer = 'Thank you for your contribution';`
- Rules to know: posted entries cannot be edited (cancel + re-enter); accounts cannot go below zero; cheques count toward the balance only when marked Cleared.

## 5. Run
```bash
npm run dev          # http://localhost:3000
npm run typecheck && npm test && npm run test:db && npm run build
```

## Architecture
```
src/app/(auth)/login        public sign-in page
src/app/(app)/…             protected area (layout enforces session + active profile)
src/components/ui|layout    design system + app shell
src/features/<module>       module-specific actions, queries, components
src/lib/supabase            server & middleware clients   src/lib/i18n   locale helpers
src/lib/permissions.ts      role → route matrix (UI + server guards)
src/locales/{gu,en}.ts      ALL UI strings (a test enforces key parity)
src/validation              Zod schema factories (localized messages)
supabase/migrations         versioned SQL (RLS, triggers, constraints)
```
**Security model:** middleware validates the JWT via `auth.getUser()`; every protected page calls `requireRole()` server-side;
Postgres RLS + `has_role()` enforces access at the database; role/`is_active` changes are blocked at DB level for non-admins;
secrets never reach the browser; security headers are set in `next.config.mjs`.

## Tests
- `npm test` – unit tests (permissions, i18n parity, relationship logic, tree builder, file sniffing, search sanitising)
- `npm run test:db` – applies every migration to an in-memory Postgres (PGlite) and verifies RLS, constraints, triggers and the unique/cycle rules

## Known limitations
- Brute-force protection relies on Supabase Auth's built-in rate limits (configurable in the dashboard).
- Photos/documents use Supabase Storage (1 GB on the free plan); files are capped at 5 MB.
- Free Supabase projects pause after ~1 week of inactivity and have limited backups — see the backup plan in Phase 5.
