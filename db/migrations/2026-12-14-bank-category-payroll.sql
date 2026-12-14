-- FS-2026-09-08-03: bank category `payroll` -> auto-journal Dr 5100-99-0115 / Cr bank (DB side only).
-- Not applied automatically. Run before deploying code that selects/writes `payroll`.

ALTER TYPE bank_txn_category ADD VALUE IF NOT EXISTS 'payroll';
