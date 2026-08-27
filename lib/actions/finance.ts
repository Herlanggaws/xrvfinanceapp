"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  actionError,
  actionOk,
  type ActionResult,
} from "@/lib/actions/result";
import {
  createCustomer,
  softDeleteCustomer,
  updateCustomer,
} from "@/lib/services/customers";
import {
  createInvoice,
  deletePayment,
  getArAging as getArAgingService,
  getDashboardStats as getDashboardStatsService,
  listInvoiceYears as listInvoiceYearsService,
  listInvoices as listInvoicesService,
  recordPayment,
  updateInvoice,
  voidInvoice,
  type ListInvoicesInput,
} from "@/lib/services/invoices";
import { listBankAccounts as listBankAccountsService } from "@/lib/services/bank";
import { toRupiah } from "@/lib/money";

export async function createCustomerAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await createCustomer({
      name: String(formData.get("name") ?? ""),
      notes: String(formData.get("notes") ?? "") || null,
    });
    revalidatePath("/dashboard/customers");
    revalidatePath("/dashboard/invoices");
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to create customer");
  }
}

export async function updateCustomerAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await updateCustomer({
      id: String(formData.get("id") ?? ""),
      name: String(formData.get("name") ?? ""),
      notes: String(formData.get("notes") ?? "") || null,
    });
    revalidatePath("/dashboard/customers");
    revalidatePath("/dashboard/invoices");
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update customer");
  }
}

export async function softDeleteCustomerAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await softDeleteCustomer(String(formData.get("id") ?? ""));
    revalidatePath("/dashboard/customers");
    revalidatePath("/dashboard/invoices");
    revalidatePath("/dashboard/projects");
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to delete customer");
  }
}

export async function createInvoiceAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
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
    revalidatePath("/dashboard/journals");
    revalidatePath("/dashboard/reports");
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to create invoice");
  }
}

export async function recordPaymentAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const invoiceId = String(formData.get("invoiceId") ?? "");
    await recordPayment({
      invoiceId,
      amount: toRupiah(formData.get("amount") as string),
      taxWithheld: formData.has("taxWithheld")
        ? toRupiah(formData.get("taxWithheld") as string)
        : 0,
      paidAt: String(formData.get("paidAt") ?? ""),
      bankAccountId: String(formData.get("bankAccountId") ?? "") || null,
      notes: String(formData.get("notes") ?? "").trim() || null,
      createdBy: user.id,
    });
    revalidatePath("/dashboard/invoices");
    revalidatePath(`/dashboard/invoices/${invoiceId}`);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/journals");
    revalidatePath("/dashboard/reports");
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to record payment");
  }
}

export async function voidInvoiceAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const invoiceId = String(formData.get("invoiceId") ?? "");
    await voidInvoice(invoiceId, user.id);
    revalidatePath("/dashboard/invoices");
    revalidatePath(`/dashboard/invoices/${invoiceId}`);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/journals");
    revalidatePath("/dashboard/reports");
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to void invoice");
  }
}

export async function deletePaymentAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const paymentId = String(formData.get("paymentId") ?? "");
    const invoiceId = String(formData.get("invoiceId") ?? "");
    await deletePayment(paymentId, user.id);
    revalidatePath("/dashboard/invoices");
    revalidatePath(`/dashboard/invoices/${invoiceId}`);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/journals");
    revalidatePath("/dashboard/reports");
    revalidatePath("/dashboard/bank");
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to delete payment");
  }
}

export async function updateInvoiceAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const id = String(formData.get("id") ?? "");
    await updateInvoice(
      id,
      {
        customerId: String(formData.get("customerId") ?? "") || undefined,
        year: formData.get("year") ? Number(formData.get("year")) : undefined,
        month: formData.get("month")
          ? Number(formData.get("month"))
          : undefined,
        amount: formData.has("amount")
          ? toRupiah(formData.get("amount") as string)
          : undefined,
        cost: formData.has("cost")
          ? toRupiah(formData.get("cost") as string)
          : undefined,
        notes: formData.has("notes")
          ? String(formData.get("notes") ?? "").trim() || null
          : undefined,
        completedAt: formData.has("completedAt")
          ? String(formData.get("completedAt") ?? "") || null
          : undefined,
        orderStatus:
          formData.has("orderStatus") &&
          (formData.get("orderStatus") === "NEW" ||
            formData.get("orderStatus") === "REPEAT")
            ? (formData.get("orderStatus") as "NEW" | "REPEAT")
            : undefined,
        projectCode: formData.has("projectCode")
          ? String(formData.get("projectCode") ?? "").trim() || null
          : undefined,
      },
      user.id,
    );
    revalidatePath("/dashboard/invoices");
    revalidatePath(`/dashboard/invoices/${id}`);
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/journals");
    revalidatePath("/dashboard/reports");
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update invoice");
  }
}

export async function getDashboardStats() {
  await requireUser();
  return getDashboardStatsService();
}

export async function getArAging() {
  await requireUser();
  return getArAgingService();
}

export async function listBankAccounts() {
  await requireUser();
  return listBankAccountsService();
}

export async function listInvoices(input: ListInvoicesInput = {}) {
  await requireUser();
  return listInvoicesService(input);
}

export async function listInvoiceYears() {
  await requireUser();
  return listInvoiceYearsService();
}
