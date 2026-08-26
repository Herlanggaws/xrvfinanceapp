"use server";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import { invoices, customers } from "@/db/schema";
import { requireUser } from "@/lib/actions/auth";

export async function exportInvoicesCsvAction(): Promise<string> {
  await requireUser();

  const rows = await db
    .select({
      invoiceNumber: invoices.invoiceNumber,
      customer: customers.name,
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
    .leftJoin(customers, sql`${customers.id} = ${invoices.customerId}`)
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

  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [
        csv(r.invoiceNumber),
        csv(r.customer ?? ""),
        r.year,
        r.month,
        r.amount,
        r.amountPaid,
        r.cost,
        r.paymentStatus,
        r.orderStatus,
        csv(r.notes ?? ""),
      ].join(","),
    ),
  ];

  return lines.join("\n");
}

function csv(value: string) {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
