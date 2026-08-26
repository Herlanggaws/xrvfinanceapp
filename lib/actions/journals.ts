"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  createJournal,
  getProfitAndLoss as getProfitAndLossService,
  getProjectPnl as getProjectPnlService,
  getTrialBalance as getTrialBalanceService,
  listRecentJournals as listRecentJournalsService,
} from "@/lib/services/journals";
import { toRupiah } from "@/lib/money";

export async function createManualJournalAction(formData: FormData) {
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
}

export async function getTrialBalance(year: number, month?: number) {
  await requireUser();
  return getTrialBalanceService(year, month);
}

export async function getProfitAndLoss(year: number) {
  await requireUser();
  return getProfitAndLossService(year);
}

export async function getProjectPnl(year: number) {
  await requireUser();
  return getProjectPnlService(year);
}

export async function listRecentJournals(limit = 50) {
  await requireUser();
  return listRecentJournalsService(limit);
}
