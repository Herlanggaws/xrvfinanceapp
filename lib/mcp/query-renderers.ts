import { BANK_TXN_CATEGORIES, isBankTxnCategory } from "@/lib/bank-categories";
import {
  assertIsoDate,
  clampLimit,
  parseCursor,
  renderTable,
  signedAmount,
  toPage,
  truncate,
  withCursorFooter,
} from "@/lib/mcp/text";
import {
  getAgentContext,
  listInvoiceRows,
  listProposalRows,
  searchBankTransactions,
  type TransactionRow,
} from "@/lib/services/agent-queries";
import { getLockedThrough } from "@/lib/journal-guards";

const DESCRIPTION_WIDTH = 80;
const NAME_WIDTH = 40;

function describeTransaction(row: TransactionRow, includeCategory: boolean) {
  const base = [row.id, row.txnDate, row.bank, signedAmount(row.side, row.amount)];
  const description = truncate(row.description, DESCRIPTION_WIDTH);
  return includeCategory ? [...base, row.category, description] : [...base, description];
}

export async function renderSearch(input: {
  q?: string;
  bank?: string;
  from?: string;
  to?: string;
  category?: string;
  minAmt?: number;
  maxAmt?: number;
  limit?: number;
  cursor?: string;
}): Promise<string> {
  if (input.from) assertIsoDate(input.from, "from");
  if (input.to) assertIsoDate(input.to, "to");
  const { category } = input;
  if (category !== undefined && !isBankTxnCategory(category)) {
    throw new Error(`Unknown category ${category}`);
  }

  const limit = clampLimit(input.limit);
  const offset = parseCursor(input.cursor);
  const fetched = await searchBankTransactions(
    {
      q: input.q,
      bank: input.bank,
      from: input.from,
      to: input.to,
      category,
      minAmt: input.minAmt,
      maxAmt: input.maxAmt,
      limit,
      offset,
    },
    "desc",
  );
  const page = toPage(fetched, limit, offset);

  const table = renderTable(
    ["id", "date", "bank", "amt", "category", "desc"],
    page.items.map((row) => describeTransaction(row, true)),
  );
  return withCursorFooter(table, page.nextCursor);
}

export async function renderUnmatched(input: {
  bank?: string;
  limit?: number;
  cursor?: string;
}): Promise<string> {
  const limit = clampLimit(input.limit);
  const offset = parseCursor(input.cursor);
  const fetched = await searchBankTransactions(
    { bank: input.bank, onlyUnproposed: true, limit, offset },
    "asc",
  );
  const page = toPage(fetched, limit, offset);

  const table = renderTable(
    ["id", "date", "bank", "amt", "desc"],
    page.items.map((row) => describeTransaction(row, false)),
  );
  return withCursorFooter(table, page.nextCursor);
}

export async function renderInvoices(input: {
  status?: "outstanding" | "all";
  customer?: string;
  limit?: number;
  cursor?: string;
}): Promise<string> {
  const limit = clampLimit(input.limit);
  const offset = parseCursor(input.cursor);
  const fetched = await listInvoiceRows({
    status: input.status ?? "outstanding",
    customer: input.customer,
    limit: limit + 1,
    offset,
  });
  const page = toPage(fetched, limit, offset);

  const table = renderTable(
    ["id", "no", "customer", "date", "total", "pph", "sisa"],
    page.items.map((row) => [
      row.id,
      row.invoiceNumber,
      truncate(row.customer, NAME_WIDTH),
      row.date,
      row.amount,
      row.taxWithheld,
      row.remaining,
    ]),
  );
  return withCursorFooter(table, page.nextCursor);
}

export async function renderProposals(input: {
  status?: "pending" | "rejected";
  limit?: number;
}): Promise<string> {
  const rows = await listProposalRows(input.status ?? "pending", clampLimit(input.limit));
  return renderTable(
    ["kind", "id", "summary", "reason", "rejected_because"],
    rows.map((row) => [
      row.kind,
      row.id,
      truncate(row.summary, 120),
      truncate(row.reason, 80),
      truncate(row.rejectReason, 80),
    ]),
  );
}

export async function renderContext(): Promise<string> {
  const [context, lockedThrough] = await Promise.all([getAgentContext(), getLockedThrough()]);
  const categories = BANK_TXN_CATEGORIES.filter((category) => category !== "uncategorized");

  return [
    `Categories: ${categories.join(", ")}`,
    "invoice_payment: CR only, needs invoiceId; bank amount ~98% of invoice remaining means PPh 2% (taxWithheld) is auto-filled.",
    `Period locked through: ${lockedThrough ?? "none"} (proposals dated on or before it are rejected)`,
    `\nBanks:\n${renderTable(["code", "name"], context.bankCodes.map((bank) => [bank.code, bank.name]))}`,
    `\nActive customers (${context.customerNames.length}): ${context.customerNames.join("; ")}`,
    `\nAccounts in use (${context.accounts.length}):\n${renderTable(["code", "name"], context.accounts.map((account) => [account.code, truncate(account.name, NAME_WIDTH)]))}`,
    `\nActive rules (${context.rules.length} of ${context.ruleTotal}):\n${renderTable(
      ["pattern", "type", "bank", "side", "category", "customer", "hits"],
      context.rules.map((rule) => [
        truncate(rule.pattern, 50),
        rule.matchType,
        rule.bank ?? "*",
        rule.side ?? "*",
        rule.category,
        rule.customer,
        rule.hits,
      ]),
    )}`,
  ].join("\n");
}
