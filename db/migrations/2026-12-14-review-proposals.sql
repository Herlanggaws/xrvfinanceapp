-- C2 (docs/TODO-security.md): review queue for agent proposals.
-- Idempotent; NOT applied automatically. Apply BEFORE deploying code that reads these columns:
-- drizzle selects every schema column, so bank rule and bank transaction queries fail until this has run.
-- Requires 2026-12-14-bank-rules.sql (bank_rules + proposed_* columns) to be applied first.

begin;

-- Rule proposals: existing rows stay usable as 'active'.
alter table public.bank_rules
  add column if not exists status text not null default 'active',
  add column if not exists proposal_reason text,
  add column if not exists reject_reason text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'bank_rules_status_check'
      and conrelid = 'public.bank_rules'::regclass
  ) then
    alter table public.bank_rules
      add constraint bank_rules_status_check
      check (status in ('pending', 'active', 'rejected'));
  end if;
end
$$;

-- Categorization proposals: PPh the agent expects, and the last rejection so the agent can learn from it.
alter table public.bank_transactions
  add column if not exists proposed_tax_withheld bigint,
  add column if not exists rejected_category bank_txn_category,
  add column if not exists reject_reason text,
  add column if not exists rejected_at timestamptz;

-- Journal proposals: approving one posts it through the normal balanced-journal path.
create table if not exists public.journal_proposals (
  id               uuid primary key default gen_random_uuid(),
  entry_date       date not null,
  ref_number       text,
  memo             text,
  project_code     text,
  lines            jsonb not null,
  reason           text not null,
  status           text not null default 'pending'
                   check (status in ('pending', 'approved', 'rejected')),
  proposed_by      uuid,
  reject_reason    text,
  resolved_by      uuid,
  resolved_at      timestamptz,
  journal_entry_id uuid references public.journal_entries(id),
  created_at       timestamptz not null default now()
);

create index if not exists journal_proposals_status_idx
  on public.journal_proposals (status, created_at);

-- Same posture as 2026-12-13-enable-rls.sql: RLS on, no policy = deny for anon/authenticated.
alter table public.journal_proposals enable row level security;
revoke all on public.journal_proposals from anon, authenticated;

commit;
