import { and, count, desc, eq, inArray, ne, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
  bankAccounts,
  bankTransactions,
  invoicePayments,
  journalEntries,
} from "@/db/schema";
import { toRupiah } from "@/lib/money";
import {
  createBalancedJournal,
  type DbExecutor,
  type DbTransaction,
} from "@/lib/journals";
import {
  assertNoCrossSourceBankJournal,
  assertPeriodOpen,
} from "@/lib/journal-guards";
import {
  applyBankRules,
  type ApplyBankRulesResult,
} from "@/lib/services/bank-rules";
import { recordPayment } from "@/lib/services/invoices";
import {
  isJournalAlreadyReversed,
  reverseJournalEntry,
} from "@/lib/services/journals";
import { SYSTEM_ACTOR_ID } from "@/lib/system-actor";
import {
  BANK_CATEGORIES_WITH_JOURNAL_RULE,
  bankCategoryJournalRule,
  interbankCounterpartCode,
  type BankTxnCategory,
} from "@/lib/bank-categories";

type BankTransaction = typeof bankTransactions.$inferSelect;
type JournalEntry = typeof journalEntries.$inferSelect;

async function findActiveBankTxnJournals(
  txnId: string,
  executor: DbExecutor,
): Promise<JournalEntry[]> {
  const entries = await executor.query.journalEntries.findMany({
    where: and(
      eq(journalEntries.sourceType, "bank_txn"),
      eq(journalEntries.sourceId, txnId),
    ),
  });

  const activeEntries: JournalEntry[] = [];
  for (const entry of entries) {
    if (await isJournalAlreadyReversed(entry.id, executor)) continue;
    activeEntries.push(entry);
  }
  return activeEntries;
}

async function reverseJournals(
  entries: JournalEntry[],
  actorId: string,
  tx: DbTransaction,
) {
  for (const entry of entries) {
    await reverseJournalEntry(entry.id, actorId, tx);
  }
}

/** Categorized rows whose category requires an auto-journal but have no live `bank_txn` journal. */
export async function findCategorizedWithoutJournal(): Promise<
  BankTransaction[]
> {
  const reversal = alias(journalEntries, "reversal");

  const candidates = await db
    .select()
    .from(bankTransactions)
    .where(
      and(
        inArray(bankTransactions.category, BANK_CATEGORIES_WITH_JOURNAL_RULE),
        notExists(
          db
            .select({ one: sql`1` })
            .from(journalEntries)
            .where(
              and(
                eq(journalEntries.sourceType, "bank_txn"),
                eq(journalEntries.sourceId, bankTransactions.id),
                notExists(
                  db
                    .select({ one: sql`1` })
                    .from(reversal)
                    .where(eq(reversal.reversesEntryId, journalEntries.id)),
                ),
              ),
            ),
        ),
      ),
    )
    .orderBy(bankTransactions.txnDate);

  return candidates.filter(
    (txn) =>
      bankCategoryJournalRule(
        txn.category as BankTxnCategory,
        txn.side as "CR" | "DB",
      ) != null,
  );
}

export function bankCoaCode(
  bank: Pick<typeof bankAccounts.$inferSelect, "code"> | undefined,
) {
  if (bank?.code === "BTN") return "1100-99-0112";
  if (bank?.code === "KAS") return "1100-99-0111";
  return "1100-99-0113";
}

async function postBankCategoryJournal(
  tx: DbTransaction,
  input: {
    txn: BankTransaction;
    category: BankTxnCategory;
    actorId: string;
  },
) {
  const rule = bankCategoryJournalRule(
    input.category,
    input.txn.side as "CR" | "DB",
  );
  if (!rule) {
    throw new Error(`Category ${input.category} has no journal rule`);
  }

  const bank = await tx.query.bankAccounts.findFirst({
    where: eq(bankAccounts.id, input.txn.bankAccountId),
  });
  const bankCode = bankCoaCode(bank);
  const counterpartCode = rule.interbank
    ? interbankCounterpartCode(bankCode)
    : rule.counterpartCode;
  if (!counterpartCode) {
    throw new Error(`Category ${input.category} has no counterpart account`);
  }

  const amount = input.txn.amount;
  const isOutflow = input.txn.side === "DB";

  await assertNoCrossSourceBankJournal(tx, {
    postingSource: "bank_txn",
    entryDate: input.txn.txnDate,
    bankCoaCode: bankCode,
    side: isOutflow ? "credit" : "debit",
    amount,
  });

  await createBalancedJournal(
    {
      entryDate: input.txn.txnDate,
      refNumber: input.txn.description.slice(0, 120),
      memo: rule.memo,
      sourceType: "bank_txn",
      sourceId: input.txn.id,
      createdBy: input.actorId,
      lines: isOutflow
        ? [
            { accountCode: counterpartCode, debit: amount, credit: 0 },
            { accountCode: bankCode, debit: 0, credit: amount },
          ]
        : [
            { accountCode: bankCode, debit: amount, credit: 0 },
            { accountCode: counterpartCode, debit: 0, credit: amount },
          ],
    },
    tx,
  );
}

function parseSide(raw: string): "CR" | "DB" {
  const v = raw.trim().toUpperCase();
  if (v === "CR" || v === "C" || v === "KREDIT" || v === "CREDIT") return "CR";
  return "DB";
}

function stripCsvNoise(raw: string): string {
  return raw.trim().replace(/^['"]+|['"]+$/g, "");
}

function normalizeDate(raw: string): string | null {
  if (!raw) return null;
  const cleaned = stripCsvNoise(raw);
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned;

  const dmy = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const month = dmy[2].padStart(2, "0");
    let year = dmy[3];
    if (year.length === 2) year = `20${year}`;
    return `${year}-${month}-${day}`;
  }

  const parsed = Date.parse(cleaned);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return null;
}

function looksLikeAmount(raw: string): boolean {
  return /^\d+(\.\d+)?$/.test(stripCsvNoise(raw).replace(/,/g, ""));
}

function looksLikeSide(raw: string): boolean {
  return /^(CR|DB|C|D|KREDIT|DEBET|DEBIT|CREDIT)$/i.test(stripCsvNoise(raw));
}

function looksLikeBranchCode(raw: string): boolean {
  return /^\d{4}$/.test(stripCsvNoise(raw));
}

function splitImportLine(line: string): string[] {
  if (line.includes("\t")) {
    return line.split("\t").map((part) => part.trim());
  }
  return line.split(",").map((part) => part.replace(/^"|"$/g, "").trim());
}

function isBankImportMetaLine(line: string, parts: string[]): boolean {
  if (/tanggal|date|txn/i.test(line) && /jumlah|amount|mutasi/i.test(line)) {
    return true;
  }
  const first = stripCsvNoise(parts[0] ?? "");
  if (
    /^(no\.?\s*rekening|nama|mata uang|saldo awal|saldo akhir|kredit|debet)$/i.test(
      first,
    )
  ) {
    return true;
  }
  return parts.length >= 2 && parts[1] === "=";
}

type ParsedImportRow = {
  txnDateRaw: string;
  description: string;
  amountRaw: string;
  sideRaw: string;
};

function parseBcaStyleParts(parts: string[]): ParsedImportRow | null {
  // Tanggal, Keterangan, Cabang, Jumlah, CR/DB[, Saldo]
  if (parts.length >= 5 && looksLikeBranchCode(parts[2] ?? "")) {
    const amountRaw = stripCsvNoise(parts[3] ?? "");
    const sideRaw = stripCsvNoise(parts[4] ?? "");
    if (looksLikeAmount(amountRaw) && looksLikeSide(sideRaw)) {
      return {
        txnDateRaw: stripCsvNoise(parts[0] ?? ""),
        description: parts[1]?.trim() ?? "",
        amountRaw,
        sideRaw,
      };
    }
  }

  // Parse from the end when keterangan itself contains commas/tabs.
  if (parts.length >= 6) {
    const saldoRaw = stripCsvNoise(parts[parts.length - 1] ?? "");
    const sideRaw = stripCsvNoise(parts[parts.length - 2] ?? "");
    const amountRaw = stripCsvNoise(parts[parts.length - 3] ?? "");
    const branchRaw = parts[parts.length - 4] ?? "";
    if (
      looksLikeSide(sideRaw) &&
      looksLikeAmount(amountRaw) &&
      looksLikeAmount(saldoRaw) &&
      looksLikeBranchCode(branchRaw)
    ) {
      return {
        txnDateRaw: stripCsvNoise(parts[0] ?? ""),
        description: parts.slice(1, parts.length - 4).join(", ").trim(),
        amountRaw,
        sideRaw,
      };
    }
  }

  return null;
}

function parseBcaWhitespaceLine(line: string): ParsedImportRow | null {
  // Excel paste sometimes turns tabs into spaces: date … branch amount CR/DB saldo
  const matched = line.match(
    /^(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\s+(.+?)\s+(\d{4})\s+(\d+(?:\.\d+)?)\s+(CR|DB)\s+(\d+(?:\.\d+)?)\s*$/i,
  );
  if (!matched) return null;
  return {
    txnDateRaw: matched[1],
    description: matched[2].trim(),
    amountRaw: matched[4],
    sideRaw: matched[5],
  };
}

function parseImportRow(line: string): ParsedImportRow | null {
  const parts = splitImportLine(line);
  if (isBankImportMetaLine(line, parts)) return null;

  const bcaFromParts = parseBcaStyleParts(parts);
  if (bcaFromParts) return bcaFromParts;

  if (parts.length < 3) {
    return parseBcaWhitespaceLine(line);
  }

  const amountRaw = stripCsvNoise(parts[2] ?? "0");
  const sideRaw =
    stripCsvNoise(parts[3] ?? "") ||
    (toRupiah(amountRaw) >= 0 ? "CR" : "DB");

  // Guard: branch code must never be treated as the amount.
  if (looksLikeBranchCode(amountRaw) && !looksLikeSide(sideRaw)) {
    return parseBcaWhitespaceLine(line);
  }

  return {
    txnDateRaw: stripCsvNoise(parts[0] ?? ""),
    description: parts[1]?.trim() ?? "",
    amountRaw,
    sideRaw,
  };
}

export async function listBankAccounts(input: {
  includeInactive?: boolean;
} = {}) {
  if (input.includeInactive) {
    return db.select().from(bankAccounts).orderBy(bankAccounts.name);
  }
  return db
    .select()
    .from(bankAccounts)
    .where(eq(bankAccounts.isActive, true))
    .orderBy(bankAccounts.name);
}

export async function createBankAccount(input: {
  code: string;
  name: string;
  accountNumber?: string | null;
  coaAccountId?: string | null;
}) {
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code) throw new Error("Code is required");
  if (!name) throw new Error("Name is required");

  const [row] = await db
    .insert(bankAccounts)
    .values({
      code,
      name,
      accountNumber: input.accountNumber?.trim() || null,
      coaAccountId: input.coaAccountId || null,
      isActive: true,
    })
    .returning();
  return row;
}

export async function updateBankAccount(input: {
  id: string;
  name: string;
  accountNumber?: string | null;
  coaAccountId?: string | null;
}) {
  if (!input.id) throw new Error("Bank account id is required");
  const name = input.name.trim();
  if (!name) throw new Error("Name is required");

  const [row] = await db
    .update(bankAccounts)
    .set({
      name,
      accountNumber: input.accountNumber?.trim() || null,
      coaAccountId: input.coaAccountId || null,
    })
    .where(eq(bankAccounts.id, input.id))
    .returning();
  if (!row) throw new Error("Bank account not found");
  return row;
}

export async function setBankAccountActive(input: {
  id: string;
  isActive: boolean;
}) {
  if (!input.id) throw new Error("Bank account id is required");
  const [row] = await db
    .update(bankAccounts)
    .set({ isActive: input.isActive })
    .where(eq(bankAccounts.id, input.id))
    .returning();
  if (!row) throw new Error("Bank account not found");
  return row;
}

export type ListBankTransactionsInput = {
  status?: "unreconciled" | "reconciled" | "all";
  bankAccountId?: string;
  page?: number;
  pageSize?: number;
};

export async function listBankTransactionsFiltered(
  input: ListBankTransactionsInput = {},
) {
  const status = input.status ?? "all";
  const pageSize = input.pageSize ?? (status === "reconciled" ? 50 : 25);
  const page = Math.max(1, input.page ?? 1);
  const offset = (page - 1) * pageSize;

  const conditions = [];
  if (status === "unreconciled") {
    conditions.push(eq(bankTransactions.category, "uncategorized"));
  } else if (status === "reconciled") {
    conditions.push(ne(bankTransactions.category, "uncategorized"));
  }
  if (input.bankAccountId) {
    conditions.push(eq(bankTransactions.bankAccountId, input.bankAccountId));
  }

  const whereClause =
    conditions.length > 0 ? and(...conditions) : undefined;

  const [countRow] = await db
    .select({ total: count() })
    .from(bankTransactions)
    .where(whereClause);

  const items = await db.query.bankTransactions.findMany({
    where: whereClause,
    with: {
      bankAccount: true,
      matchedInvoice: { with: { customer: true } },
    },
    orderBy: [desc(bankTransactions.txnDate), desc(bankTransactions.createdAt)],
    limit: pageSize,
    offset,
  });

  return {
    items,
    total: Number(countRow?.total ?? 0),
    page,
    pageSize,
  };
}

export async function listBankTransactions(limit = 100) {
  return db
    .select()
    .from(bankTransactions)
    .orderBy(desc(bankTransactions.txnDate))
    .limit(limit);
}

export async function getUnreconciledCount() {
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(bankTransactions)
    .where(eq(bankTransactions.category, "uncategorized"));
  return Number(row?.count ?? 0);
}

function isDuplicateKeyError(error: unknown) {
  const cause = (error as { cause?: { code?: string } })?.cause;
  if (cause?.code === "23505") return true;
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("duplicate key") || message.includes("unique constraint");
}

export async function importBankTransactions(input: {
  bankAccountId: string;
  csv: string;
}) {
  if (!input.bankAccountId || !input.csv.trim()) {
    throw new Error("Missing import data");
  }

  const lines = input.csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const importedIds: string[] = [];
  let skippedDuplicates = 0;
  let skippedInvalid = 0;

  for (const line of lines) {
    const parsed = parseImportRow(line);
    if (!parsed) continue;

    const txnDate = normalizeDate(parsed.txnDateRaw);
    if (!txnDate) {
      skippedInvalid += 1;
      continue;
    }

    const amount = Math.abs(toRupiah(parsed.amountRaw));
    if (amount === 0) {
      skippedInvalid += 1;
      continue;
    }

    const side = parseSide(parsed.sideRaw);
    const description = parsed.description;
    const externalKey = `${input.bankAccountId}|${txnDate}|${side}|${amount}|${description.slice(0, 80)}`;

    try {
      const [inserted] = await db
        .insert(bankTransactions)
        .values({
          bankAccountId: input.bankAccountId,
          txnDate,
          description,
          amount,
          side,
          category: "uncategorized",
          externalKey,
          rawPayload: line,
        })
        .returning({ id: bankTransactions.id });
      importedIds.push(inserted.id);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        skippedDuplicates += 1;
      } else {
        skippedInvalid += 1;
      }
    }
  }

  const rules = await applyRulesToImportedRows(importedIds);
  return {
    imported: importedIds.length,
    skippedDuplicates,
    skippedInvalid,
    rules,
  };
}

/** Rows are already saved, so a rules failure is reported instead of failing the import. */
async function applyRulesToImportedRows(
  importedIds: string[],
): Promise<ApplyBankRulesResult & { error?: string }> {
  try {
    return await applyBankRules(importedIds);
  } catch (error) {
    return {
      proposed: 0,
      autoPosted: 0,
      autoPostFailures: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

type CategorizeInput = {
  id: string;
  category: BankTxnCategory;
  matchedInvoiceId?: string | null;
  taxWithheld?: number;
  actorId?: string | null;
};

async function recordInvoicePaymentOnce(
  tx: DbTransaction,
  input: {
    txn: BankTransaction;
    invoiceId: string;
    taxWithheld: number;
    actorId: string;
  },
) {
  const existingPayment = await tx.query.invoicePayments.findFirst({
    where: eq(invoicePayments.bankTransactionId, input.txn.id),
  });
  if (existingPayment) {
    const taxMismatch =
      input.taxWithheld > 0 && input.taxWithheld !== existingPayment.taxWithheld;
    if (taxMismatch) {
      throw new Error(
        "Payment already recorded for this bank transaction; delete it on the invoice to change PPh.",
      );
    }
    return;
  }

  await recordPayment(
    {
      invoiceId: input.invoiceId,
      amount: input.txn.amount,
      taxWithheld: input.taxWithheld,
      paidAt: input.txn.txnDate,
      bankAccountId: input.txn.bankAccountId,
      bankTransactionId: input.txn.id,
      notes: `Matched bank txn ${input.txn.id}`,
      createdBy: input.actorId,
    },
    tx,
  );
}

async function applyCategorization(
  tx: DbTransaction,
  txn: BankTransaction,
  input: CategorizeInput,
  taxWithheld: number,
): Promise<{ ok: true; warning?: string }> {
  const actorId = input.actorId || SYSTEM_ACTOR_ID;
  const nextInvoiceId = input.matchedInvoiceId || null;
  const journalRule = bankCategoryJournalRule(
    input.category,
    txn.side as "CR" | "DB",
  );

  const activeJournals = await findActiveBankTxnJournals(txn.id, tx);
  const isJournalMissing = journalRule != null && activeJournals.length === 0;
  const isUnchanged =
    txn.category === input.category &&
    (txn.matchedInvoiceId || null) === nextInvoiceId;
  if (isUnchanged && !isJournalMissing) return { ok: true };

  await reverseJournals(activeJournals, actorId, tx);

  await tx
    .update(bankTransactions)
    .set({ category: input.category, matchedInvoiceId: nextInvoiceId })
    .where(eq(bankTransactions.id, txn.id));

  const shouldRecordPayment =
    input.category === "invoice_payment" && nextInvoiceId && txn.side === "CR";
  if (shouldRecordPayment) {
    await recordInvoicePaymentOnce(tx, {
      txn,
      invoiceId: nextInvoiceId,
      taxWithheld,
      actorId,
    });
  }

  if (journalRule) {
    await postBankCategoryJournal(tx, { txn, category: input.category, actorId });
  }

  const isLeavingInvoicePayment =
    txn.category === "invoice_payment" && input.category !== "invoice_payment";
  if (!isLeavingInvoicePayment) return { ok: true };

  return {
    ok: true,
    warning:
      "Category updated. Linked invoice payment was not removed — reverse/delete it from the invoice if needed.",
  };
}

export async function categorizeBankTransaction(
  input: CategorizeInput,
): Promise<{ ok: true; warning?: string }> {
  if (!input.id) throw new Error("Transaction id is required");

  const taxWithheld = toRupiah(input.taxWithheld ?? 0);
  if (taxWithheld < 0) throw new Error("PPh withheld cannot be negative");
  if (taxWithheld > 0 && input.category !== "invoice_payment") {
    throw new Error("PPh withheld only applies to invoice_payment");
  }

  const txn = await db.query.bankTransactions.findFirst({
    where: eq(bankTransactions.id, input.id),
  });
  if (!txn) throw new Error("Bank transaction not found");

  await assertPeriodOpen(txn.txnDate);

  return db.transaction((tx) =>
    applyCategorization(tx, txn, input, taxWithheld),
  );
}
