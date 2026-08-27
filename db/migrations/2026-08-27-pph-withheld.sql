-- Apply against pooler DATABASE_URL if DIRECT_URL DNS fails.

ALTER TABLE invoice_payments
  ADD COLUMN IF NOT EXISTS tax_withheld bigint NOT NULL DEFAULT 0;

-- Prefer existing COA from full chart: 1100-99-0153 Pajak Dibayar Dimuka - PPh Ps. 23
INSERT INTO accounts (code, name, statement_type, is_header, is_active)
SELECT '1100-99-0153', 'Pajak Dibayar Dimuka - PPh Ps. 23', 'BS', false, true
WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE code = '1100-99-0153');
