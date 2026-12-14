import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { runTool } from "@/lib/mcp/respond";
import {
  renderContext,
  renderInvoices,
  renderSearch,
} from "@/lib/mcp/query-renderers";
import {
  renderArAging,
  renderBalanceSheet,
  renderCashflow,
  renderGeneralLedger,
  renderProfitAndLoss,
  renderSummary,
  renderTrialBalance,
} from "@/lib/mcp/report-renderers";

const monthSchema = z.string().regex(/^\d{4}-\d{2}$/, "YYYY-MM");
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const limitSchema = z.number().int().positive().max(50).optional();
const cursorSchema = z.string().optional();

export function registerReadTools(server: McpServer) {
  server.registerTool(
    "get_summary",
    {
      title: "Monthly summary",
      description:
        "One-call health check for a month: bank book vs statement balance, bank flow per category, AR outstanding, pending review counts, period lock, and flags (missing journals, double journals, balance differences, unproposed rows).",
      inputSchema: z.object({ month: monthSchema }),
    },
    async ({ month }) => runTool(() => renderSummary(month)),
  );

  server.registerTool(
    "get_trial_balance",
    {
      title: "Trial balance",
      description:
        "Trial balance through a month (YYYY-MM). Default is year-to-date of that year; cumulative=true includes prior years. Integer rupiah.",
      inputSchema: z.object({ period: monthSchema, cumulative: z.boolean().optional() }),
    },
    async ({ period, cumulative }) => runTool(() => renderTrialBalance(period, cumulative ?? false)),
  );

  server.registerTool(
    "get_profit_and_loss",
    {
      title: "Profit and loss",
      description:
        "P&L for a date range, grouped by month or project (or one total row). Revenue 41/71, COGS 51, expenses 61/72; before PPh final.",
      inputSchema: z.object({
        from: dateSchema,
        to: dateSchema,
        by: z.enum(["month", "project", "total"]).optional(),
      }),
    },
    async ({ from, to, by }) => runTool(() => renderProfitAndLoss(from, to, by ?? "month")),
  );

  server.registerTool(
    "get_balance_sheet",
    {
      title: "Balance sheet",
      description:
        "Cumulative balance sheet. asOf must be a month-end date (YYYY-MM-DD); other dates are rejected with the date to use.",
      inputSchema: z.object({ asOf: dateSchema }),
    },
    async ({ asOf }) => runTool(() => renderBalanceSheet(asOf)),
  );

  server.registerTool(
    "get_ar_aging",
    {
      title: "AR aging",
      description:
        "Open receivables per customer in 0-30 / 31-60 / 61-90 / 90+ day buckets as of a date. Payments after asOf are ignored.",
      inputSchema: z.object({ asOf: dateSchema }),
    },
    async ({ asOf }) => runTool(() => renderArAging(asOf)),
  );

  server.registerTool(
    "get_cashflow",
    {
      title: "Cashflow",
      description:
        "Bank in/out per month, bank and category for a date range, from bank mutations (limit <= 50, cursor for more).",
      inputSchema: z.object({
        from: dateSchema,
        to: dateSchema,
        limit: limitSchema,
        cursor: cursorSchema,
      }),
    },
    async ({ from, to, limit, cursor }) => runTool(() => renderCashflow(from, to, limit, cursor)),
  );

  server.registerTool(
    "get_general_ledger",
    {
      title: "General ledger",
      description:
        "Ledger lines for one account code over a date range with opening, period totals, closing and running balance (Dr positive). limit <= 50, cursor for the next page.",
      inputSchema: z.object({
        account: z.string().min(1),
        from: dateSchema,
        to: dateSchema,
        limit: limitSchema,
        cursor: cursorSchema,
      }),
    },
    async (input) => runTool(() => renderGeneralLedger(input)),
  );

  server.registerTool(
    "search_transactions",
    {
      title: "Search bank transactions",
      description:
        "Find bank mutations by description text, bank code, dates, category and absolute amount range. Newest first; limit <= 50, cursor for more.",
      inputSchema: z.object({
        q: z.string().optional(),
        bank: z.string().optional(),
        from: dateSchema.optional(),
        to: dateSchema.optional(),
        category: z.string().optional(),
        minAmt: z.number().int().nonnegative().optional(),
        maxAmt: z.number().int().nonnegative().optional(),
        limit: limitSchema,
        cursor: cursorSchema,
      }),
    },
    async (input) => runTool(() => renderSearch(input)),
  );

  server.registerTool(
    "list_invoices",
    {
      title: "List invoices",
      description:
        "Invoices with customer, date, total, PPh withheld so far and remaining balance. status=outstanding (default) or all; voided are excluded.",
      inputSchema: z.object({
        status: z.enum(["outstanding", "all"]).optional(),
        customer: z.string().optional(),
        limit: limitSchema,
        cursor: cursorSchema,
      }),
    },
    async (input) => runTool(() => renderInvoices(input)),
  );

  server.registerTool(
    "get_context",
    {
      title: "Bookkeeping context",
      description:
        "Categories, banks, active customers, accounts in use, active rules and the period lock. Call once per session.",
      inputSchema: z.object({}),
    },
    async () => runTool(() => renderContext()),
  );
}
