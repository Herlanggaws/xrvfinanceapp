import { eq } from "drizzle-orm";
import type { ExtractTablesWithRelations } from "drizzle-orm";
import type { PgTransaction } from "drizzle-orm/pg-core";
import type { PostgresJsQueryResultHKT } from "drizzle-orm/postgres-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import {
  accounts,
  bankAccounts,
  invoices,
  journalEntries,
  journalLines,
} from "@/db/schema";
import {
  assertNoCrossSourceBankJournal,
  assertPeriodOpen,
} from "@/lib/journal-guards";

type Invoice = typeof invoices.$inferSelect;

export type DbTransaction = PgTransaction<
  PostgresJsQueryResultHKT,
  typeof schema,
  ExtractTablesWithRelations<typeof schema>
>;

export type DbExecutor = typeof db | DbTransaction;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeUuidOrNull(value: string | null | undefined): string | null {
  if (value == null || value === "") return null;
  if (!UUID_RE.test(value)) return null;
  return value;
}

function formatDbError(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const cause = (error as Error & { cause?: { message?: string; code?: string } })
    .cause;
  if (cause?.message) return `${fallback}: ${cause.message}`;
  return error.message || fallback;
}

async function accountByCode(executor: DbExecutor, code: string) {
  const account = await executor.query.accounts.findFirst({
    where: eq(accounts.code, code),
  });
  if (!account) {
    throw new Error(`COA account missing: ${code}`);
  }
  return account;
}

async function bankCoaCode(executor: DbExecutor, bankAccountId: string | null) {
  if (!bankAccountId) return "1100-99-0113";
  const bank = await executor.query.bankAccounts.findFirst({
    where: eq(bankAccounts.id, bankAccountId),
  });
  return bank?.code === "BTN"
    ? "1100-99-0112"
    : bank?.code === "KAS"
      ? "1100-99-0111"
      : "1100-99-0113";
}

export async function createBalancedJournal(
  input: {
    entryDate: string;
    refNumber?: string | null;
    projectLabel?: string | null;
    projectId?: string | null;
    memo?: string | null;
    sourceType?: string | null;
    sourceId?: string | null;
    reversesEntryId?: string | null;
    createdBy?: string | null;
    lines: Array<{ accountCode: string; debit: number; credit: number }>;
  },
  tx?: DbTransaction,
) {
  const debitTotal = input.lines.reduce((s, l) => s + l.debit, 0);
  const creditTotal = input.lines.reduce((s, l) => s + l.credit, 0);
  if (debitTotal !== creditTotal) {
    throw new Error(
      `Unbalanced journal: debit ${debitTotal} != credit ${creditTotal}`,
    );
  }

  const d = new Date(`${input.entryDate}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid entryDate: ${input.entryDate}`);
  }

  const createdBy = normalizeUuidOrNull(input.createdBy);
  const sourceId = normalizeUuidOrNull(input.sourceId);
  const projectId = normalizeUuidOrNull(input.projectId);
  const reversesEntryId = normalizeUuidOrNull(input.reversesEntryId);

  async function run(executor: DbExecutor) {
    await assertPeriodOpen(input.entryDate, executor);

    let entry;
    try {
      [entry] = await executor
        .insert(journalEntries)
        .values({
          entryDate: input.entryDate,
          year: d.getUTCFullYear(),
          month: d.getUTCMonth() + 1,
          refNumber: input.refNumber ?? null,
          projectLabel: input.projectLabel ?? null,
          projectId,
          memo: input.memo ?? null,
          sourceType: input.sourceType ?? null,
          sourceId,
          reversesEntryId,
          createdBy,
        })
        .returning();
    } catch (error) {
      throw new Error(formatDbError(error, "Failed to create journal entry"));
    }

    let lineNo = 1;
    for (const line of input.lines) {
      if (line.debit === 0 && line.credit === 0) continue;
      const account = await accountByCode(executor, line.accountCode);
      await executor.insert(journalLines).values({
        journalEntryId: entry.id,
        accountId: account.id,
        debit: line.debit,
        credit: line.credit,
        lineNo: lineNo++,
      });
    }

    return entry;
  }

  if (tx) {
    return run(tx);
  }
  return db.transaction(async (innerTx) => run(innerTx));
}

export async function postInvoiceIssueJournal(
  invoice: Invoice,
  projectLabel: string | null,
  userId: string,
  tx?: DbTransaction,
) {
  const entryDate =
    invoice.completedAt ??
    `${invoice.year}-${String(invoice.month).padStart(2, "0")}-01`;

  return createBalancedJournal(
    {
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
    },
    tx,
  );
}

/** Prepaid withholding tax (PPh 23) when customer remits net of tax. */
export const PPH_PREPAID_ACCOUNT_CODE = "1100-99-0153";

export async function postPaymentJournal(
  invoice: Invoice,
  paymentId: string,
  amount: number,
  paidAt: string,
  bankAccountId: string | null,
  userId: string,
  tx?: DbTransaction,
  taxWithheld = 0,
) {
  const bank = toNonNegInt(amount);
  const tax = toNonNegInt(taxWithheld);
  const settlement = bank + tax;
  if (settlement <= 0) {
    throw new Error("Payment amount or tax withheld required");
  }

  const executor = tx ?? db;
  const bankCode = await bankCoaCode(executor, bankAccountId);
  await assertNoCrossSourceBankJournal(executor, {
    postingSource: "invoice_payment",
    entryDate: paidAt,
    bankCoaCode: bankCode,
    side: "debit",
    amount: bank,
  });

  const memo =
    tax > 0
      ? `Payment ${invoice.invoiceNumber} (bank ${bank} + PPh ${tax})`
      : `Payment ${invoice.invoiceNumber}`;

  return createBalancedJournal(
    {
      entryDate: paidAt,
      refNumber: invoice.invoiceNumber,
      projectId: invoice.projectId,
      memo,
      sourceType: "invoice_payment",
      sourceId: paymentId,
      createdBy: userId,
      lines: [
        { accountCode: bankCode, debit: bank, credit: 0 },
        { accountCode: PPH_PREPAID_ACCOUNT_CODE, debit: tax, credit: 0 },
        { accountCode: "1100-99-0121", debit: 0, credit: settlement },
      ],
    },
    tx,
  );
}

function toNonNegInt(value: number) {
  const n = Math.trunc(Number(value) || 0);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error("Amount must be a non-negative integer");
  }
  return n;
}
