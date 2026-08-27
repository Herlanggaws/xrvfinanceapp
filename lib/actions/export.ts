"use server";

import { requireUser } from "@/lib/actions/auth";
import { exportInvoicesCsv } from "@/lib/services/invoices";
import {
  exportJournalsCsv,
  exportProfitAndLossCsv,
  exportTrialBalanceCsv,
} from "@/lib/services/journals";

export async function exportInvoicesCsvAction(): Promise<string> {
  await requireUser();
  return exportInvoicesCsv();
}

export async function exportJournalsCsvAction(input: {
  year?: number;
  month?: number;
} = {}): Promise<string> {
  await requireUser();
  return exportJournalsCsv(input);
}

export async function exportTrialBalanceCsvAction(
  year: number,
  month?: number,
): Promise<string> {
  await requireUser();
  return exportTrialBalanceCsv(year, month);
}

export async function exportProfitAndLossCsvAction(
  year: number,
  month?: number,
): Promise<string> {
  await requireUser();
  return exportProfitAndLossCsv(year, month);
}
