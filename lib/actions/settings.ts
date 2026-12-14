"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  actionError,
  actionOk,
  type ActionResult,
} from "@/lib/actions/result";
import { updateSettings } from "@/lib/services/settings";

export async function updateSettingsAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();

    const defaultYearRaw = String(formData.get("defaultYear") ?? "").trim();
    let defaultYear: number | null = null;
    if (defaultYearRaw) {
      defaultYear = Number(defaultYearRaw);
      if (!Number.isFinite(defaultYear)) {
        throw new Error("Default year must be a number");
      }
    }

    const pphPercentRaw = String(formData.get("pphPercent") ?? "").trim();
    const pphPercent = Number(pphPercentRaw);
    if (!Number.isFinite(pphPercent)) {
      throw new Error("PPh rate must be a number");
    }
    const pphRateBps = Math.round(pphPercent * 100);

    await updateSettings({
      companyName: String(formData.get("companyName") ?? ""),
      defaultYear,
      pphRateBps,
      lockedThrough: String(formData.get("lockedThrough") ?? "").trim() || null,
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard/reports");
    revalidatePath("/dashboard/invoices");
    revalidatePath("/dashboard/journals");
    revalidatePath("/dashboard/export");
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to save settings");
  }
}
