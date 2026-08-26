"use server";

import { requireUser } from "@/lib/actions/auth";
import { exportInvoicesCsv } from "@/lib/services/invoices";

export async function exportInvoicesCsvAction(): Promise<string> {
  await requireUser();
  return exportInvoicesCsv();
}
