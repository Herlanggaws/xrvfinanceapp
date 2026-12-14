import { alias } from "drizzle-orm/pg-core";
import { and, asc, eq, notExists, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  appSettings,
  journalEntries,
  journalLines,
} from "@/db/schema";
import type { DbExecutor } from "@/lib/journals";
import { formatIdr } from "@/lib/money";

type BankJournalSource = "invoice_payment" | "bank_txn";

const COUNTERPART_SOURCE: Record<BankJournalSource, BankJournalSource> = {
  invoice_payment: "bank_txn",
  bank_txn: "invoice_payment",
};

export async function getLockedThrough(
  executor: DbExecutor = db,
): Promise<string | null> {
  const [row] = await executor
    .select({ lockedThrough: appSettings.lockedThrough })
    .from(appSettings)
    .orderBy(asc(appSettings.updatedAt))
    .limit(1);
  return row?.lockedThrough ?? null;
}

/** Fails closed: if the lock cannot be read, the write is rejected rather than allowed. */
export async function assertPeriodOpen(
  entryDate: string,
  executor: DbExecutor = db,
) {
  const lockedThrough = await getLockedThrough(executor);
  if (!lockedThrough || entryDate > lockedThrough) return;

  throw new Error(
    `Period locked through ${lockedThrough}: entries dated ${entryDate} cannot be created, reversed, or deleted. Move the lock date in Settings first.`,
  );
}

export type BankJournalSide = "debit" | "credit";

/** Blocks the same bank movement being booked once as an invoice payment and once as a bank categorization. */
export async function assertNoCrossSourceBankJournal(
  executor: DbExecutor,
  input: {
    postingSource: BankJournalSource;
    entryDate: string;
    bankCoaCode: string;
    side: BankJournalSide;
    amount: number;
  },
) {
  if (input.amount <= 0) return;

  const conflictingSource = COUNTERPART_SOURCE[input.postingSource];
  const reversal = alias(journalEntries, "reversal");
  const amountColumn =
    input.side === "debit" ? journalLines.debit : journalLines.credit;

  const [duplicate] = await executor
    .select({
      sourceType: journalEntries.sourceType,
      refNumber: journalEntries.refNumber,
    })
    .from(journalEntries)
    .innerJoin(journalLines, eq(journalLines.journalEntryId, journalEntries.id))
    .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
    .where(
      and(
        eq(journalEntries.entryDate, input.entryDate),
        eq(journalEntries.sourceType, conflictingSource),
        eq(accounts.code, input.bankCoaCode),
        eq(amountColumn, input.amount),
        notExists(
          executor
            .select({ one: sql`1` })
            .from(reversal)
            .where(eq(reversal.reversesEntryId, journalEntries.id)),
        ),
      ),
    )
    .limit(1);

  if (!duplicate) return;

  const sideLabel = input.side === "debit" ? "Dr" : "Cr";
  const reference = duplicate.refNumber ? ` (${duplicate.refNumber})` : "";
  throw new Error(
    `Possible double journal: ${sideLabel} ${input.bankCoaCode} ${formatIdr(input.amount)} on ${input.entryDate} is already posted by ${duplicate.sourceType}${reference}. Book each bank movement through one path only (bank categorize or invoice payment), or reverse the other journal first.`,
  );
}
