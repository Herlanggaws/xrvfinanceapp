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
    return actionOk(
      result.imported === 0
        ? "No new rows imported (duplicates may have been skipped)"
        : undefined,
    );
  } catch (error) {
    return actionError(error, "Failed to import bank transactions");
  }
}

export async function categorizeBankTxnAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    const result = await categorizeBankTransaction({
      id: String(formData.get("id") ?? ""),
      category: String(formData.get("category") ?? "uncategorized") as
        | "invoice_payment"
        | "transfer"
        | "fee"
        | "cogs"
        | "other"
        | "interest"
        | "tax"
        | "uncategorized",
      matchedInvoiceId: String(formData.get("matchedInvoiceId") ?? "") || null,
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
