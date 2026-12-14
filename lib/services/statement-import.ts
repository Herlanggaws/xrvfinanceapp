import { and, between, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { bankAccounts, bankTransactions } from "@/db/schema";
import { getLockedThrough } from "@/lib/journal-guards";
import { applyBankRules } from "@/lib/services/bank-rules";
import {
  detectStatementFormat,
  parseStatement,
  type BalanceCheck,
  type ParsedStatement,
  type StatementFormat,
  type StatementRow,
} from "@/lib/statements";

const MAX_STATEMENT_BYTES = 8 * 1024 * 1024;
const MAX_ERRORS_IN_MESSAGE = 5;
const INSERT_CHUNK_SIZE = 100;

const FORMAT_BY_BANK_CODE: Record<string, StatementFormat> = {
  BCA: "bca-csv",
  BTN: "btn-xlsx",
};

export type ImportStatementInput = {
  bankCode: string;
  fileName: string;
  fileBase64: string;
  actorId: string;
};

export type ImportStatementResult = {
  bankCode: string;
  format: StatementFormat;
  imported: number;
  duplicates: number;
  proposedByRule: number;
  needsReview: number;
  rulesError: string | null;
  balanceCheck: BalanceCheck;
  warnings: string[];
};

type ExistingRow = { balanceAfter: number | null };

function decodeFile(fileBase64: string): Uint8Array {
  const bytes = new Uint8Array(Buffer.from(fileBase64, "base64"));
  if (bytes.length === 0) throw new Error("fileBase64 is empty or not valid base64");
  if (bytes.length > MAX_STATEMENT_BYTES) throw new Error("Statement file is larger than 8 MB");
  return bytes;
}

async function findActiveBank(bankCode: string) {
  const code = bankCode.trim().toUpperCase();
  const bank = await db.query.bankAccounts.findFirst({
    where: and(eq(bankAccounts.code, code), eq(bankAccounts.isActive, true)),
  });
  if (!bank) throw new Error(`No active bank account with code ${code}`);
  return bank;
}

function assertFormatMatchesBank(bankCode: string, format: StatementFormat) {
  const expected = FORMAT_BY_BANK_CODE[bankCode.toUpperCase()];
  if (expected && expected !== format) {
    throw new Error(`${bankCode.toUpperCase()} statements are ${expected}, but the file looks like ${format}`);
  }
}

function assertParsedCleanly(statement: ParsedStatement) {
  if (statement.errors.length > 0) {
    const sample = statement.errors
      .slice(0, MAX_ERRORS_IN_MESSAGE)
      .map((error) => `row ${error.row}: ${error.message}`)
      .join("; ");
    throw new Error(`${statement.errors.length} unreadable row(s), nothing imported. ${sample}`);
  }
  if (statement.rows.length === 0) throw new Error("The statement has no transaction rows");
}

function rowSignature(row: Pick<StatementRow, "txnDate" | "side" | "amount">): string {
  return `${row.txnDate}|${row.side}|${row.amount}`;
}

async function loadExistingRows(bankAccountId: string, rows: StatementRow[]) {
  const dates = rows.map((row) => row.txnDate).sort();
  const existing = await db
    .select({
      txnDate: bankTransactions.txnDate,
      side: bankTransactions.side,
      amount: bankTransactions.amount,
      balanceAfter: bankTransactions.balanceAfter,
    })
    .from(bankTransactions)
    .where(
      and(
        eq(bankTransactions.bankAccountId, bankAccountId),
        between(bankTransactions.txnDate, dates[0], dates[dates.length - 1]),
      ),
    );

  const bySignature = new Map<string, ExistingRow[]>();
  for (const row of existing) {
    const signature = rowSignature(row);
    bySignature.set(signature, [...(bySignature.get(signature) ?? []), row]);
  }
  return bySignature;
}

/**
 * Legacy rows were keyed differently, so duplicates are matched on date, side and amount,
 * consuming one existing row per file row; balances must agree when both sides have one.
 */
function takeMatchingExisting(
  candidates: Map<string, ExistingRow[]>,
  row: StatementRow,
): boolean {
  const pool = candidates.get(rowSignature(row)) ?? [];
  const index = pool.findIndex(
    (existing) =>
      existing.balanceAfter == null ||
      row.balanceAfter == null ||
      existing.balanceAfter === row.balanceAfter,
  );
  if (index < 0) return false;

  pool.splice(index, 1);
  return true;
}

async function selectNewRows(bankAccountId: string, rows: StatementRow[]) {
  const candidates = await loadExistingRows(bankAccountId, rows);
  const newRows = rows.filter((row) => !takeMatchingExisting(candidates, row));
  return { newRows, duplicateCount: rows.length - newRows.length };
}

async function assertRowsOutsideLockedPeriod(newRows: StatementRow[]) {
  const lockedThrough = await getLockedThrough();
  if (!lockedThrough) return;

  const lockedRows = newRows.filter((row) => row.txnDate <= lockedThrough);
  if (lockedRows.length === 0) return;

  const earliest = lockedRows.map((row) => row.txnDate).sort()[0];
  throw new Error(
    `Period locked through ${lockedThrough}: ${lockedRows.length} new row(s) are dated on or before it (earliest ${earliest}). Nothing imported.`,
  );
}

function buildExternalKeys(bankAccountId: string, rows: StatementRow[]): string[] {
  const occurrences = new Map<string, number>();
  return rows.map((row) => {
    const base = `stmt|${bankAccountId}|${rowSignature(row)}|${row.balanceAfter ?? "-"}`;
    const occurrence = occurrences.get(base) ?? 0;
    occurrences.set(base, occurrence + 1);
    return `${base}|${occurrence}`;
  });
}

/** Distinct created_at values keep same-day rows in statement order for "latest balance" lookups. */
async function insertRows(bankAccountId: string, rows: StatementRow[]): Promise<string[]> {
  const keys = buildExternalKeys(bankAccountId, rows);
  const baseTime = Date.now();
  const insertedIds: string[] = [];

  for (let start = 0; start < rows.length; start += INSERT_CHUNK_SIZE) {
    const chunk = rows.slice(start, start + INSERT_CHUNK_SIZE).map((row, offset) => ({
      bankAccountId,
      txnDate: row.txnDate,
      description: row.description,
      amount: row.amount,
      side: row.side,
      balanceAfter: row.balanceAfter,
      category: "uncategorized" as const,
      externalKey: keys[start + offset],
      rawPayload: row.raw,
      createdAt: new Date(baseTime + start + offset),
    }));
    const inserted = await db
      .insert(bankTransactions)
      .values(chunk)
      .onConflictDoNothing({ target: bankTransactions.externalKey })
      .returning({ id: bankTransactions.id });
    insertedIds.push(...inserted.map((row) => row.id));
  }
  return insertedIds;
}

async function applyRulesAsProposals(insertedIds: string[], actorId: string) {
  try {
    const result = await applyBankRules(insertedIds, {
      proposedBy: actorId,
      allowAutoPost: false,
    });
    return { proposedByRule: result.proposed, rulesError: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { proposedByRule: 0, rulesError: message };
  }
}

async function countNeedsReview(insertedIds: string[]): Promise<number> {
  if (insertedIds.length === 0) return 0;
  return db.$count(
    bankTransactions,
    and(
      inArray(bankTransactions.id, insertedIds),
      eq(bankTransactions.category, "uncategorized"),
      isNull(bankTransactions.proposedCategory),
    ),
  );
}

/** Stores raw mutations only; rules may attach proposals, but nothing here posts a journal. */
export async function importStatement(
  input: ImportStatementInput,
): Promise<ImportStatementResult> {
  const bytes = decodeFile(input.fileBase64);
  const bank = await findActiveBank(input.bankCode);
  const format = detectStatementFormat(input.fileName, bytes);
  assertFormatMatchesBank(bank.code, format);

  const statement = parseStatement(format, bytes);
  assertParsedCleanly(statement);

  const { newRows, duplicateCount } = await selectNewRows(bank.id, statement.rows);
  await assertRowsOutsideLockedPeriod(newRows);

  const insertedIds = await insertRows(bank.id, newRows);
  const rules = await applyRulesAsProposals(insertedIds, input.actorId);

  return {
    bankCode: bank.code,
    format,
    imported: insertedIds.length,
    duplicates: duplicateCount + (newRows.length - insertedIds.length),
    proposedByRule: rules.proposedByRule,
    needsReview: await countNeedsReview(insertedIds),
    rulesError: rules.rulesError,
    balanceCheck: statement.balanceCheck,
    warnings: statement.warnings,
  };
}
