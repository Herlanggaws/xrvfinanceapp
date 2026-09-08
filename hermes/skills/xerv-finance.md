---
name: xerv-finance
description: "XERV finance via MCP xerv_finance. Use for invoices, AR, bank, journals, ledger, P&L, tagihan, pelanggan, piutang."
version: 1.1.0
metadata:
  hermes:
    tags: [finance, xerv, mcp, invoices, journals, ledger]
    requires_toolsets: [mcp-xerv_finance]
---

# XERV Finance

Finance ops for PT Elang Senang Sejahtera (XERV).

## When to Use

Any invoice, customer, payment, AR, bank, journal, ledger/buku besar, trial balance, balance sheet, P&L, project profit, tagihan, pelanggan, pembayaran, piutang, or rupiah question for XERV.

## Procedure

1. Call MCP tools on server `xerv_finance` (names like `mcp_xerv_finance_list_invoices`).
2. Never invent or open URLs under `/api/mcp/...`.
3. Amounts are IDR integers in tool args.
4. Confirm before void or large payment.
5. Read with list/get tools before writes.

## How to answer common questions

| User asks | Tool | Notes |
|-----------|------|--------|
| Outstanding AR / tagihan | `get_dashboard_stats` / `list_invoices` | |
| Sisa **piutang karyawan** | `get_general_ledger` | `accountCode=1100-99-0131`, `year=2026`, `mode=cumulative` → **closingBalance** |
| Saldo BTN / BCA / Kas | `get_general_ledger` | BTN `1100-99-0112`, BCA `1100-99-0113`, Kas `1100-99-0111` |
| Cari kode akun | `list_accounts` | `q=piutang` / `q=BTN` |
| Jurnal terbaru / cari memo | `list_journals` | filter `q`, `year`, `month`, `dateFrom`/`dateTo` |
| Neraca | `get_balance_sheet` | |
| P&L | `get_profit_and_loss` | |

## Pitfalls

- Do not browse the MCP base URL as REST.
- Do not invent balances from memory if tools exist.
- `list_journals` alone is not enough for “sisa saldo akun X” — use `get_general_ledger`.
- Piutang Karyawan is one pooled account (no subledger per person yet).

## Verification

Call `mcp_xerv_finance_get_dashboard_stats` and show outstanding AR. For account balances, call `get_general_ledger` and report `closingBalance`.
