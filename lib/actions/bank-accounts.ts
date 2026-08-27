"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  actionError,
  actionOk,
  type ActionResult,
} from "@/lib/actions/result";
import {
  createBankAccount,
  setBankAccountActive,
  updateBankAccount,
} from "@/lib/services/bank";

function revalidateBankAccountPaths() {
  revalidatePath("/dashboard/bank");
  revalidatePath("/dashboard/bank/accounts");
  revalidatePath("/dashboard/invoices");
  revalidatePath("/dashboard/settings");
}

export async function createBankAccountAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await createBankAccount({
      code: String(formData.get("code") ?? ""),
      name: String(formData.get("name") ?? ""),
      accountNumber: String(formData.get("accountNumber") ?? "") || null,
      coaAccountId: String(formData.get("coaAccountId") ?? "") || null,
    });
    revalidateBankAccountPaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to create bank account");
  }
}

export async function updateBankAccountAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await updateBankAccount({
      id: String(formData.get("id") ?? ""),
      name: String(formData.get("name") ?? ""),
      accountNumber: String(formData.get("accountNumber") ?? "") || null,
      coaAccountId: String(formData.get("coaAccountId") ?? "") || null,
    });
    revalidateBankAccountPaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update bank account");
  }
}

export async function setBankAccountActiveAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await setBankAccountActive({
      id: String(formData.get("id") ?? ""),
      isActive: String(formData.get("isActive") ?? "") === "true",
    });
    revalidateBankAccountPaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update bank account status");
  }
}
