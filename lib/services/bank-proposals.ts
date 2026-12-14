import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { bankTransactions, invoices } from "@/db/schema";
import {
  BANK_CATEGORIES_WITH_JOURNAL_RULE,
  bankCategoryJournalRule,
  isAssignableBankCategory,
  type BankTxnCategory,
} from "@/lib/bank-categories";
import { assertPeriodOpen } from "@/lib/journal-guards";
import { toRupiah } from "@/lib/money";
import { MAX_REASON_LENGTH } from "@/lib/proposals";
import { categorizeBankTransaction } from "@/lib/services/bank";
import { recordBankRuleApproval } from "@/lib/services/bank-rules";
import { suggestTaxWithheld } from "@/lib/withholding";

type BankTransaction = typeof bankTransactions.$inferSelect;

export type BankProposalInput = {
  category: string;
  invoiceId?: string | null;
  taxWithheld?: number | null;
};

export type ValidatedBankProposal = {
  category: BankTxnCategory;
  invoiceId: string | null;
  taxWithheld: number | null;
  isTaxSuggested: boolean;
};

const CLEARED_PROPOSAL = {
  proposedCategory: null,
  proposedInvoiceId: null,
  proposedBy: null,
  proposedReason: null,
  proposedRuleId: null,
  proposedTaxWithheld: null,
} as const;

export function isPendingBankProposal(txn: BankTransaction): boolean {
  return txn.category === "uncategorized" && txn.proposedCategory != null;
}

export function normalizeReason(reason: string | null | undefined): string {
  const trimmed = (reason ?? "").trim();
  if (!trimmed) throw new Error("A reason is required");
  return trimmed.slice(0, MAX_REASON_LENGTH);
}

async function findTransaction(id: string): Promise<BankTransaction> {
  const txn = await db.query.bankTransactions.findFirst({
    where: eq(bankTransactions.id, id),
  });
  if (!txn) throw new Error("Bank transaction not found");
  return txn;
}

function assertCategoryFitsSide(category: BankTxnCategory, side: "CR" | "DB") {
  const hasJournalRule = BANK_CATEGORIES_WITH_JOURNAL_RULE.includes(category);
  if (hasJournalRule && !bankCategoryJournalRule(category, side)) {
    throw new Error(`Category ${category} cannot be used on a ${side} row`);
  }
}

async function findOpenInvoice(invoiceId: string) {
  const invoice = await db.query.invoices.findFirst({
    where: and(eq(invoices.id, invoiceId), eq(invoices.isVoided, false)),
  });
  if (!invoice) throw new Error("Invoice not found or voided");
  return invoice;
}

function assertNoPaymentFields(input: BankProposalInput) {
  if (input.invoiceId) {
    throw new Error("invoiceId only applies to invoice_payment");
  }
  if (input.taxWithheld) {
    throw new Error("taxWithheld only applies to invoice_payment");
  }
}

async function validateInvoicePayment(
  txn: BankTransaction,
  input: BankProposalInput,
): Promise<ValidatedBankProposal> {
  if (txn.side !== "CR") throw new Error("invoice_payment needs a CR row");
  if (!input.invoiceId) throw new Error("invoice_payment needs an invoiceId");

  const invoice = await findOpenInvoice(input.invoiceId);
  const remaining = invoice.amount - invoice.amountPaid;
  const isTaxGiven = input.taxWithheld != null;
  const taxWithheld = isTaxGiven
    ? toRupiah(input.taxWithheld)
    : (suggestTaxWithheld(txn.amount, remaining) ?? 0);

  if (taxWithheld < 0) throw new Error("taxWithheld cannot be negative");
  if (txn.amount + taxWithheld > remaining) {
    throw new Error(
      `Bank ${txn.amount} + PPh ${taxWithheld} exceeds invoice remaining ${remaining}`,
    );
  }
  return {
    category: "invoice_payment",
    invoiceId: invoice.id,
    taxWithheld,
    isTaxSuggested: !isTaxGiven && taxWithheld > 0,
  };
}

/** Throws a descriptive error when the proposal could not be approved later. */
export async function validateBankProposal(
  txn: BankTransaction,
  input: BankProposalInput,
): Promise<ValidatedBankProposal> {
  if (!isAssignableBankCategory(input.category)) {
    throw new Error(`Unknown or unassignable category: ${input.category}`);
  }
  await assertPeriodOpen(txn.txnDate);

  const { category } = input;
  assertCategoryFitsSide(category, txn.side);
  if (category === "invoice_payment") return validateInvoicePayment(txn, input);

  assertNoPaymentFields(input);
  return { category, invoiceId: null, taxWithheld: null, isTaxSuggested: false };
}

function withTaxNote(reason: string, proposal: ValidatedBankProposal): string {
  if (!proposal.isTaxSuggested) return reason;
  return `${reason} | PPh ${proposal.taxWithheld} auto (2%)`.slice(0, MAX_REASON_LENGTH);
}

/** Claude's entry point: only untouched, unproposed rows may receive a proposal. */
export async function proposeCategorization(input: {
  id: string;
  category: string;
  invoiceId?: string | null;
  taxWithheld?: number | null;
  reason: string;
  proposedBy: string;
}) {
  const reason = normalizeReason(input.reason);
  const txn = await findTransaction(input.id);
  if (txn.category !== "uncategorized") throw new Error("Row is already categorized");
  if (txn.proposedCategory != null) throw new Error("Row already has a pending proposal");

  const proposal = await validateBankProposal(txn, input);
  const [saved] = await db
    .update(bankTransactions)
    .set({
      proposedCategory: proposal.category,
      proposedInvoiceId: proposal.invoiceId,
      proposedTaxWithheld: proposal.taxWithheld,
      proposedBy: input.proposedBy,
      proposedReason: withTaxNote(reason, proposal),
      proposedRuleId: null,
      rejectedCategory: null,
      rejectReason: null,
      rejectedAt: null,
    })
    .where(
      and(
        eq(bankTransactions.id, txn.id),
        eq(bankTransactions.category, "uncategorized"),
        isNull(bankTransactions.proposedCategory),
      ),
    )
    .returning({ id: bankTransactions.id });
  if (!saved) throw new Error("Row changed while proposing; retry");
}

async function findPendingProposal(id: string): Promise<BankTransaction> {
  const txn = await findTransaction(id);
  if (!isPendingBankProposal(txn)) throw new Error("No pending proposal on this row");
  return txn;
}

/** A reviewer's edit keeps the proposal pending; approving is a separate step. */
export async function updateBankProposal(id: string, input: BankProposalInput) {
  const txn = await findPendingProposal(id);
  const proposal = await validateBankProposal(txn, input);

  await db
    .update(bankTransactions)
    .set({
      proposedCategory: proposal.category,
      proposedInvoiceId: proposal.invoiceId,
      proposedTaxWithheld: proposal.taxWithheld,
    })
    .where(eq(bankTransactions.id, id));
}

function assertInvoiceChosen(txn: BankTransaction) {
  const needsInvoice =
    txn.proposedCategory === "invoice_payment" && txn.side === "CR";
  if (needsInvoice && !txn.proposedInvoiceId) {
    throw new Error("Pick the invoice with Edit before approving this payment");
  }
}

/** Runs the regular categorize path as the approving user, then credits the matched rule. */
export async function approveBankProposal(id: string, actorId: string) {
  const txn = await findPendingProposal(id);
  assertInvoiceChosen(txn);
  const category = txn.proposedCategory!;

  const result = await categorizeBankTransaction({
    id,
    category,
    matchedInvoiceId: txn.proposedInvoiceId,
    taxWithheld: txn.proposedTaxWithheld ?? undefined,
    actorId,
  });
  await recordBankRuleApproval({ transactionId: id, category });
  await db.update(bankTransactions).set(CLEARED_PROPOSAL).where(eq(bankTransactions.id, id));
  return result;
}

export async function rejectBankProposal(id: string, reason: string) {
  const rejectReason = normalizeReason(reason);
  const txn = await findPendingProposal(id);

  await db
    .update(bankTransactions)
    .set({
      ...CLEARED_PROPOSAL,
      rejectedCategory: txn.proposedCategory,
      rejectReason,
      rejectedAt: new Date(),
    })
    .where(
      and(eq(bankTransactions.id, id), isNotNull(bankTransactions.proposedCategory)),
    );
}
