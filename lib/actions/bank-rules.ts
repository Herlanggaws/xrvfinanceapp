"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  actionError,
  actionOk,
  type ActionResult,
} from "@/lib/actions/result";
import { setBankRuleActive, updateBankRule } from "@/lib/services/bank-rules";
import { toRupiah } from "@/lib/money";

function optionalText(formData: FormData, key: string): string | null {
  return String(formData.get(key) ?? "").trim() || null;
}

function optionalRupiah(formData: FormData, key: string): number | null {
  const raw = optionalText(formData, key);
  if (raw == null) return null;
  if (!Number.isFinite(Number(raw.replace(/,/g, "")))) {
    throw new Error(`${key} must be a number`);
  }
  return toRupiah(raw);
}

function optionalSide(formData: FormData): "CR" | "DB" | null {
  const raw = optionalText(formData, "side");
  if (raw == null) return null;
  if (raw !== "CR" && raw !== "DB") throw new Error("Side must be CR or DB");
  return raw;
}

function revalidateBankRulePaths() {
  revalidatePath("/dashboard/bank/rules");
  revalidatePath("/dashboard/bank");
}

export async function updateBankRuleAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await updateBankRule({
      id: String(formData.get("id") ?? ""),
      bankAccountId: optionalText(formData, "bankAccountId"),
      side: optionalSide(formData),
      matchType: String(formData.get("matchType") ?? ""),
      pattern: String(formData.get("pattern") ?? ""),
      amountMin: optionalRupiah(formData, "amountMin"),
      amountMax: optionalRupiah(formData, "amountMax"),
      category: String(formData.get("category") ?? ""),
      matchedCustomerId: optionalText(formData, "matchedCustomerId"),
      priority: Number(formData.get("priority") ?? ""),
      autoPost: formData.get("autoPost") === "on",
    });
    revalidateBankRulePaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update bank rule");
  }
}

export async function setBankRuleActiveAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await setBankRuleActive({
      id: String(formData.get("id") ?? ""),
      active: String(formData.get("active") ?? "") === "true",
    });
    revalidateBankRulePaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update bank rule status");
  }
}
