"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  actionError,
  actionOk,
  type ActionResult,
} from "@/lib/actions/result";
import {
  categorizeBankTransaction,
  getUnreconciledCount as getUnreconciledCountService,
  importBankTransactions,
} from "@/lib/services/bank";
import {
  isBankTxnCategory,
  type BankTxnCategory,
} from "@/lib/bank-categories";
import { toRupiah } from "@/lib/money";

function formatImportMessage(result: {
  imported: number;
  skippedDuplicates: number;
  skippedInvalid: number;
}) {
  const parts: string[] = [];
  if (result.imported > 0) {
    parts.push(
      `Imported ${result.imported} row${result.imported === 1 ? "" : "s"}`,
    );
  }
  if (result.skippedDuplicates > 0) {
    parts.push(
      `${result.skippedDuplicates} duplicate${result.skippedDuplicates === 1 ? "" : "s"} skipped`,
    );
  }
  if (result.skippedInvalid > 0) {
    parts.push(
      `${result.skippedInvalid} invalid row${result.skippedInvalid === 1 ? "" : "s"} skipped`,
    );
  }
  if (parts.length === 0) {
    return "No rows imported";
  }
  return parts.join(" · ");
}

export async function importBankTransactionsAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    const result = await importBankTransactions({
      bankAccountId: String(formData.get("bankAccountId") ?? ""),
      csv: String(formData.get("csv") ?? ""),
    });
    revalidatePath("/dashboard/bank");
    return actionOk(formatImportMessage(result));
  } catch (error) {
    return actionError(error, "Failed to import bank transactions");
  }
}

export async function categorizeBankTxnAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const rawCategory = String(formData.get("category") ?? "uncategorized");
    const category: BankTxnCategory = isBankTxnCategory(rawCategory)
      ? rawCategory
      : "uncategorized";
    const taxWithheldRaw = String(formData.get("taxWithheld") ?? "").trim();
    const result = await categorizeBankTransaction({
      id: String(formData.get("id") ?? ""),
      category,
      matchedInvoiceId: String(formData.get("matchedInvoiceId") ?? "") || null,
      taxWithheld: taxWithheldRaw ? toRupiah(taxWithheldRaw) : undefined,
      actorId: user.id,
    });
    revalidatePath("/dashboard/bank");
    revalidatePath("/dashboard/invoices");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/journals");
    return actionOk(result.warning);
  } catch (error) {
    return actionError(error, "Failed to categorize transaction");
  }
}

export async function getUnreconciledCount() {
  return getUnreconciledCountService();
}
