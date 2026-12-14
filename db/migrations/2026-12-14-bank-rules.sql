-- C1 (docs/TODO-security.md): bank_rules + proposal columns on bank_transactions (C2 groundwork).
-- Idempotent; NOT applied automatically. Apply BEFORE deploying code that reads these columns:
-- drizzle selects every schema column, so bank queries fail until this has run.
-- Requires 2026-12-14-bank-category-payroll.sql (enum value `payroll`) to be applied first.

begin;

create table if not exists public.bank_rules (
  id                  uuid primary key default gen_random_uuid(),
  bank_account_id     uuid references public.bank_accounts(id),
  side                bank_txn_side,
  match_type          text not null check (match_type in ('contains', 'regex')),
  pattern             text not null,
  amount_min          bigint,
  amount_max          bigint,
  category            bank_txn_category not null,
  matched_customer_id uuid references public.customers(id),
  priority            integer not null default 100,
  active              boolean not null default true,
  auto_post           boolean not null default false,
  approved_count      integer not null default 0,
  hit_count           integer not null default 0,
  created_by          uuid,
  created_at          timestamptz not null default now()
);

create index if not exists bank_rules_active_priority_idx
  on public.bank_rules (active, priority);

alter table public.bank_transactions
  add column if not exists proposed_category bank_txn_category,
  add column if not exists proposed_invoice_id uuid references public.invoices(id),
  add column if not exists proposed_by uuid,
  add column if not exists proposed_reason text,
  add column if not exists proposed_rule_id uuid references public.bank_rules(id);

-- Same posture as 2026-12-13-enable-rls.sql: RLS on, no policy = deny for anon/authenticated.
alter table public.bank_rules enable row level security;
revoke all on public.bank_rules from anon, authenticated;

commit;
