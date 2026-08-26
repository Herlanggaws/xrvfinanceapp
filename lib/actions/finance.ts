"use server";

import { eq, sql, sum } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import {
  bankAccounts,
  customers,
  invoicePayments,
  invoices,
  projects,
} from "@/db/schema";
import { toRupiah } from "@/lib/money";
import { requireUser } from "@/lib/actions/auth";
import { postInvoiceIssueJournal, postPaymentJournal } from "@/lib/journals";

export async function createCustomerAction(formData: FormData) {
  await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim() || null;
  if (!name) throw new Error("Name is required");

  await db.insert(customers).values({ name, notes });
  revalidatePath("/dashboard/customers");
}

export async function updateCustomerAction(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim() || null;
  if (!id || !name) throw new Error("Invalid customer");

  await db
    .update(customers)
    .set({ name, notes, updatedAt: new Date() })
    .where(eq(customers.id, id));
  revalidatePath("/dashboard/customers");
}

export async function createInvoiceAction(formData: FormData) {
  const user = await requireUser();
  const invoiceNumber = String(formData.get("invoiceNumber") ?? "").trim();
  const customerId = String(formData.get("customerId") ?? "");
  const projectCode = String(formData.get("projectCode") ?? "").trim();
  const year = Number(formData.get("year"));
  const month = Number(formData.get("month"));
  const amount = toRupiah(formData.get("amount") as string);
  const cost = toRupiah(formData.get("cost") as string);
  const orderStatus = String(formData.get("orderStatus") ?? "NEW") as
    | "NEW"
    | "REPEAT";
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const completedAt = String(formData.get("completedAt") ?? "") || null;

  if (!invoiceNumber || !customerId || !year || !month || amount <= 0) {
    throw new Error("Missing required invoice fields");
  }

  let projectId: string | null = null;
  if (projectCode) {
    const existing = await db.query.projects.findFirst({
      where: eq(projects.code, projectCode),
    });
    if (existing) {
      projectId = existing.id;
    } else {
      const [created] = await db
        .insert(projects)
        .values({
          code: projectCode,
          name: projectCode,
          customerId,
        })
        .returning();
      projectId = created.id;
    }
  }

  await db
    .insert(invoices)
    .values({
      invoiceNumber,
      year,
      month,
      customerId,
      projectId,
      amount,
      cost,
      amountPaid: 0,
      paymentStatus: "BL",
      orderStatus,
      notes,
      completedAt,
      createdBy: user.id,
    })
    .returning()
    .then(async ([invoice]) => {
      try {
        await postInvoiceIssueJournal(invoice, projectCode || null, user.id);
      } catch (err) {
        console.error("Journal post skipped:", err);
      }
    });

  revalidatePath("/dashboard/invoices");
  revalidatePath("/dashboard");
}

export async function recordPaymentAction(formData: FormData) {
  const user = await requireUser();
  const invoiceId = String(formData.get("invoiceId") ?? "");
  const amount = toRupiah(formData.get("amount") as string);
  const paidAt = String(formData.get("paidAt") ?? "");
  const bankAccountId = String(formData.get("bankAccountId") ?? "") || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!invoiceId || amount <= 0 || !paidAt) {
    throw new Error("Invalid payment");
  }

  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, invoiceId),
  });
  if (!invoice || invoice.isVoided) throw new Error("Invoice not found");

  await db.insert(invoicePayments).values({
    invoiceId,
    amount,
    paidAt,
    bankAccountId,
    notes,
    createdBy: user.id,
  });

  const paidRows = await db
    .select({ total: sum(invoicePayments.amount) })
    .from(invoicePayments)
    .where(eq(invoicePayments.invoiceId, invoiceId));

  const amountPaid = toRupiah(paidRows[0]?.total ?? 0);
  const paymentStatus = amountPaid >= invoice.amount ? "L" : "BL";

  await db
    .update(invoices)
    .set({ amountPaid, paymentStatus, updatedAt: new Date() })
    .where(eq(invoices.id, invoiceId));

  await postPaymentJournal(
    { ...invoice, amountPaid, paymentStatus },
    amount,
    paidAt,
    bankAccountId,
    user.id,
  ).catch((err) => console.error("Payment journal skipped:", err));

  revalidatePath("/dashboard/invoices");
  revalidatePath(`/dashboard/invoices/${invoiceId}`);
  revalidatePath("/dashboard");
}

export async function voidInvoiceAction(formData: FormData) {
  await requireUser();
  const invoiceId = String(formData.get("invoiceId") ?? "");
  if (!invoiceId) throw new Error("Missing invoice");

  await db
    .update(invoices)
    .set({ isVoided: true, updatedAt: new Date() })
    .where(eq(invoices.id, invoiceId));

  revalidatePath("/dashboard/invoices");
  revalidatePath("/dashboard");
}

export async function getDashboardStats() {
  await requireUser();

  const [totals] = await db
    .select({
      invoiced: sql<number>`coalesce(sum(case when ${invoices.isVoided} = false then ${invoices.amount} else 0 end), 0)`,
      paid: sql<number>`coalesce(sum(case when ${invoices.isVoided} = false then ${invoices.amountPaid} else 0 end), 0)`,
      cost: sql<number>`coalesce(sum(case when ${invoices.isVoided} = false then ${invoices.cost} else 0 end), 0)`,
    })
    .from(invoices);

  const openAr = Number(totals.invoiced) - Number(totals.paid);

  const monthly = await db
    .select({
      year: invoices.year,
      month: invoices.month,
      amount: sql<number>`coalesce(sum(${invoices.amount}), 0)`,
    })
    .from(invoices)
    .where(eq(invoices.isVoided, false))
    .groupBy(invoices.year, invoices.month)
    .orderBy(invoices.year, invoices.month);

  return {
    invoiced: Number(totals.invoiced),
    paid: Number(totals.paid),
    outstanding: openAr,
    cost: Number(totals.cost),
    monthly: monthly.map((m) => ({
      label: `${m.year}-${String(m.month).padStart(2, "0")}`,
      amount: Number(m.amount),
    })),
  };
}

export async function listBankAccounts() {
  return db.select().from(bankAccounts).orderBy(bankAccounts.name);
}
