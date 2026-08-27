import { and, count, desc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { bankAccounts, bankTransactions } from "@/db/schema";
import { toRupiah } from "@/lib/money";
import { createBalancedJournal } from "@/lib/journals";
import { recordPayment } from "@/lib/services/invoices";
import { HERMES_ACTOR_ID } from "@/lib/agent/auth";

function parseSide(raw: string): "CR" | "DB" {
  const v = raw.trim().toUpperCase();
  if (v === "CR" || v === "C" || v === "KREDIT" || v === "CREDIT") return "CR";
  return "DB";
}

function normalizeDate(raw: string): string | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const month = dmy[2].padStart(2, "0");
    let year = dmy[3];
    if (year.length === 2) year = `20${year}`;
    return `${year}-${month}-${day}`;
  }

  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return null;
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

  let imported = 0;
  let skippedDuplicates = 0;
  let skippedInvalid = 0;

  for (const line of lines) {
    if (/tanggal|date|txn/i.test(line) && /jumlah|amount|mutasi/i.test(line)) {
      skippedInvalid += 1;
      continue;
    }

    const parts = line.includes("\t")
      ? line.split("\t")
      : line.split(",").map((p) => p.replace(/^"|"$/g, ""));

    if (parts.length < 3) {
      skippedInvalid += 1;
      continue;
    }

    const txnDateRaw = parts[0]?.trim();
    const description = parts[1]?.trim() ?? "";
    const amountRaw = parts[2]?.trim() ?? "0";
    const sideRaw = parts[3]?.trim() ?? (Number(amountRaw) >= 0 ? "CR" : "DB");

    const txnDate = normalizeDate(txnDateRaw);
    if (!txnDate) {
      skippedInvalid += 1;
      continue;
    }

    const amount = Math.abs(toRupiah(amountRaw));
    if (amount === 0) {
      skippedInvalid += 1;
      continue;
    }

    const side = parseSide(sideRaw);
    const externalKey = `${input.bankAccountId}|${txnDate}|${side}|${amount}|${description.slice(0, 80)}`;

    try {
      await db.insert(bankTransactions).values({
        bankAccountId: input.bankAccountId,
        txnDate,
        description,
        amount,
        side,
        category: "uncategorized",
        externalKey,
        rawPayload: line,
      });
      imported += 1;
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        skippedDuplicates += 1;
      } else {
        skippedInvalid += 1;
      }
    }
  }

  return { imported, skippedDuplicates, skippedInvalid };
}

export async function categorizeBankTransaction(input: {
  id: string;
  category:
    | "invoice_payment"
    | "transfer"
    | "fee"
    | "cogs"
    | "other"
    | "interest"
    | "tax"
    | "uncategorized";
  matchedInvoiceId?: string | null;
}): Promise<{ ok: true; warning?: string }> {
  await db
    .update(bankTransactions)
    .set({
      category: input.category,
      matchedInvoiceId: input.matchedInvoiceId || null,
    })
    .where(eq(bankTransactions.id, input.id));

  if (input.category === "invoice_payment" && input.matchedInvoiceId) {
    const txn = await db.query.bankTransactions.findFirst({
      where: eq(bankTransactions.id, input.id),
    });
    if (txn && txn.side === "CR") {
      await recordPayment({
        invoiceId: input.matchedInvoiceId,
        amount: txn.amount,
        paidAt: txn.txnDate,
        bankAccountId: txn.bankAccountId,
        bankTransactionId: txn.id,
        notes: `Matched bank txn ${txn.id}`,
        createdBy: HERMES_ACTOR_ID,
      });
    }
  }

  let warning: string | undefined;

  if (input.category === "fee" || input.category === "cogs") {
    const txn = await db.query.bankTransactions.findFirst({
      where: eq(bankTransactions.id, input.id),
    });
    if (txn && txn.side === "DB") {
      const bank = await db.query.bankAccounts.findFirst({
        where: eq(bankAccounts.id, txn.bankAccountId),
      });
      const bankCode =
        bank?.code === "BTN"
          ? "1100-99-0112"
          : bank?.code === "KAS"
            ? "1100-99-0111"
            : "1100-99-0113";
      const expenseCode =
        input.category === "fee" ? "7200-99-0112" : "5100-99-0112";
      try {
        await createBalancedJournal({
          entryDate: txn.txnDate,
          refNumber: txn.description.slice(0, 120),
          memo: `Bank ${input.category}`,
          sourceType: "bank_txn",
          sourceId: txn.id,
          createdBy: HERMES_ACTOR_ID,
          lines: [
            { accountCode: expenseCode, debit: txn.amount, credit: 0 },
            { accountCode: bankCode, debit: 0, credit: txn.amount },
          ],
        });
      } catch (err) {
        warning =
          err instanceof Error
            ? `Categorized, but journal failed: ${err.message}`
            : "Categorized, but journal failed (COA may be incomplete)";
      }
    }
  }

  return warning ? { ok: true, warning } : { ok: true };
}
