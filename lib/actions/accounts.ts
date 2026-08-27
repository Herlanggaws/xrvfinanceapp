"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  actionError,
  actionOk,
  type ActionResult,
} from "@/lib/actions/result";
import {
  createAccount,
  setAccountActive,
  updateAccount,
} from "@/lib/services/accounts";

function revalidateAccountPaths() {
  revalidatePath("/dashboard/accounts");
  revalidatePath("/dashboard/journals");
  revalidatePath("/dashboard/bank/accounts");
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard/reports");
}

export async function createAccountAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await createAccount({
      code: String(formData.get("code") ?? ""),
      name: String(formData.get("name") ?? ""),
      statementType: String(formData.get("statementType") ?? "") as "BS" | "LR",
      isHeader: formData.get("isHeader") === "on" || formData.get("isHeader") === "true",
      parentCode: String(formData.get("parentCode") ?? "") || null,
    });
    revalidateAccountPaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to create account");
  }
}

export async function updateAccountAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await updateAccount({
      id: String(formData.get("id") ?? ""),
      name: String(formData.get("name") ?? ""),
      statementType: String(formData.get("statementType") ?? "") as "BS" | "LR",
      isHeader: formData.get("isHeader") === "on" || formData.get("isHeader") === "true",
      parentCode: String(formData.get("parentCode") ?? "") || null,
    });
    revalidateAccountPaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update account");
  }
}

export async function setAccountActiveAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await setAccountActive({
      id: String(formData.get("id") ?? ""),
      isActive: String(formData.get("isActive") ?? "") === "true",
    });
    revalidateAccountPaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update account status");
  }
}
