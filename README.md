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
- `HERMES_API_KEY` (Bearer token for agent API + MCP; generate with `openssl rand -hex 32`)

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

## Hermes Agent (MCP)

Hermes connects over a remote MCP server on this app. It never receives `DATABASE_URL` or Supabase secrets—only `HERMES_API_KEY`.

### 1. Generate and set the key

```bash
openssl rand -hex 32
```

Put the value in:

- `.env.local` as `HERMES_API_KEY=...`
- Vercel → Project → Settings → Environment Variables → `HERMES_API_KEY` (Secret, all environments)

Redeploy Vercel after adding the env var.

### 2. Register MCP in Hermes

In Hermes **MCP** / `~/.hermes/config.yaml`:

```yaml
mcp_servers:
  xerv_finance:
    url: "https://YOUR_VERCEL_APP.vercel.app/api/mcp"
    headers:
      Authorization: "Bearer YOUR_HERMES_API_KEY"
    enabled: true
    timeout: 180

# Required when platform_toolsets uses an allowlist (e.g. Telegram only has
# hermes-telegram). Without this, the model invents REST URLs under /api/mcp/*
# instead of calling MCP tools.
platform_toolsets:
  telegram:
    - hermes-telegram
    - mcp-xerv_finance
```

Reload MCP / restart the Hermes gateway. You should see finance tools such as `list_invoices`, `create_customer`, `get_dashboard_stats`, `list_journals`, `get_general_ledger`, `list_accounts`, `get_balance_sheet`. On Telegram, confirm the toolset `mcp-xerv_finance` is enabled — tools may appear as `mcp_xerv_finance_list_invoices`. For “sisa piutang karyawan”, Hermes should call `get_general_ledger` with account `1100-99-0131`.

### 3. Add the Skill

Copy [`hermes/skills/xerv-finance.md`](hermes/skills/xerv-finance.md) into Hermes **Skills** so the agent always uses MCP for money operations.

### 4. Smoke test

```bash
curl -H "Authorization: Bearer $HERMES_API_KEY" \
  https://YOUR_VERCEL_APP.vercel.app/api/agent/reports/dashboard
```

Also available: `/api/agent/customers`, `/api/agent/invoices`, `/api/agent/bank`, `/api/agent/journals`, `/api/agent/reports`, `/api/agent/export/invoices`.

## Security notes

- Never commit `.env.local` or service role keys.
- Rotate keys if they were shared outside a secure channel.
- Do not put `HERMES_API_KEY` in `NEXT_PUBLIC_*` variables.
