# XERV Finance

Finance web app for **PT Elang Senang Sejahtera (XERV)** — invoices, AR, bank reconcile, double-entry journals, and reports. Backed by Supabase Postgres.

Production: https://xrvfinanceapp.vercel.app

## Stack

- Next.js 15 (App Router) + TypeScript
- Tailwind CSS + local UI components
- Supabase Auth + Postgres
- Drizzle ORM

## Setup

1. Copy env template and fill secrets:

```bash
cp .env.example .env.local
```

Required variables:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`
- `SUPABASE_JWKS_URL`
- `NEXT_PUBLIC_SUPABASE_URL` (same as `SUPABASE_URL`)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (same as publishable key, for browser/`@supabase/ssr`)
- `DATABASE_URL` (pooler)
- `DIRECT_URL` (direct DB, for migrations)
- `AGENT_API_KEY` (Bearer token for agent API + MCP; generate with `openssl rand -hex 32`)

2. Install and push schema:

```bash
npm install
cp .env.local .env   # drizzle-kit reads .env
npm run db:push
npm run db:seed
```

3. Create login users — either in Supabase Dashboard → Authentication → Users, or from the app at **Settings → User management** (`/dashboard/settings/users`), or via CLI:

```bash
npm run db:seed-user -- email@example.com 'your-password'
```

4. Run the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Health check: `/api/health`.

## Excel migration

Keep `0. INVOICE - PT ELANG SENANG SEJAHTERA.xlsx` in the project root, then:

```bash
npm run db:import
```

Imports COA, Detail (customers/invoices/payments), and JURNAL vouchers. Prints verification totals vs the spreadsheet.

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Local development |
| `npm run db:push` | Push Drizzle schema to Supabase |
| `npm run db:seed` | Seed core COA + Kas/BCA/BTN |
| `npm run db:seed-user` | Create login user (email + password) |
| `npm run db:import` | Migrate Excel workbook |
| `npm run build` | Production build |

## App areas

- `/dashboard` — AR overview
- `/dashboard/customers` — customer master
- `/dashboard/invoices` — invoices + payments
- `/dashboard/bank` — mutasi import + match
- `/dashboard/journals` — manual journals
- `/dashboard/reports` — TB, P&L, project P&L
- `/dashboard/export` — invoices CSV

## Claude agent API

Claude talks to this app through a Bearer-authenticated remote MCP server (`xerv-finance` v2). It never receives `DATABASE_URL` or Supabase secrets, only `AGENT_API_KEY`. Claude can read reports and **propose** changes; it cannot post journals. Every proposal is approved by a user at `/dashboard/review`. Writes are recorded under `CLAUDE_ACTOR_ID` (`lib/system-actor.ts`) and respect `app_settings.locked_through`.

### 1. Generate and set the key

```bash
openssl rand -hex 32
```

Put the value in:

- `.env.local` as `AGENT_API_KEY=...`
- Vercel → Project → Settings → Environment Variables → `AGENT_API_KEY` (Secret, all environments)

Redeploy Vercel after adding the env var. Without the key the endpoint returns 500; a wrong key returns 401.

### 2. Endpoint and tools

`/api/mcp` (streamable HTTP) with `Authorization: Bearer $AGENT_API_KEY`. The old `/api/agent/*` REST routes were removed.

- Read: `get_summary`, `get_trial_balance`, `get_profit_and_loss`, `get_balance_sheet`, `get_ar_aging`, `get_cashflow`, `get_general_ledger`, `search_transactions`, `list_invoices`, `get_context`
- Write (proposals only): `import_statement`, `list_unmatched`, `propose_categorizations`, `propose_journal`, `propose_rule`, `list_proposals`

Apply `db/migrations/2026-12-14-review-proposals.sql` before deploying (adds `journal_proposals` and the `bank_rules.status` column).

### 3. Smoke test

```bash
curl -X POST https://xrvfinanceapp.vercel.app/api/mcp \
  -H "Authorization: Bearer $AGENT_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

### 4. Check a statement file offline

```bash
npm run stmt:dryrun -- path/to/statement.csv path/to/statement.xlsx
```

Prints only format, row count, totals, opening/closing, balance check and parse error count per file. No descriptions, no database.

## Security notes

- Never commit `.env.local` or service role keys.
- Rotate keys if they were shared outside a secure channel.
- Do not put `AGENT_API_KEY` in `NEXT_PUBLIC_*` variables.
