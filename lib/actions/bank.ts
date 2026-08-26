"use server";

import { and, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  bankAccounts,
  bankTransactions,
  invoicePayments,
  invoices,
} from "@/db/schema";
import { requireUser } from "@/lib/actions/auth";
import { toRupiah } from "@/lib/money";
import { recordPaymentAction } from "@/lib/actions/finance";
import { createBalancedJournal } from "@/lib/journals";

function parseSide(raw: string): "CR" | "DB" {
  const v = raw.trim().toUpperCase();
  if (v === "CR" || v === "C" || v === "KREDIT" || v === "CREDIT") return "CR";
  return "DB";
}

export async function importBankTransactionsAction(formData: FormData) {
  await requireUser();
  const bankAccountId = String(formData.get("bankAccountId") ?? "");
  const csv = String(formData.get("csv") ?? "");
  if (!bankAccountId || !csv.trim()) throw new Error("Missing import data");

  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let imported = 0;
  for (const line of lines) {
    if (/tanggal|date|txn/i.test(line) && /jumlah|amount|mutasi/i.test(line)) {
      continue;
    }

    const parts = line.includes("\t")
      ? line.split("\t")
      : line.split(",").map((p) => p.replace(/^"|"$/g, ""));

    if (parts.length < 3) continue;

    const txnDateRaw = parts[0]?.trim();
    const description = parts[1]?.trim() ?? "";
    const amountRaw = parts[2]?.trim() ?? "0";
    const sideRaw = parts[3]?.trim() ?? (Number(amountRaw) >= 0 ? "CR" : "DB");

    const txnDate = normalizeDate(txnDateRaw);
    if (!txnDate) continue;

    const amount = Math.abs(toRupiah(amountRaw));
    if (amount === 0) continue;

    const side = parseSide(sideRaw);
    const externalKey = `${bankAccountId}|${txnDate}|${side}|${amount}|${description.slice(0, 80)}`;

    try {
      await db.insert(bankTransactions).values({
        bankAccountId,
        txnDate,
        description,
        amount,
        side,
        category: "uncategorized",
        externalKey,
        rawPayload: line,
      });
      imported += 1;
    } catch {
      // skip duplicates
    }
  }

  revalidatePath("/dashboard/bank");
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

export async function categorizeBankTxnAction(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const category = String(formData.get("category") ?? "uncategorized") as
    | "invoice_payment"
    | "transfer"
    | "fee"
    | "cogs"
    | "other"
    | "interest"
    | "tax"
    | "uncategorized";
  const matchedInvoiceId =
    String(formData.get("matchedInvoiceId") ?? "") || null;

  await db
    .update(bankTransactions)
    .set({ category, matchedInvoiceId })
    .where(eq(bankTransactions.id, id));

  if (category === "invoice_payment" && matchedInvoiceId) {
    const txn = await db.query.bankTransactions.findFirst({
      where: eq(bankTransactions.id, id),
    });
    if (txn && txn.side === "CR") {
      const fd = new FormData();
      fd.set("invoiceId", matchedInvoiceId);
      fd.set("amount", String(txn.amount));
      fd.set("paidAt", txn.txnDate);
      fd.set("bankAccountId", txn.bankAccountId);
      fd.set("notes", `Matched bank txn ${txn.id}`);
      await recordPaymentAction(fd);
    }
  }

  if (category === "fee" || category === "cogs") {
    const txn = await db.query.bankTransactions.findFirst({
      where: eq(bankTransactions.id, id),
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
        category === "fee" ? "7200-99-0112" : "5100-99-0112";
      try {
        await createBalancedJournal({
          entryDate: txn.txnDate,
          refNumber: txn.description.slice(0, 120),
          memo: `Bank ${category}`,
          sourceType: "bank_txn",
          sourceId: txn.id,
          lines: [
            { accountCode: expenseCode, debit: txn.amount, credit: 0 },
            { accountCode: bankCode, debit: 0, credit: txn.amount },
          ],
        });
      } catch {
        // COA may be incomplete during early setup
      }
    }
  }

  revalidatePath("/dashboard/bank");
}

export async function getUnreconciledCount() {
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(bankTransactions)
    .where(eq(bankTransactions.category, "uncategorized"));
  return Number(row?.count ?? 0);
}
