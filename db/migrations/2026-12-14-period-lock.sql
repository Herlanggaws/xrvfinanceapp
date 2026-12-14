-- FS-2026-08-28-07: period lock. Entries dated on/before locked_through are rejected.
-- NULL = nothing locked. Not applied automatically; value is set from Settings.
-- Must be applied before deploying: guards read this column and fail closed if it is missing.

ALTER TABLE app_settings
  ADD COLUMN IF NOT EXISTS locked_through date;
