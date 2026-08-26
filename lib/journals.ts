import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  bankAccounts,
  invoices,
  journalEntries,
  journalLines,
} from "@/db/schema";

type Invoice = typeof invoices.$inferSelect;

async function accountByCode(code: string) {
  const account = await db.query.accounts.findFirst({
    where: eq(accounts.code, code),
  });
  if (!account) {
    throw new Error(`COA account missing: ${code}`);
  }
  return account;
}

async function bankCoaCode(bankAccountId: string | null) {
  if (!bankAccountId) return "1100-99-0113";
  const bank = await db.query.bankAccounts.findFirst({
    where: eq(bankAccounts.id, bankAccountId),
  });
  return bank?.code === "BTN"
    ? "1100-99-0112"
    : bank?.code === "KAS"
      ? "1100-99-0111"
      : "1100-99-0113";
}

export async function createBalancedJournal(input: {
  entryDate: string;
  refNumber?: string | null;
  projectLabel?: string | null;
  projectId?: string | null;
  memo?: string | null;
  sourceType?: string | null;
  sourceId?: string | null;
  createdBy?: string | null;
  lines: Array<{ accountCode: string; debit: number; credit: number }>;
}) {
  const debitTotal = input.lines.reduce((s, l) => s + l.debit, 0);
  const creditTotal = input.lines.reduce((s, l) => s + l.credit, 0);
  if (debitTotal !== creditTotal) {
    throw new Error(
      `Unbalanced journal: debit ${debitTotal} != credit ${creditTotal}`,
    );
  }

  const d = new Date(input.entryDate);
  const [entry] = await db
    .insert(journalEntries)
    .values({
      entryDate: input.entryDate,
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      refNumber: input.refNumber ?? null,
      projectLabel: input.projectLabel ?? null,
      projectId: input.projectId ?? null,
      memo: input.memo ?? null,
      sourceType: input.sourceType ?? null,
      sourceId: input.sourceId ?? null,
      createdBy: input.createdBy ?? null,
    })
    .returning();

  let lineNo = 1;
  for (const line of input.lines) {
    if (line.debit === 0 && line.credit === 0) continue;
    const account = await accountByCode(line.accountCode);
    await db.insert(journalLines).values({
      journalEntryId: entry.id,
      accountId: account.id,
      debit: line.debit,
      credit: line.credit,
      lineNo: lineNo++,
    });
  }

  return entry;
}

export async function postInvoiceIssueJournal(
  invoice: Invoice,
  projectLabel: string | null,
  userId: string,
) {
  const entryDate =
    invoice.completedAt ??
    `${invoice.year}-${String(invoice.month).padStart(2, "0")}-01`;

  return createBalancedJournal({
    entryDate,
    refNumber: invoice.invoiceNumber,
    projectLabel,
    projectId: invoice.projectId,
    memo: `Issue invoice ${invoice.invoiceNumber}`,
    sourceType: "invoice_issue",
    sourceId: invoice.id,
    createdBy: userId,
    lines: [
      { accountCode: "1100-99-0121", debit: invoice.amount, credit: 0 },
      { accountCode: "4100-99-0112", debit: 0, credit: invoice.amount },
    ],
  });
}

export async function postPaymentJournal(
  invoice: Invoice,
  amount: number,
  paidAt: string,
  bankAccountId: string | null,
  userId: string,
) {
  const bankCode = await bankCoaCode(bankAccountId);
  return createBalancedJournal({
    entryDate: paidAt,
    refNumber: invoice.invoiceNumber,
    projectId: invoice.projectId,
    memo: `Payment ${invoice.invoiceNumber}`,
    sourceType: "invoice_payment",
    sourceId: invoice.id,
    createdBy: userId,
    lines: [
      { accountCode: bankCode, debit: amount, credit: 0 },
      { accountCode: "1100-99-0121", debit: 0, credit: amount },
    ],
  });
}
