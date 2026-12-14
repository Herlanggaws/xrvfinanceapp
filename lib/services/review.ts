import { and, asc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import {
  bankAccounts,
  bankRules,
  bankTransactions,
  customers,
  invoices,
  journalProposals,
} from "@/db/schema";
import { CLAUDE_ACTOR_ID, SYSTEM_ACTOR_ID } from "@/lib/system-actor";
import { approveBankProposal } from "@/lib/services/bank-proposals";
import { approveJournalProposal } from "@/lib/services/journal-proposals";
import { approveRuleProposal } from "@/lib/services/rule-proposals";

const MAX_ITEMS_PER_QUEUE = 500;

export type ReviewKind = "bank" | "journal" | "rule";

export type ProposerLabel = "Claude" | "Rule" | "User";

export function describeProposer(actorId: string | null): ProposerLabel {
  if (actorId === CLAUDE_ACTOR_ID) return "Claude";
  if (actorId === SYSTEM_ACTOR_ID) return "Rule";
  return "User";
}

const pendingBankCondition = and(
  eq(bankTransactions.category, "uncategorized"),
  isNotNull(bankTransactions.proposedCategory),
);

const pendingRuleCondition = eq(bankRules.status, "pending");
const pendingJournalCondition = eq(journalProposals.status, "pending");

export async function listPendingBankProposals() {
  const rows = await db
    .select({
      id: bankTransactions.id,
      txnDate: bankTransactions.txnDate,
      description: bankTransactions.description,
      amount: bankTransactions.amount,
      side: bankTransactions.side,
      bankName: bankAccounts.name,
      category: bankTransactions.proposedCategory,
      invoiceId: bankTransactions.proposedInvoiceId,
      invoiceNumber: invoices.invoiceNumber,
      customerName: customers.name,
      taxWithheld: bankTransactions.proposedTaxWithheld,
      reason: bankTransactions.proposedReason,
      proposedBy: bankTransactions.proposedBy,
    })
    .from(bankTransactions)
    .innerJoin(bankAccounts, eq(bankTransactions.bankAccountId, bankAccounts.id))
    .leftJoin(invoices, eq(bankTransactions.proposedInvoiceId, invoices.id))
    .leftJoin(customers, eq(invoices.customerId, customers.id))
    .where(pendingBankCondition)
    .orderBy(asc(bankTransactions.txnDate), asc(bankTransactions.createdAt))
    .limit(MAX_ITEMS_PER_QUEUE);

  return rows.map((row) => ({
    ...row,
    category: row.category!,
    proposer: describeProposer(row.proposedBy),
  }));
}

export async function listPendingJournalProposals() {
  const rows = await db
    .select()
    .from(journalProposals)
    .where(pendingJournalCondition)
    .orderBy(asc(journalProposals.entryDate), asc(journalProposals.createdAt))
    .limit(MAX_ITEMS_PER_QUEUE);

  return rows.map((row) => ({
    ...row,
    proposer: describeProposer(row.proposedBy),
    totalAmount: row.lines.reduce((sum, line) => sum + line.dr, 0),
  }));
}

export async function listPendingRuleProposals() {
  const rows = await db
    .select({
      rule: bankRules,
      bankName: bankAccounts.name,
      customerName: customers.name,
    })
    .from(bankRules)
    .leftJoin(bankAccounts, eq(bankRules.bankAccountId, bankAccounts.id))
    .leftJoin(customers, eq(bankRules.matchedCustomerId, customers.id))
    .where(pendingRuleCondition)
    .orderBy(asc(bankRules.createdAt))
    .limit(MAX_ITEMS_PER_QUEUE);

  return rows.map((row) => ({
    ...row.rule,
    bankName: row.bankName,
    customerName: row.customerName,
    proposer: describeProposer(row.rule.createdBy),
  }));
}

export async function listOpenInvoiceOptions() {
  const rows = await db.query.invoices.findMany({
    where: and(eq(invoices.paymentStatus, "BL"), eq(invoices.isVoided, false)),
    with: { customer: true },
    limit: 200,
  });
  return rows.map((invoice) => ({
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    customerName: invoice.customer?.name ?? null,
    remaining: invoice.amount - invoice.amountPaid,
  }));
}

export async function listPendingReview() {
  const [bank, journals, rules] = await Promise.all([
    listPendingBankProposals(),
    listPendingJournalProposals(),
    listPendingRuleProposals(),
  ]);
  return { bank, journals, rules };
}

export async function countPendingReview(): Promise<number> {
  const [bank, journals, rules] = await Promise.all([
    db.$count(bankTransactions, pendingBankCondition),
    db.$count(journalProposals, pendingJournalCondition),
    db.$count(bankRules, pendingRuleCondition),
  ]);
  return bank + journals + rules;
}

export type ApproveAllFailure = { kind: ReviewKind; id: string; error: string };

export type ApproveAllResult = {
  approved: number;
  failures: ApproveAllFailure[];
};

async function approveEach(
  kind: ReviewKind,
  ids: string[],
  approve: (id: string) => Promise<unknown>,
  result: ApproveAllResult,
) {
  for (const id of ids) {
    try {
      await approve(id);
      result.approved += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.failures.push({ kind, id, error: message });
    }
  }
}

/** Rules first so they exist before journals and bank rows are reviewed; failures never stop the run. */
export async function approveAllPending(actorId: string): Promise<ApproveAllResult> {
  const pending = await listPendingReview();
  const result: ApproveAllResult = { approved: 0, failures: [] };

  await approveEach("rule", pending.rules.map((item) => item.id), approveRuleProposal, result);
  await approveEach(
    "journal",
    pending.journals.map((item) => item.id),
    (id) => approveJournalProposal(id, actorId),
    result,
  );
  await approveEach(
    "bank",
    pending.bank.map((item) => item.id),
    (id) => approveBankProposal(id, actorId),
    result,
  );
  return result;
}
