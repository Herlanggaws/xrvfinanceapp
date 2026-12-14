"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  actionError,
  actionOk,
  type ActionResult,
} from "@/lib/actions/result";
import {
  createJournal,
  deleteJournal,
  exportGeneralLedgerCsv,
  getBalanceSheet as getBalanceSheetService,
  getGeneralLedger as getGeneralLedgerService,
  getProfitAndLoss as getProfitAndLossService,
  getProjectPnl as getProjectPnlService,
  getTrialBalance as getTrialBalanceService,
  listJournalProjectLabels as listJournalProjectLabelsService,
  listJournals as listJournalsService,
  listRecentJournals as listRecentJournalsService,
  reverseJournalEntry,
  type GeneralLedgerInput,
  type ListJournalsInput,
} from "@/lib/services/journals";
import { toRupiah } from "@/lib/money";

export async function createManualJournalAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const linesRaw = String(formData.get("lines") ?? "[]");
    const parsed = JSON.parse(linesRaw) as Array<{
      accountCode: string;
      debit: number | string;
      credit: number | string;
    }>;

    await createJournal({
      entryDate: String(formData.get("entryDate") ?? ""),
      refNumber: String(formData.get("refNumber") ?? "").trim() || null,
      memo: String(formData.get("memo") ?? "").trim() || null,
      projectLabel: String(formData.get("projectLabel") ?? "").trim() || null,
      lines: parsed.map((l) => ({
        accountCode: l.accountCode,
        debit: toRupiah(l.debit),
        credit: toRupiah(l.credit),
      })),
      createdBy: user.id,
    });

    revalidatePath("/dashboard/journals");
    revalidatePath("/dashboard/reports");
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to post journal");
  }
}

export async function getTrialBalance(year: number, month?: number) {
  await requireUser();
  return getTrialBalanceService(year, month);
}

export async function getProfitAndLoss(year: number, month?: number) {
  await requireUser();
  return getProfitAndLossService(year, month);
}

export async function getBalanceSheet(year: number, month?: number) {
  await requireUser();
  return getBalanceSheetService(year, month);
}

export async function getProjectPnl(year: number, month?: number) {
  await requireUser();
  return getProjectPnlService(year, month);
}

export async function getGeneralLedger(input: GeneralLedgerInput) {
  await requireUser();
  return getGeneralLedgerService(input);
}

export async function listRecentJournals(limit = 50) {
  await requireUser();
  return listRecentJournalsService(limit);
}

export async function listJournals(input: ListJournalsInput = {}) {
  await requireUser();
  return listJournalsService(input);
}

export async function listJournalProjectLabels() {
  await requireUser();
  return listJournalProjectLabelsService();
}

export async function deleteJournalAction(
  formData: FormData,
): Promise<import("@/lib/actions/result").ActionResult> {
  try {
    await requireUser();
    const journalId = String(formData.get("journalId") ?? "").trim();
    if (!journalId) {
      return { ok: false, error: "Journal id is required" };
    }

    await deleteJournal(journalId);
    revalidatePath("/dashboard/journals");
    revalidatePath("/dashboard/reports");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to delete journal",
    };
  }
}

export async function reverseJournalAction(
  formData: FormData,
): Promise<import("@/lib/actions/result").ActionResult> {
  try {
    const user = await requireUser();
    const journalId = String(formData.get("journalId") ?? "").trim();
    if (!journalId) {
      return { ok: false, error: "Journal id is required" };
    }

    await reverseJournalEntry(journalId, user.id);
    revalidatePath("/dashboard/journals");
    revalidatePath("/dashboard/reports");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to reverse journal",
    };
  }
}
