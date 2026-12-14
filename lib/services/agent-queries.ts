import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  ilike,
  isNotNull,
  isNull,
  lte,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "@/db";
import {
  bankAccounts,
  bankRules,
  bankTransactions,
  customers,
  invoices,
  journalProposals,
} from "@/db/schema";
import type { BankTxnCategory } from "@/lib/bank-categories";

export type TransactionRow = {
  id: string;
  txnDate: string;
  bank: string;
  side: "CR" | "DB";
  amount: number;
  category: string;
  description: string;
};

export type TransactionFilter = {
  q?: string;
  bank?: string;
  from?: string;
  to?: string;
  category?: BankTxnCategory;
  minAmt?: number;
  maxAmt?: number;
  onlyUnproposed?: boolean;
  limit: number;
  offset: number;
};

function buildTransactionConditions(filter: TransactionFilter): SQL[] {
  const conditions: SQL[] = [];
  if (filter.q) conditions.push(ilike(bankTransactions.description, `%${filter.q}%`));
  if (filter.bank) conditions.push(eq(bankAccounts.code, filter.bank.trim().toUpperCase()));
  if (filter.from) conditions.push(gte(bankTransactions.txnDate, filter.from));
  if (filter.to) conditions.push(lte(bankTransactions.txnDate, filter.to));
  if (filter.category) conditions.push(eq(bankTransactions.category, filter.category));
  if (filter.minAmt != null) conditions.push(gte(bankTransactions.amount, filter.minAmt));
  if (filter.maxAmt != null) conditions.push(lte(bankTransactions.amount, filter.maxAmt));
  if (filter.onlyUnproposed) {
    conditions.push(eq(bankTransactions.category, "uncategorized"));
    conditions.push(isNull(bankTransactions.proposedCategory));
  }
  return conditions;
}

/** Fetches limit + 1 rows; the caller pages with toPage. */
export async function searchBankTransactions(
  filter: TransactionFilter,
  order: "asc" | "desc",
): Promise<TransactionRow[]> {
  const direction = order === "asc" ? asc : desc;
  const rows = await db
    .select({
      id: bankTransactions.id,
      txnDate: bankTransactions.txnDate,
      bank: bankAccounts.code,
      side: bankTransactions.side,
      amount: bankTransactions.amount,
      category: bankTransactions.category,
      description: bankTransactions.description,
    })
    .from(bankTransactions)
    .innerJoin(bankAccounts, eq(bankTransactions.bankAccountId, bankAccounts.id))
    .where(and(...buildTransactionConditions(filter)))
    .orderBy(direction(bankTransactions.txnDate), direction(bankTransactions.createdAt))
    .limit(filter.limit + 1)
    .offset(filter.offset);
  return rows;
}

export type InvoiceRow = {
  id: string;
  invoiceNumber: string;
  customer: string;
  date: string;
  amount: number;
  taxWithheld: number;
  remaining: number;
};

export async function listInvoiceRows(input: {
  status: "outstanding" | "all";
  customer?: string;
  limit: number;
  offset: number;
}): Promise<InvoiceRow[]> {
  const conditions: SQL[] = [eq(invoices.isVoided, false)];
  if (input.status === "outstanding") conditions.push(gt(invoices.amount, invoices.amountPaid));
  if (input.customer) conditions.push(ilike(customers.name, `%${input.customer}%`));

  const issueDate = sql<string>`coalesce(${invoices.completedAt}::text, ${invoices.year} || '-' || lpad(${invoices.month}::text, 2, '0') || '-01')`;
  const rows = await db
    .select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      customer: customers.name,
      date: issueDate,
      amount: invoices.amount,
      taxWithheld: sql<number>`(select coalesce(sum(p.tax_withheld), 0) from invoice_payments p where p.invoice_id = ${invoices.id})`,
      remaining: sql<number>`${invoices.amount} - ${invoices.amountPaid}`,
    })
    .from(invoices)
    .innerJoin(customers, eq(invoices.customerId, customers.id))
    .where(and(...conditions))
    .orderBy(desc(invoices.year), desc(invoices.month), asc(invoices.invoiceNumber))
    .limit(input.limit + 1)
    .offset(input.offset);

  return rows.map((row) => ({
    ...row,
    taxWithheld: Number(row.taxWithheld),
    remaining: Number(row.remaining),
  }));
}

export type AgentContext = {
  bankCodes: Array<{ code: string; name: string }>;
  customerNames: string[];
  accounts: Array<{ code: string; name: string }>;
  rules: Array<{
    pattern: string;
    matchType: string;
    bank: string | null;
    side: string | null;
    category: string;
    customer: string | null;
    hits: number;
  }>;
  ruleTotal: number;
};

const MAX_CONTEXT_RULES = 50;

async function listUsedAccounts() {
  const rows = await db.execute(sql`
    select a.code, a.name
    from accounts a
    where a.is_active and not a.is_header
      and exists (select 1 from journal_lines l where l.account_id = a.id)
    order by a.code
  `);
  return (rows as unknown as Array<{ code: string; name: string }>).map((row) => ({
    code: row.code,
    name: row.name,
  }));
}

async function listActiveRules() {
  const rows = await db
    .select({
      pattern: bankRules.pattern,
      matchType: bankRules.matchType,
      bank: bankAccounts.code,
      side: bankRules.side,
      category: bankRules.category,
      customer: customers.name,
      hits: bankRules.hitCount,
    })
    .from(bankRules)
    .leftJoin(bankAccounts, eq(bankRules.bankAccountId, bankAccounts.id))
    .leftJoin(customers, eq(bankRules.matchedCustomerId, customers.id))
    .where(and(eq(bankRules.active, true), eq(bankRules.status, "active")))
    .orderBy(desc(bankRules.priority), asc(bankRules.createdAt))
    .limit(MAX_CONTEXT_RULES);
  const total = await db.$count(
    bankRules,
    and(eq(bankRules.active, true), eq(bankRules.status, "active")),
  );
  return { rows, total };
}

export async function getAgentContext(): Promise<AgentContext> {
  const [banks, customerRows, usedAccounts, rules] = await Promise.all([
    db.select({ code: bankAccounts.code, name: bankAccounts.name }).from(bankAccounts).where(eq(bankAccounts.isActive, true)),
    db.select({ name: customers.name }).from(customers).where(isNull(customers.deletedAt)).orderBy(asc(customers.name)),
    listUsedAccounts(),
    listActiveRules(),
  ]);

  return {
    bankCodes: banks,
    customerNames: customerRows.map((row) => row.name),
    accounts: usedAccounts,
    rules: rules.rows,
    ruleTotal: rules.total,
  };
}

export type ProposalListRow = {
  kind: "bank" | "journal" | "rule";
  id: string;
  sortKey: string;
  summary: string;
  reason: string | null;
  rejectReason: string | null;
};

type ProposalStatusFilter = "pending" | "rejected";

async function listBankProposalRows(status: ProposalStatusFilter, limit: number) {
  const isPending = status === "pending";
  const condition = isPending
    ? and(eq(bankTransactions.category, "uncategorized"), isNotNull(bankTransactions.proposedCategory))
    : and(
        eq(bankTransactions.category, "uncategorized"),
        isNull(bankTransactions.proposedCategory),
        isNotNull(bankTransactions.rejectedAt),
      );

  const rows = await db
    .select({
      id: bankTransactions.id,
      txnDate: bankTransactions.txnDate,
      bank: bankAccounts.code,
      side: bankTransactions.side,
      amount: bankTransactions.amount,
      proposed: bankTransactions.proposedCategory,
      rejected: bankTransactions.rejectedCategory,
      invoiceNumber: invoices.invoiceNumber,
      tax: bankTransactions.proposedTaxWithheld,
      reason: bankTransactions.proposedReason,
      rejectReason: bankTransactions.rejectReason,
    })
    .from(bankTransactions)
    .innerJoin(bankAccounts, eq(bankTransactions.bankAccountId, bankAccounts.id))
    .leftJoin(invoices, eq(bankTransactions.proposedInvoiceId, invoices.id))
    .where(condition)
    .orderBy(desc(bankTransactions.txnDate))
    .limit(limit);

  return rows.map<ProposalListRow>((row) => {
    const sign = row.side === "CR" ? "+" : "-";
    const invoicePart = row.invoiceNumber ? ` inv ${row.invoiceNumber}` : "";
    const taxPart = row.tax ? ` pph ${row.tax}` : "";
    return {
      kind: "bank",
      id: row.id,
      sortKey: row.txnDate,
      summary: `${row.txnDate} ${row.bank} ${sign}${row.amount} -> ${row.proposed ?? row.rejected}${invoicePart}${taxPart}`,
      reason: row.reason,
      rejectReason: row.rejectReason,
    };
  });
}

async function listJournalProposalRows(status: ProposalStatusFilter, limit: number) {
  const rows = await db
    .select()
    .from(journalProposals)
    .where(eq(journalProposals.status, status))
    .orderBy(desc(journalProposals.entryDate))
    .limit(limit);

  return rows.map<ProposalListRow>((row) => ({
    kind: "journal",
    id: row.id,
    sortKey: row.entryDate,
    summary: `${row.entryDate} ${row.refNumber ?? "-"} ${row.memo ?? ""} total ${row.lines.reduce((sum, line) => sum + line.dr, 0)}`,
    reason: row.reason,
    rejectReason: row.rejectReason,
  }));
}

async function listRuleProposalRows(status: ProposalStatusFilter, limit: number) {
  const rows = await db
    .select({ rule: bankRules, bank: bankAccounts.code })
    .from(bankRules)
    .leftJoin(bankAccounts, eq(bankRules.bankAccountId, bankAccounts.id))
    .where(eq(bankRules.status, status))
    .orderBy(desc(bankRules.createdAt))
    .limit(limit);

  return rows.map<ProposalListRow>(({ rule, bank }) => ({
    kind: "rule",
    id: rule.id,
    sortKey: rule.createdAt.toISOString().slice(0, 10),
    summary: `${rule.matchType} "${rule.pattern}" ${bank ?? "*"} ${rule.side ?? "*"} -> ${rule.category}`,
    reason: rule.proposalReason,
    rejectReason: rule.rejectReason,
  }));
}

export async function listProposalRows(
  status: ProposalStatusFilter,
  limit: number,
): Promise<ProposalListRow[]> {
  const [bank, journals, rules] = await Promise.all([
    listBankProposalRows(status, limit),
    listJournalProposalRows(status, limit),
    listRuleProposalRows(status, limit),
  ]);
  return [...bank, ...journals, ...rules]
    .sort((left, right) => right.sortKey.localeCompare(left.sortKey))
    .slice(0, limit);
}
