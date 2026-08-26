# XERV Finance

Finance web app for **PT Elang Senang Sejahtera (XERV)** — invoices, AR, bank reconcile, double-entry journals, and reports. Backed by Supabase Postgres.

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

2. Install and push schema:

```bash
npm install
cp .env.local .env   # drizzle-kit reads .env
npm run db:push
npm run db:seed
```

3. Create a login user in Supabase Dashboard → Authentication → Users (email/password).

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

## Security notes

- Never commit `.env.local` or service role keys.
- Rotate keys if they were shared outside a secure channel.
