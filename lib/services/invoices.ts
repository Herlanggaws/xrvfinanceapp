import {
  and,
  asc,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { db } from "@/db";
import {
  bankTransactions,
  customers,
  invoicePayments,
  invoices,
  projects,
} from "@/db/schema";
import { toRupiah } from "@/lib/money";
import { assertPeriodOpen } from "@/lib/journal-guards";
import {
  postInvoiceIssueJournal,
  postPaymentJournal,
  type DbTransaction,
} from "@/lib/journals";
import {
  findJournalBySource,
  findPaymentJournal,
  reverseJournalEntry,
} from "@/lib/services/journals";
import { SYSTEM_ACTOR_ID } from "@/lib/system-actor";

export type ArAgingBucket = "0-30" | "31-60" | "61-90" | "90+";

export type InvoiceListSort =
  | "invoice"
  | "customer"
  | "period"
  | "amount"
  | "paid"
  | "status";

export type SortDir = "asc" | "desc";

export type ListInvoicesInput = {
  q?: string;
  paymentStatus?: "L" | "BL";
  includeVoided?: boolean;
  year?: number;
  month?: number;
  customerId?: string;
  projectCode?: string;
  aging?: ArAgingBucket;
  sort?: InvoiceListSort;
  dir?: SortDir;
  page?: number;
  pageSize?: number;
};

const AR_AGING_BUCKETS: ArAgingBucket[] = ["0-30", "31-60", "61-90", "90+"];

const INVOICE_LIST_SORTS: InvoiceListSort[] = [
  "invoice",
  "customer",
  "period",
  "amount",
  "paid",
  "status",
];

export function parseInvoiceListSort(
  value: string | undefined | null,
): InvoiceListSort | undefined {
  if (!value) return undefined;
  return INVOICE_LIST_SORTS.includes(value as InvoiceListSort)
    ? (value as InvoiceListSort)
    : undefined;
}

export function parseSortDir(
  value: string | undefined | null,
): SortDir | undefined {
  if (value === "asc" || value === "desc") return value;
  return undefined;
}

function invoiceListOrderBy(sort?: InvoiceListSort, dir?: SortDir) {
  const direction = dir ?? "asc";
  const order = direction === "desc" ? desc : asc;
  const tieBreak = desc(invoices.createdAt);

  switch (sort) {
    case "invoice":
      return [order(invoices.invoiceNumber), tieBreak];
    case "customer":
      return [
        order(
          sql`(select ${customers.name} from ${customers} where ${customers.id} = ${invoices.customerId})`,
        ),
        tieBreak,
      ];
    case "period":
      return [order(invoices.year), order(invoices.month), tieBreak];
    case "amount":
      return [order(invoices.amount), tieBreak];
    case "paid":
      return [order(invoices.amountPaid), tieBreak];
    case "status":
      return [order(invoices.paymentStatus), tieBreak];
    default:
      return [
        desc(invoices.year),
        desc(invoices.month),
        desc(invoices.createdAt),
      ];
  }
}

function invoiceAgeDaysSql() {
  return sql`greatest(
    0,
    current_date - coalesce(
      ${invoices.completedAt},
      (make_date(${invoices.year}, ${invoices.month}, 1) + interval '1 month' - interval '1 day')::date
    )
  )`;
}

function agingBucketCondition(aging: ArAgingBucket): SQL {
  const age = invoiceAgeDaysSql();
  switch (aging) {
    case "0-30":
      return sql`${age} between 0 and 30`;
    case "31-60":
      return sql`${age} between 31 and 60`;
    case "61-90":
      return sql`${age} between 61 and 90`;
    case "90+":
      return sql`${age} > 90`;
  }
}

export function parseArAgingBucket(
  value: string | undefined | null,
): ArAgingBucket | undefined {
  if (!value) return undefined;
  return AR_AGING_BUCKETS.includes(value as ArAgingBucket)
    ? (value as ArAgingBucket)
    : undefined;
}

export async function listInvoices(input: ListInvoicesInput = {}) {
  const pageSize = input.pageSize && input.pageSize > 0 ? input.pageSize : 25;
  const page = input.page && input.page > 0 ? input.page : 1;
  const where = buildInvoiceFilters({
    ...input,
    includeVoided: input.includeVoided ?? true,
  });

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(invoices)
    .where(where);

  const total = Number(countRow?.count ?? 0);
  const items = await db.query.invoices.findMany({
    where: where ?? undefined,
    orderBy: invoiceListOrderBy(input.sort, input.dir),
    limit: pageSize,
    offset: (page - 1) * pageSize,
    with: { customer: true, project: true },
  });

  return { items, total, page, pageSize };
}

export async function listInvoiceYears() {
  const rows = await db
    .selectDistinct({ year: invoices.year })
    .from(invoices)
    .orderBy(desc(invoices.year));
  return rows.map((r) => r.year);
}

export async function listInvoiceProjectCodes() {
  const rows = await db
    .selectDistinct({ code: projects.code })
    .from(invoices)
    .innerJoin(projects, eq(invoices.projectId, projects.id))
    .where(isNotNull(invoices.projectId))
    .orderBy(asc(projects.code));
  return rows.map((r) => r.code);
}

function buildInvoiceFilters(input: ListInvoicesInput): SQL | undefined {
  const conditions: SQL[] = [];

  if (!input.includeVoided || input.aging) {
    conditions.push(eq(invoices.isVoided, false));
  }
  if (input.paymentStatus) {
    conditions.push(eq(invoices.paymentStatus, input.paymentStatus));
  }
  if (input.year != null) {
    conditions.push(eq(invoices.year, input.year));
  }
  if (input.month != null) {
    conditions.push(eq(invoices.month, input.month));
  }
  if (input.customerId) {
    conditions.push(eq(invoices.customerId, input.customerId));
  }
  if (input.projectCode === "Unassigned" || input.projectCode === "") {
    conditions.push(isNull(invoices.projectId));
  } else if (input.projectCode) {
    conditions.push(
      sql`exists (select 1 from ${projects} where ${projects.id} = ${invoices.projectId} and ${projects.code} = ${input.projectCode})`,
    );
  }
  if (input.aging) {
    conditions.push(sql`${invoices.amount} > ${invoices.amountPaid}`);
    conditions.push(agingBucketCondition(input.aging));
  }
  if (input.q?.trim()) {
    const pattern = `%${input.q.trim()}%`;
    conditions.push(
      or(
        ilike(invoices.invoiceNumber, pattern),
        sql`exists (select 1 from ${customers} where ${customers.id} = ${invoices.customerId} and ${customers.name} ilike ${pattern})`,
      )!,
    );
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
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
  const createdBy = input.createdBy ?? SYSTEM_ACTOR_ID;

  if (
    !invoiceNumber ||
    !input.customerId ||
    !input.year ||
    !input.month ||
    amount <= 0
  ) {
    throw new Error("Missing required invoice fields");
  }

  const projectCode = input.projectCode?.trim() || "";

  return db.transaction(async (tx) => {
    let projectId: string | null = null;
    if (projectCode) {
      const existing = await tx.query.projects.findFirst({
        where: eq(projects.code, projectCode),
      });
      if (existing) {
        projectId = existing.id;
      } else {
        const [created] = await tx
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

    const [invoice] = await tx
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

    await postInvoiceIssueJournal(invoice, projectCode || null, createdBy, tx);
    return invoice;
  });
}

export async function recordPayment(
  input: {
    invoiceId: string;
    amount: number;
    taxWithheld?: number;
    paidAt: string;
    bankAccountId?: string | null;
    bankTransactionId?: string | null;
    notes?: string | null;
    createdBy?: string | null;
  },
  outerTx?: DbTransaction,
) {
  const amount = toRupiah(input.amount ?? 0);
  const taxWithheld = toRupiah(input.taxWithheld ?? 0);
  const createdBy = input.createdBy ?? SYSTEM_ACTOR_ID;
  const settlement = amount + taxWithheld;

  if (!input.invoiceId || settlement <= 0 || !input.paidAt) {
    throw new Error("Invalid payment");
  }
  if (amount < 0 || taxWithheld < 0) {
    throw new Error("Payment amounts cannot be negative");
  }
  await assertPeriodOpen(input.paidAt, outerTx ?? db);

  async function run(tx: DbTransaction) {
    const invoice = await tx.query.invoices.findFirst({
      where: eq(invoices.id, input.invoiceId),
    });
    if (!invoice || invoice.isVoided) throw new Error("Invoice not found");

    const remaining = invoice.amount - invoice.amountPaid;
    if (settlement > remaining) {
      throw new Error(
        `Payment exceeds remaining (${remaining}); bank + PPh = ${settlement}`,
      );
    }

    const [payment] = await tx
      .insert(invoicePayments)
      .values({
        invoiceId: input.invoiceId,
        amount,
        taxWithheld,
        paidAt: input.paidAt,
        bankAccountId: input.bankAccountId || null,
        bankTransactionId: input.bankTransactionId || null,
        notes: input.notes?.trim() || null,
        createdBy,
      })
      .returning();

    const amountPaid = await sumInvoiceSettled(input.invoiceId, tx);
    const paymentStatus = amountPaid >= invoice.amount ? "L" : "BL";

    const [updated] = await tx
      .update(invoices)
      .set({ amountPaid, paymentStatus, updatedAt: new Date() })
      .where(eq(invoices.id, input.invoiceId))
      .returning();

    await postPaymentJournal(
      { ...invoice, amountPaid, paymentStatus },
      payment.id,
      amount,
      input.paidAt,
      input.bankAccountId || null,
      createdBy,
      tx,
      taxWithheld,
    );

    return updated;
  }

  return outerTx ? run(outerTx) : db.transaction(run);
}

async function sumInvoiceSettled(invoiceId: string, tx: DbTransaction) {
  const paidRows = await tx
    .select({
      total: sql<number>`coalesce(sum(${invoicePayments.amount} + ${invoicePayments.taxWithheld}), 0)`,
    })
    .from(invoicePayments)
    .where(eq(invoicePayments.invoiceId, invoiceId));
  return toRupiah(paidRows[0]?.total ?? 0);
}

export async function deletePayment(paymentId: string, userId: string) {
  if (!paymentId) throw new Error("Missing payment");

  return db.transaction(async (tx) => {
    const payment = await tx.query.invoicePayments.findFirst({
      where: eq(invoicePayments.id, paymentId),
    });
    if (!payment) throw new Error("Payment not found");

    const invoice = await tx.query.invoices.findFirst({
      where: eq(invoices.id, payment.invoiceId),
    });
    if (!invoice) throw new Error("Invoice not found");
    if (invoice.isVoided) throw new Error("Cannot delete payment on voided invoice");
    await assertPeriodOpen(payment.paidAt, tx);

    const paymentJournal = await findPaymentJournal(payment, invoice, tx);
    if (paymentJournal) {
      await reverseJournalEntry(paymentJournal.id, userId, tx);
    }

    await tx.delete(invoicePayments).where(eq(invoicePayments.id, paymentId));

    const amountPaid = await sumInvoiceSettled(payment.invoiceId, tx);
    const paymentStatus = amountPaid >= invoice.amount ? "L" : "BL";

    const [updated] = await tx
      .update(invoices)
      .set({ amountPaid, paymentStatus, updatedAt: new Date() })
      .where(eq(invoices.id, payment.invoiceId))
      .returning();

    if (payment.bankTransactionId) {
      await tx
        .update(bankTransactions)
        .set({
          category: "uncategorized",
          matchedInvoiceId: null,
        })
        .where(eq(bankTransactions.id, payment.bankTransactionId));
    }

    return updated;
  });
}

export async function updateInvoice(
  id: string,
  input: {
    customerId?: string;
    year?: number;
    month?: number;
    amount?: number;
    cost?: number;
    notes?: string | null;
    completedAt?: string | null;
    orderStatus?: "NEW" | "REPEAT";
    projectCode?: string | null;
  },
  userId: string,
) {
  return db.transaction(async (tx) => {
    const invoice = await tx.query.invoices.findFirst({
      where: eq(invoices.id, id),
      with: { project: true },
    });
    if (!invoice) throw new Error("Invoice not found");
    if (invoice.isVoided) throw new Error("Cannot edit voided invoice");

    const hasPayments = invoice.amountPaid > 0;
    if (hasPayments) {
      const lockedChange =
        input.customerId !== undefined ||
        input.year !== undefined ||
        input.month !== undefined ||
        input.amount !== undefined ||
        input.completedAt !== undefined ||
        input.orderStatus !== undefined ||
        input.projectCode !== undefined;
      if (lockedChange) {
        throw new Error(
          "Invoice with payments: only cost and notes can be edited",
        );
      }

      const [updated] = await tx
        .update(invoices)
        .set({
          cost: input.cost != null ? toRupiah(input.cost) : invoice.cost,
          notes:
            input.notes !== undefined
              ? input.notes?.trim() || null
              : invoice.notes,
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, id))
        .returning();
      return updated;
    }

    let projectId = invoice.projectId;
    const projectCode = input.projectCode?.trim();
    if (input.projectCode !== undefined) {
      if (projectCode) {
        const existing = await tx.query.projects.findFirst({
          where: eq(projects.code, projectCode),
        });
        if (existing) {
          projectId = existing.id;
        } else {
          const [created] = await tx
            .insert(projects)
            .values({
              code: projectCode,
              name: projectCode,
              customerId: input.customerId ?? invoice.customerId,
            })
            .returning();
          projectId = created.id;
        }
      } else {
        projectId = null;
      }
    }

    const nextAmount =
      input.amount != null ? toRupiah(input.amount) : invoice.amount;
    const nextCost = input.cost != null ? toRupiah(input.cost) : invoice.cost;
    const nextYear = input.year ?? invoice.year;
    const nextMonth = input.month ?? invoice.month;
    const nextCompletedAt =
      input.completedAt !== undefined
        ? input.completedAt || null
        : invoice.completedAt;
    const nextCustomerId = input.customerId ?? invoice.customerId;

    const journalAffectingChange =
      nextAmount !== invoice.amount ||
      nextYear !== invoice.year ||
      nextMonth !== invoice.month ||
      nextCompletedAt !== invoice.completedAt ||
      projectId !== invoice.projectId;

    if (journalAffectingChange) {
      const issueEntry = await findJournalBySource("invoice_issue", id, tx);
      if (issueEntry) {
        await reverseJournalEntry(issueEntry.id, userId, tx);
      }
    }

    const [updated] = await tx
      .update(invoices)
      .set({
        customerId: nextCustomerId,
        year: nextYear,
        month: nextMonth,
        amount: nextAmount,
        cost: nextCost,
        notes:
          input.notes !== undefined
            ? input.notes?.trim() || null
            : invoice.notes,
        completedAt: nextCompletedAt,
        orderStatus: input.orderStatus ?? invoice.orderStatus,
        projectId,
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, id))
      .returning();

    if (journalAffectingChange) {
      const projectLabel =
        projectCode ??
        (invoice.project?.code || invoice.project?.name || null);
      await postInvoiceIssueJournal(updated, projectLabel, userId, tx);
    }

    return updated;
  });
}

export async function voidInvoice(invoiceId: string, userId: string) {
  if (!invoiceId) throw new Error("Missing invoice");

  return db.transaction(async (tx) => {
    const invoice = await tx.query.invoices.findFirst({
      where: eq(invoices.id, invoiceId),
    });
    if (!invoice) throw new Error("Invoice not found");
    if (invoice.isVoided) throw new Error("Invoice already voided");
    if (invoice.amountPaid > 0) {
      throw new Error("Remove all payments before voiding");
    }

    const issueEntry = await findJournalBySource("invoice_issue", invoiceId, tx);
    if (issueEntry) {
      await reverseJournalEntry(issueEntry.id, userId, tx);
    }

    const [row] = await tx
      .update(invoices)
      .set({ isVoided: true, updatedAt: new Date() })
      .where(eq(invoices.id, invoiceId))
      .returning();

    return row;
  });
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

export async function getArAging() {
  const age = invoiceAgeDaysSql();
  const bucket = sql<string>`case
    when ${age} <= 30 then '0-30'
    when ${age} <= 60 then '31-60'
    when ${age} <= 90 then '61-90'
    else '90+'
  end`;

  const rows = await db
    .select({
      bucket,
      count: sql<number>`count(*)::int`,
      amount: sql<number>`coalesce(sum(${invoices.amount} - ${invoices.amountPaid}), 0)`,
    })
    .from(invoices)
    .where(
      and(
        eq(invoices.isVoided, false),
        sql`${invoices.amount} > ${invoices.amountPaid}`,
      ),
    )
    .groupBy(bucket);

  const byBucket = new Map(
    rows.map((r) => [
      r.bucket as ArAgingBucket,
      { count: Number(r.count), amount: Number(r.amount) },
    ]),
  );

  return AR_AGING_BUCKETS.map((key) => ({
    bucket: key,
    count: byBucket.get(key)?.count ?? 0,
    amount: byBucket.get(key)?.amount ?? 0,
  }));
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
