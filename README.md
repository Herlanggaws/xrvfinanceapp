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

Claude talks to this app through a Bearer-authenticated HTTP API and a remote MCP server. It never receives `DATABASE_URL` or Supabase secrets—only `AGENT_API_KEY`. Writes made through these routes are recorded under `CLAUDE_ACTOR_ID` (`lib/system-actor.ts`).

### 1. Generate and set the key

```bash
openssl rand -hex 32
```

Put the value in:

- `.env.local` as `AGENT_API_KEY=...`
- Vercel → Project → Settings → Environment Variables → `AGENT_API_KEY` (Secret, all environments)

Redeploy Vercel after adding the env var. Without the key, every agent endpoint returns 500; a wrong key returns 401.

### 2. Endpoints

All requests need `Authorization: Bearer $AGENT_API_KEY`.

- `/api/mcp` — MCP server (streamable HTTP)
- `/api/agent/customers`
- `/api/agent/invoices`, `/api/agent/invoices/[id]`
- `/api/agent/bank`
- `/api/agent/journals`
- `/api/agent/reports`, `/api/agent/reports/dashboard`
- `/api/agent/export/invoices`

### 3. Smoke test

```bash
curl -H "Authorization: Bearer $AGENT_API_KEY" \
  https://xrvfinanceapp.vercel.app/api/agent/reports/dashboard
```

## Security notes

- Never commit `.env.local` or service role keys.
- Rotate keys if they were shared outside a secure channel.
- Do not put `AGENT_API_KEY` in `NEXT_PUBLIC_*` variables.
