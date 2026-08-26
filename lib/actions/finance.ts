"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  createCustomer,
  updateCustomer,
} from "@/lib/services/customers";
import {
  createInvoice,
  getDashboardStats as getDashboardStatsService,
  recordPayment,
  voidInvoice,
} from "@/lib/services/invoices";
import { listBankAccounts as listBankAccountsService } from "@/lib/services/bank";
import { toRupiah } from "@/lib/money";

export async function createCustomerAction(formData: FormData) {
  await requireUser();
  await createCustomer({
    name: String(formData.get("name") ?? ""),
    notes: String(formData.get("notes") ?? "") || null,
  });
  revalidatePath("/dashboard/customers");
}

export async function updateCustomerAction(formData: FormData) {
  await requireUser();
  await updateCustomer({
    id: String(formData.get("id") ?? ""),
    name: String(formData.get("name") ?? ""),
    notes: String(formData.get("notes") ?? "") || null,
  });
  revalidatePath("/dashboard/customers");
}

export async function createInvoiceAction(formData: FormData) {
  const user = await requireUser();
  await createInvoice({
    invoiceNumber: String(formData.get("invoiceNumber") ?? ""),
    customerId: String(formData.get("customerId") ?? ""),
    projectCode: String(formData.get("projectCode") ?? "").trim() || null,
    year: Number(formData.get("year")),
    month: Number(formData.get("month")),
    amount: toRupiah(formData.get("amount") as string),
    cost: toRupiah(formData.get("cost") as string),
    orderStatus: String(formData.get("orderStatus") ?? "NEW") as
      | "NEW"
      | "REPEAT",
    notes: String(formData.get("notes") ?? "").trim() || null,
    completedAt: String(formData.get("completedAt") ?? "") || null,
    createdBy: user.id,
  });
  revalidatePath("/dashboard/invoices");
  revalidatePath("/dashboard");
}

export async function recordPaymentAction(formData: FormData) {
  const user = await requireUser();
  const invoiceId = String(formData.get("invoiceId") ?? "");
  await recordPayment({
    invoiceId,
    amount: toRupiah(formData.get("amount") as string),
    paidAt: String(formData.get("paidAt") ?? ""),
    bankAccountId: String(formData.get("bankAccountId") ?? "") || null,
    notes: String(formData.get("notes") ?? "").trim() || null,
    createdBy: user.id,
  });
  revalidatePath("/dashboard/invoices");
  revalidatePath(`/dashboard/invoices/${invoiceId}`);
  revalidatePath("/dashboard");
}

export async function voidInvoiceAction(formData: FormData) {
  await requireUser();
  await voidInvoice(String(formData.get("invoiceId") ?? ""));
  revalidatePath("/dashboard/invoices");
  revalidatePath("/dashboard");
}

export async function getDashboardStats() {
  await requireUser();
  return getDashboardStatsService();
}

export async function listBankAccounts() {
  return listBankAccountsService();
}
