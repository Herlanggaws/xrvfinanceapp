import { desc, eq, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import {
  invoicePayments,
  invoices,
  projects,
} from "@/db/schema";
import { toRupiah } from "@/lib/money";
import { postInvoiceIssueJournal, postPaymentJournal } from "@/lib/journals";
import { HERMES_ACTOR_ID } from "@/lib/agent/auth";

export async function listInvoices(limit = 100) {
  return db.query.invoices.findMany({
    orderBy: [desc(invoices.year), desc(invoices.month), desc(invoices.createdAt)],
    with: { customer: true, project: true },
    limit,
  });
}

export async function getInvoice(id: string) {
  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, id),
    with: {
      customer: true,
      project: true,
      payments: {
        orderBy: (p, { desc: d }) => [d(p.paidAt)],
        with: { bankAccount: true },
      },
    },
  });
  if (!invoice) throw new Error("Invoice not found");
  return invoice;
}

export async function createInvoice(input: {
  invoiceNumber: string;
  customerId: string;
  year: number;
  month: number;
  amount: number;
  cost?: number;
  orderStatus?: "NEW" | "REPEAT";
  notes?: string | null;
  completedAt?: string | null;
  projectCode?: string | null;
  createdBy?: string | null;
}) {
  const invoiceNumber = input.invoiceNumber.trim();
  const amount = toRupiah(input.amount);
  const cost = toRupiah(input.cost ?? 0);
  const orderStatus = input.orderStatus ?? "NEW";
  const createdBy = input.createdBy ?? HERMES_ACTOR_ID;

  if (
    !invoiceNumber ||
    !input.customerId ||
    !input.year ||
    !input.month ||
    amount <= 0
  ) {
    throw new Error("Missing required invoice fields");
  }

  let projectId: string | null = null;
  const projectCode = input.projectCode?.trim() || "";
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
          customerId: input.customerId,
        })
        .returning();
      projectId = created.id;
    }
  }

  const [invoice] = await db
    .insert(invoices)
    .values({
      invoiceNumber,
      year: input.year,
      month: input.month,
      customerId: input.customerId,
      projectId,
      amount,
      cost,
      amountPaid: 0,
      paymentStatus: "BL",
      orderStatus,
      notes: input.notes?.trim() || null,
      completedAt: input.completedAt || null,
      createdBy,
    })
    .returning();

  try {
    await postInvoiceIssueJournal(invoice, projectCode || null, createdBy);
  } catch (err) {
    console.error("Journal post skipped:", err);
  }

  return invoice;
}

export async function recordPayment(input: {
  invoiceId: string;
  amount: number;
  paidAt: string;
  bankAccountId?: string | null;
  notes?: string | null;
  createdBy?: string | null;
}) {
  const amount = toRupiah(input.amount);
  const createdBy = input.createdBy ?? HERMES_ACTOR_ID;

  if (!input.invoiceId || amount <= 0 || !input.paidAt) {
    throw new Error("Invalid payment");
  }

  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, input.invoiceId),
  });
  if (!invoice || invoice.isVoided) throw new Error("Invoice not found");

  await db.insert(invoicePayments).values({
    invoiceId: input.invoiceId,
    amount,
    paidAt: input.paidAt,
    bankAccountId: input.bankAccountId || null,
    notes: input.notes?.trim() || null,
    createdBy,
  });

  const paidRows = await db
    .select({ total: sum(invoicePayments.amount) })
    .from(invoicePayments)
    .where(eq(invoicePayments.invoiceId, input.invoiceId));

  const amountPaid = toRupiah(paidRows[0]?.total ?? 0);
  const paymentStatus = amountPaid >= invoice.amount ? "L" : "BL";

  const [updated] = await db
    .update(invoices)
    .set({ amountPaid, paymentStatus, updatedAt: new Date() })
    .where(eq(invoices.id, input.invoiceId))
    .returning();

  await postPaymentJournal(
    { ...invoice, amountPaid, paymentStatus },
    amount,
    input.paidAt,
    input.bankAccountId || null,
    createdBy,
  ).catch((err) => console.error("Payment journal skipped:", err));

  return updated;
}

export async function voidInvoice(invoiceId: string) {
  if (!invoiceId) throw new Error("Missing invoice");
  const [row] = await db
    .update(invoices)
    .set({ isVoided: true, updatedAt: new Date() })
    .where(eq(invoices.id, invoiceId))
    .returning();
  if (!row) throw new Error("Invoice not found");
  return row;
}

export async function getDashboardStats() {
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

export async function exportInvoicesCsv() {
  const rows = await db
    .select({
      invoiceNumber: invoices.invoiceNumber,
      customer: sql<string>`(select name from customers where id = ${invoices.customerId})`,
      year: invoices.year,
      month: invoices.month,
      amount: invoices.amount,
      amountPaid: invoices.amountPaid,
      cost: invoices.cost,
      paymentStatus: invoices.paymentStatus,
      orderStatus: invoices.orderStatus,
      notes: invoices.notes,
    })
    .from(invoices)
    .where(sql`${invoices.isVoided} = false`)
    .orderBy(invoices.year, invoices.month, invoices.invoiceNumber);

  const header = [
    "invoice_number",
    "customer",
    "year",
    "month",
    "amount",
    "amount_paid",
    "cost",
    "payment_status",
    "order_status",
    "notes",
  ];

  const escape = (value: string) => {
    if (value.includes(",") || value.includes('"') || value.includes("\n")) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };

  return [
    header.join(","),
    ...rows.map((r) =>
      [
        escape(r.invoiceNumber),
        escape(r.customer ?? ""),
        r.year,
        r.month,
        r.amount,
        r.amountPaid,
        r.cost,
        r.paymentStatus,
        r.orderStatus,
        escape(r.notes ?? ""),
      ].join(","),
    ),
  ].join("\n");
}
