import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { requireAgentAuth } from "@/lib/agent/auth";
import { CLAUDE_ACTOR_ID } from "@/lib/system-actor";
import {
  createCustomer,
  listCustomers,
  updateCustomer,
} from "@/lib/services/customers";
import {
  createInvoice,
  deletePayment,
  exportInvoicesCsv,
  getDashboardStats,
  getInvoice,
  listInvoices,
  recordPayment,
  updateInvoice,
  voidInvoice,
} from "@/lib/services/invoices";
import {
  categorizeBankTransaction,
  importBankTransactions,
  listBankAccounts,
  listBankTransactions,
} from "@/lib/services/bank";
import { listAccounts } from "@/lib/services/accounts";
import {
  createJournal,
  getBalanceSheet,
  getGeneralLedger,
  getProfitAndLoss,
  getProjectPnl,
  getTrialBalance,
  listJournals,
  reverseJournalEntry,
} from "@/lib/services/journals";

function asText(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text:
          typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
  };
}

function asError(error: unknown) {
  const message = error instanceof Error ? error.message : "Tool failed";
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: message }],
  };
}

const bankCategorySchema = z.enum([
  "invoice_payment",
  "transfer",
  "interbank",
  "fee",
  "cogs",
  "promo",
  "meals",
  "tools",
  "staff_loan",
  "external_loan",
  "other",
  "interest",
  "tax",
  "payroll",
  "uncategorized",
]);

const mcpHandler = createMcpHandler(
  (server) => {
    server.registerTool(
      "get_dashboard_stats",
      {
        title: "Get dashboard stats",
        description:
          "Read AR overview: invoiced, paid, outstanding, cost, and monthly totals (IDR integers).",
        inputSchema: z.object({}),
      },
      async () => {
        try {
          return asText(await getDashboardStats());
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "list_customers",
      {
        title: "List customers",
        description: "List all customers.",
        inputSchema: z.object({}),
      },
      async () => {
        try {
          return asText({ customers: await listCustomers() });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "create_customer",
      {
        title: "Create customer",
        description: "Create a customer.",
        inputSchema: z.object({
          name: z.string().min(1),
          notes: z.string().nullable().optional(),
        }),
      },
      async ({ name, notes }) => {
        try {
          return asText({
            customer: await createCustomer({ name, notes }),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "update_customer",
      {
        title: "Update customer",
        description: "Update a customer by id.",
        inputSchema: z.object({
          id: z.string().min(1),
          name: z.string().min(1),
          notes: z.string().nullable().optional(),
        }),
      },
      async ({ id, name, notes }) => {
        try {
          return asText({
            customer: await updateCustomer({ id, name, notes }),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "list_invoices",
      {
        title: "List invoices",
        description: "List recent invoices with customer and project.",
        inputSchema: z.object({
          limit: z.number().int().positive().max(500).optional(),
        }),
      },
      async ({ limit }) => {
        try {
          const { items: invoices } = await listInvoices({
            pageSize: limit ?? 100,
            includeVoided: true,
          });
          return asText({ invoices });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "get_invoice",
      {
        title: "Get invoice",
        description: "Get one invoice with payments.",
        inputSchema: z.object({
          id: z.string().min(1),
        }),
      },
      async ({ id }) => {
        try {
          return asText({ invoice: await getInvoice(id) });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "create_invoice",
      {
        title: "Create invoice",
        description:
          "Create an invoice. Amounts are IDR integers (rupiah, no decimals).",
        inputSchema: z.object({
          invoiceNumber: z.string().min(1),
          customerId: z.string().min(1),
          year: z.number().int(),
          month: z.number().int().min(1).max(12),
          amount: z.number().int().positive(),
          cost: z.number().int().nonnegative().optional(),
          orderStatus: z.enum(["NEW", "REPEAT"]).optional(),
          notes: z.string().nullable().optional(),
          completedAt: z.string().nullable().optional(),
          projectCode: z.string().nullable().optional(),
        }),
      },
      async (input) => {
        try {
          return asText({
            invoice: await createInvoice({
              ...input,
              createdBy: CLAUDE_ACTOR_ID,
            }),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "void_invoice",
      {
        title: "Void invoice",
        description:
          "Void an unpaid invoice and reverse its issue journal. All payments must be removed first. Confirm with the user before calling.",
        inputSchema: z.object({
          invoiceId: z.string().min(1),
        }),
      },
      async ({ invoiceId }) => {
        try {
          return asText({
            invoice: await voidInvoice(invoiceId, CLAUDE_ACTOR_ID),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "update_invoice",
      {
        title: "Update invoice",
        description:
          "Update a non-voided invoice. With payments, only cost and notes are allowed. Amount or period changes (unpaid only) reverse and repost the issue journal.",
        inputSchema: z.object({
          invoiceId: z.string().min(1),
          customerId: z.string().optional(),
          year: z.number().int().optional(),
          month: z.number().int().min(1).max(12).optional(),
          amount: z.number().int().positive().optional(),
          cost: z.number().int().nonnegative().optional(),
          notes: z.string().nullable().optional(),
          completedAt: z.string().nullable().optional(),
          orderStatus: z.enum(["NEW", "REPEAT"]).optional(),
          projectCode: z.string().nullable().optional(),
        }),
      },
      async ({ invoiceId, ...input }) => {
        try {
          return asText({
            invoice: await updateInvoice(invoiceId, input, CLAUDE_ACTOR_ID),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "delete_payment",
      {
        title: "Delete payment",
        description:
          "Remove a payment from an invoice, reverse its payment journal, and restore outstanding AR. Confirm with the user before calling.",
        inputSchema: z.object({
          paymentId: z.string().min(1),
        }),
      },
      async ({ paymentId }) => {
        try {
          return asText({
            invoice: await deletePayment(paymentId, CLAUDE_ACTOR_ID),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "record_payment",
      {
        title: "Record payment",
        description:
          "Record a payment against an invoice. amount = uang masuk bank; taxWithheld = PPh dipotong customer (opsional). Settlement = amount + taxWithheld must not exceed remaining. Amounts are IDR integers.",
        inputSchema: z.object({
          invoiceId: z.string().min(1),
          amount: z.number().int().nonnegative(),
          taxWithheld: z.number().int().nonnegative().optional(),
          paidAt: z.string().min(1),
          bankAccountId: z.string().nullable().optional(),
          notes: z.string().nullable().optional(),
        }),
      },
      async (input) => {
        try {
          return asText({
            invoice: await recordPayment({
              ...input,
              createdBy: CLAUDE_ACTOR_ID,
            }),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "list_bank_accounts",
      {
        title: "List bank accounts",
        description: "List bank/cash accounts (Kas, BCA, BTN, etc.).",
        inputSchema: z.object({}),
      },
      async () => {
        try {
          return asText({ accounts: await listBankAccounts() });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "list_bank_transactions",
      {
        title: "List bank transactions",
        description: "List recent bank mutasi / transactions.",
        inputSchema: z.object({
          limit: z.number().int().positive().max(500).optional(),
        }),
      },
      async ({ limit }) => {
        try {
          return asText({
            transactions: await listBankTransactions(limit ?? 100),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "import_bank_transactions",
      {
        title: "Import bank transactions",
        description:
          "Import CSV/TSV bank mutasi into a bank account. Accepts simple rows (date, description, amount, CR/DB) or full BCA mutasi export.",
        inputSchema: z.object({
          bankAccountId: z.string().min(1),
          csv: z.string().min(1),
        }),
      },
      async (input) => {
        try {
          return asText(await importBankTransactions(input));
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "categorize_bank_transaction",
      {
        title: "Categorize bank transaction",
        description:
          "Categorize a bank transaction (also works to correct History). fee/cogs/promo/meals/tools/payroll (DB only)/staff_loan/external_loan/interbank/interest reverse prior bank_txn journals then post a new one; invoice_payment with matchedInvoiceId records payment if not already linked. For interbank, categorize on one side only (BCA↔BTN).",
        inputSchema: z.object({
          id: z.string().min(1),
          category: bankCategorySchema,
          matchedInvoiceId: z.string().nullable().optional(),
          taxWithheld: z
            .number()
            .int()
            .min(0)
            .optional()
            .describe("PPh withheld by the customer (invoice_payment only)"),
        }),
      },
      async (input) => {
        try {
          return asText(await categorizeBankTransaction(input));
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "list_accounts",
      {
        title: "List accounts (COA)",
        description:
          "Search chart of accounts by code/name. Use before get_general_ledger when the user names an account (e.g. Piutang Karyawan → 1100-99-0131).",
        inputSchema: z.object({
          q: z.string().optional(),
          statementType: z.enum(["BS", "LR"]).optional(),
          page: z.number().int().positive().optional(),
          pageSize: z.number().int().positive().max(100).optional(),
        }),
      },
      async (input) => {
        try {
          return asText(await listAccounts(input));
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "list_journals",
      {
        title: "List journals",
        description:
          "List journal entries with lines. Filter by year/month, date range, project, or free-text search on memo/ref. Prefer get_general_ledger for balance of one COA.",
        inputSchema: z.object({
          q: z.string().optional(),
          year: z.number().int().optional(),
          month: z.number().int().min(1).max(12).optional(),
          dateFrom: z.string().optional(),
          dateTo: z.string().optional(),
          project: z.string().optional(),
          page: z.number().int().positive().optional(),
          pageSize: z.number().int().positive().max(100).optional(),
        }),
      },
      async (input) => {
        try {
          return asText(await listJournals(input));
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "get_general_ledger",
      {
        title: "Get general ledger (buku besar)",
        description:
          "Buku besar per COA: opening, period debit/credit, closing balance, and lines. Use for questions like sisa piutang karyawan (code 1100-99-0131), saldo BTN/BCA, or drill a journal account. mode=cumulative is YTD closing; amounts are IDR integers (Dr+ for assets).",
        inputSchema: z.object({
          accountCode: z.string().min(1),
          year: z.number().int(),
          month: z.number().int().min(1).max(12).optional(),
          mode: z.enum(["cumulative", "period"]).optional(),
          page: z.number().int().positive().optional(),
          pageSize: z.number().int().positive().max(200).optional(),
        }),
      },
      async ({ accountCode, year, month, mode, page, pageSize }) => {
        try {
          return asText(
            await getGeneralLedger({
              accountCode,
              year,
              month,
              mode: mode ?? "cumulative",
              page,
              pageSize,
            }),
          );
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "get_balance_sheet",
      {
        title: "Get balance sheet",
        description:
          "Neraca (balance sheet) for a year, optionally through month. Prefer this for overall A=L+E; use get_general_ledger for one account.",
        inputSchema: z.object({
          year: z.number().int(),
          month: z.number().int().min(1).max(12).optional(),
        }),
      },
      async ({ year, month }) => {
        try {
          return asText({
            year,
            month: month ?? null,
            ...(await getBalanceSheet(year, month)),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "create_journal",
      {
        title: "Create journal",
        description:
          "Create a balanced manual journal. Debits must equal credits (IDR integers).",
        inputSchema: z.object({
          entryDate: z.string().min(1),
          refNumber: z.string().nullable().optional(),
          memo: z.string().nullable().optional(),
          projectLabel: z.string().nullable().optional(),
          lines: z
            .array(
              z.object({
                accountCode: z.string().min(1),
                debit: z.number().int().nonnegative(),
                credit: z.number().int().nonnegative(),
              }),
            )
            .min(2),
        }),
      },
      async (input) => {
        try {
          return asText({
            journal: await createJournal({
              ...input,
              createdBy: CLAUDE_ACTOR_ID,
            }),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "reverse_journal",
      {
        title: "Reverse journal",
        description:
          "Post a reversing entry for a system-generated journal. Use instead of delete for invoice/payment/bank journals. Confirm with the user before calling.",
        inputSchema: z.object({
          journalId: z.string().min(1),
        }),
      },
      async ({ journalId }) => {
        try {
          return asText({
            journal: await reverseJournalEntry(journalId, CLAUDE_ACTOR_ID),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "get_trial_balance",
      {
        title: "Get trial balance",
        description: "Trial balance for a year (optionally through month).",
        inputSchema: z.object({
          year: z.number().int(),
          month: z.number().int().min(1).max(12).optional(),
        }),
      },
      async ({ year, month }) => {
        try {
          return asText({
            year,
            month: month ?? null,
            rows: await getTrialBalance(year, month),
          });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "get_profit_and_loss",
      {
        title: "Get profit and loss",
        description: "Company P&L for a year (IDR integers).",
        inputSchema: z.object({
          year: z.number().int(),
        }),
      },
      async ({ year }) => {
        try {
          return asText({ year, ...(await getProfitAndLoss(year)) });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "get_project_pnl",
      {
        title: "Get project P&L",
        description: "Project-level profit and loss for a year.",
        inputSchema: z.object({
          year: z.number().int(),
        }),
      },
      async ({ year }) => {
        try {
          return asText({ year, rows: await getProjectPnl(year) });
        } catch (error) {
          return asError(error);
        }
      },
    );

    server.registerTool(
      "export_invoices_csv",
      {
        title: "Export invoices CSV",
        description: "Export non-voided invoices as CSV text.",
        inputSchema: z.object({}),
      },
      async () => {
        try {
          return asText({ csv: await exportInvoicesCsv() });
        } catch (error) {
          return asError(error);
        }
      },
    );
  },
  {
    serverInfo: {
      name: "xerv-finance",
      version: "1.1.0",
    },
  },
);

async function handler(request: Request) {
  const denied = requireAgentAuth(request);
  if (denied) return denied;
  return mcpHandler(request);
}

export { handler as GET, handler as POST, handler as DELETE };
