begin;

-- Enable RLS tanpa policy = deny all untuk anon & authenticated via Data API.
-- Drizzle konek pakai role postgres (owner/bypass RLS) jadi app tidak terpengaruh.
alter table public.profiles          enable row level security;
alter table public.accounts          enable row level security;
alter table public.customers         enable row level security;
alter table public.projects          enable row level security;
alter table public.app_settings      enable row level security;
alter table public.bank_accounts     enable row level security;
alter table public.invoices          enable row level security;
alter table public.invoice_payments  enable row level security;
alter table public.bank_transactions enable row level security;
alter table public.journal_entries   enable row level security;
alter table public.journal_lines     enable row level security;

-- Belt and braces: cabut grant dari role publik.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

commit;
