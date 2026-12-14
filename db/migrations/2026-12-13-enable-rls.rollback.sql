-- WARNING: EMERGENCY ONLY.
-- Rollback for 2026-12-13-enable-rls.sql. This RE-OPENS the Supabase Data API
-- exposure: anon and authenticated roles regain full access to public tables
-- and sequences, so anyone holding the anon key can read and write data.
-- Re-apply 2026-12-13-enable-rls.sql as soon as the emergency is resolved.

begin;

alter table public.profiles          disable row level security;
alter table public.accounts          disable row level security;
alter table public.customers         disable row level security;
alter table public.projects          disable row level security;
alter table public.app_settings      disable row level security;
alter table public.bank_accounts     disable row level security;
alter table public.invoices          disable row level security;
alter table public.invoice_payments  disable row level security;
alter table public.bank_transactions disable row level security;
alter table public.journal_entries   disable row level security;
alter table public.journal_lines     disable row level security;

grant all on all tables    in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables    to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

commit;
