import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { BANK_TXN_CATEGORIES, type BankTxnCategory } from "@/lib/bank-categories";
import { MAX_REASON_LENGTH } from "@/lib/proposals";
import { renderProposals, renderUnmatched } from "@/lib/mcp/query-renderers";
import { runTool } from "@/lib/mcp/respond";
import {
  handleImportStatement,
  handleProposeCategorizations,
  handleProposeJournal,
  handleProposeRule,
} from "@/lib/mcp/write-handlers";

const MAX_PROPOSALS_PER_CALL = 50;
const MAX_STATEMENT_BASE64_LENGTH = 12 * 1024 * 1024;

type AssignableCategory = Exclude<BankTxnCategory, "uncategorized">;

const assignableCategories = BANK_TXN_CATEGORIES.filter(
  (category) => category !== "uncategorized",
) as [AssignableCategory, ...AssignableCategory[]];

const categorySchema = z.enum(assignableCategories);
const reasonSchema = z.string().min(1).max(MAX_REASON_LENGTH);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

const categorizationSchema = z.object({
  id: z.string().min(1),
  category: categorySchema,
  invoiceId: z.string().optional(),
  taxWithheld: z.number().int().nonnegative().optional(),
  reason: reasonSchema,
});

const journalLineSchema = z.object({
  account: z.string().min(1),
  dr: z.number().int().nonnegative(),
  cr: z.number().int().nonnegative(),
  project: z.string().optional(),
});

export function registerWriteTools(server: McpServer) {
  server.registerTool(
    "import_statement",
    {
      title: "Import bank statement",
      description:
        "Parse a BCA KlikBCA .csv or BTN .xlsx statement (base64), skip duplicates, store raw mutations as uncategorized and let bank rules attach proposals. Never posts journals. Returns imported, duplicates, proposedByRule, needsReview and balanceCheck (opening + credits - debits vs closing, tolerance 10). Unreadable rows or a locked period abort the import.",
      inputSchema: z.object({
        bankCode: z.string().min(1).describe("Bank account code, e.g. BCA or BTN"),
        filename: z.string().min(1),
        fileBase64: z.string().min(1).max(MAX_STATEMENT_BASE64_LENGTH),
      }),
    },
    async (input) => runTool(() => handleImportStatement(input)),
  );

  server.registerTool(
    "list_unmatched",
    {
      title: "List unmatched bank rows",
      description:
        "Uncategorized bank mutations with no pending proposal, oldest first: id|date|bank|amt (+in/-out)|desc. limit <= 50, cursor for more.",
      inputSchema: z.object({
        bank: z.string().optional(),
        limit: z.number().int().positive().max(50).optional(),
        cursor: z.string().optional(),
      }),
    },
    async (input) => runTool(() => renderUnmatched(input)),
  );

  server.registerTool(
    "propose_categorizations",
    {
      title: "Propose bank categorizations",
      description:
        "Bulk-propose categories (max 50). A user approves them in the app; nothing is booked here. invoice_payment needs invoiceId; when taxWithheld is omitted and the amount is ~98% of the invoice remaining, PPh 2% is filled in. Returns { ok, rejected: [{id, error}] }.",
      inputSchema: z.object({
        items: z.array(categorizationSchema).min(1).max(MAX_PROPOSALS_PER_CALL),
      }),
    },
    async ({ items }) => runTool(() => handleProposeCategorizations(items)),
  );

  server.registerTool(
    "propose_journal",
    {
      title: "Propose journal",
      description:
        "Propose a balanced non-bank journal (accrual, correction). Lines use account code with dr or cr; bank accounts are refused. A user approves it in the app; it is not posted here.",
      inputSchema: z.object({
        date: dateSchema,
        memo: z.string().min(1).max(200),
        ref: z.string().max(120).optional(),
        lines: z.array(journalLineSchema).min(2).max(20),
        reason: reasonSchema,
      }),
    },
    async (input) => runTool(() => handleProposeJournal(input)),
  );

  server.registerTool(
    "propose_rule",
    {
      title: "Propose bank rule",
      description:
        "Propose a description rule for future imports. It stays inactive and never auto-posts until a user approves it.",
      inputSchema: z.object({
        pattern: z.string().min(1).max(200),
        matchType: z.enum(["contains", "regex"]),
        bank: z.string().optional(),
        side: z.enum(["CR", "DB"]).optional(),
        category: categorySchema,
        customer: z.string().optional().describe("Exact customer name, invoice_payment only"),
        reason: reasonSchema.optional(),
      }),
    },
    async (input) => runTool(() => handleProposeRule(input)),
  );

  server.registerTool(
    "list_proposals",
    {
      title: "List proposals",
      description:
        "Pending proposals, or rejected ones with the reviewer's reason so you can avoid repeating them. limit <= 50.",
      inputSchema: z.object({
        status: z.enum(["pending", "rejected"]).optional(),
        limit: z.number().int().positive().max(50).optional(),
      }),
    },
    async (input) => runTool(() => renderProposals(input)),
  );
}
