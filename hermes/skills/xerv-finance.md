---
name: xerv-finance
description: "XERV finance via MCP xerv_finance. Use for invoices, AR, bank, journals, P&L, tagihan, pelanggan."
version: 1.0.0
metadata:
  hermes:
    tags: [finance, xerv, mcp, invoices]
    requires_toolsets: [mcp-xerv_finance]
---

# XERV Finance

Finance ops for PT Elang Senang Sejahtera (XERV).

## When to Use

Any invoice, customer, payment, AR, bank, journal, trial balance, P&L, tagihan, pelanggan, pembayaran, or rupiah question for XERV.

## Procedure

1. Call MCP tools on server `xerv_finance` (names like `mcp_xerv_finance_list_invoices`).
2. Never invent or open URLs under `/api/mcp/...`.
3. Amounts are IDR integers in tool args.
4. Confirm before void or large payment.
5. Read with list/get tools before writes.

## Pitfalls

- Do not browse the MCP base URL as REST.
- Do not invent balances from memory if tools exist.

## Verification

Call `mcp_xerv_finance_get_dashboard_stats` and show outstanding AR.
