"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  categorizeBankTransaction,
  getUnreconciledCount as getUnreconciledCountService,
  importBankTransactions,
} from "@/lib/services/bank";

export async function importBankTransactionsAction(formData: FormData) {
  await requireUser();
  await importBankTransactions({
    bankAccountId: String(formData.get("bankAccountId") ?? ""),
    csv: String(formData.get("csv") ?? ""),
  });
  revalidatePath("/dashboard/bank");
}

export async function categorizeBankTxnAction(formData: FormData) {
  await requireUser();
  await categorizeBankTransaction({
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
}

export async function getUnreconciledCount() {
  return getUnreconciledCountService();
}
