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
  recordBankRuleApproval,
  type ApplyBankRulesResult,
} from "@/lib/services/bank-rules";
import {
  isBankTxnCategory,
  type BankTxnCategory,
} from "@/lib/bank-categories";
import { toRupiah } from "@/lib/money";

function formatRulesMessage(rules: ApplyBankRulesResult & { error?: string }) {
  const parts: string[] = [];
  if (rules.proposed > 0) parts.push(`${rules.proposed} matched a rule`);
  if (rules.autoPosted > 0) parts.push(`${rules.autoPosted} auto-posted`);
  if (rules.autoPostFailures.length > 0) {
    const first = rules.autoPostFailures[0];
    parts.push(
      `${rules.autoPostFailures.length} auto-post failed (${first.error})`,
    );
  }
  if (rules.error) parts.push(`rules not applied: ${rules.error}`);
  return parts.join(" · ");
}

function formatImportMessage(result: {
  imported: number;
  skippedDuplicates: number;
  skippedInvalid: number;
  rules: ApplyBankRulesResult & { error?: string };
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
  const rulesMessage = formatRulesMessage(result.rules);
  if (rulesMessage) parts.push(rulesMessage);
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
    await recordBankRuleApproval({
      transactionId: String(formData.get("id") ?? ""),
      category,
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
