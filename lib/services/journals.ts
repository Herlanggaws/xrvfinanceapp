import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, journalEntries, journalLines } from "@/db/schema";
import { createBalancedJournal } from "@/lib/journals";
import { toRupiah } from "@/lib/money";
import { HERMES_ACTOR_ID } from "@/lib/agent/auth";

export type ListJournalsInput = {
  q?: string;
  year?: number;
  month?: number;
  project?: string;
  page?: number;
  pageSize?: number;
};

export async function createJournal(input: {
  entryDate: string;
  refNumber?: string | null;
  memo?: string | null;
  projectLabel?: string | null;
  lines: Array<{
    accountCode: string;
    debit: number | string;
    credit: number | string;
  }>;
  createdBy?: string | null;
}) {
  const lines = input.lines.map((l) => ({
    accountCode: l.accountCode,
    debit: toRupiah(l.debit),
    credit: toRupiah(l.credit),
  }));

  return createBalancedJournal({
    entryDate: input.entryDate,
    refNumber: input.refNumber?.trim() || null,
    memo: input.memo?.trim() || null,
    projectLabel: input.projectLabel?.trim() || null,
    sourceType: "manual",
    createdBy: input.createdBy ?? HERMES_ACTOR_ID,
    lines,
  });
}

export async function getTrialBalance(year: number, month?: number) {
  const rows = month
    ? await db
        .select({
          code: accounts.code,
          name: accounts.name,
          statementType: accounts.statementType,
          debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
          credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
        })
        .from(journalLines)
        .innerJoin(
          journalEntries,
          eq(journalLines.journalEntryId, journalEntries.id),
        )
        .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
        .where(
          sql`${journalEntries.year} = ${year} and ${journalEntries.month} <= ${month}`,
        )
        .groupBy(accounts.code, accounts.name, accounts.statementType)
        .orderBy(accounts.code)
    : await db
        .select({
          code: accounts.code,
          name: accounts.name,
          statementType: accounts.statementType,
          debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
          credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
        })
        .from(journalLines)
        .innerJoin(
          journalEntries,
          eq(journalLines.journalEntryId, journalEntries.id),
        )
        .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
        .where(eq(journalEntries.year, year))
        .groupBy(accounts.code, accounts.name, accounts.statementType)
        .orderBy(accounts.code);

  return rows.map((r) => ({
    ...r,
    debit: Number(r.debit),
    credit: Number(r.credit),
    balance: Number(r.debit) - Number(r.credit),
  }));
}

export async function getProfitAndLoss(year: number) {
  const tb = await getTrialBalance(year);
  const revenue = tb
    .filter((r) => r.code.startsWith("41") || r.code.startsWith("71"))
    .reduce((s, r) => s + r.credit - r.debit, 0);
  const cogs = tb
    .filter((r) => r.code.startsWith("51"))
    .reduce((s, r) => s + r.debit - r.credit, 0);
  const expenses = tb
    .filter((r) => r.code.startsWith("61") || r.code.startsWith("72"))
    .reduce((s, r) => s + r.debit - r.credit, 0);
  const grossProfit = revenue - cogs;
  const operatingProfit = grossProfit - expenses;
  const pphFinal = Math.round(revenue * 0.005);
  const earningAfterTax = operatingProfit - pphFinal;

  return {
    revenue,
    cogs,
    grossProfit,
    expenses,
    operatingProfit,
    pphFinal,
    earningAfterTax,
  };
}

export async function getProjectPnl(year: number) {
  const rows = await db
    .select({
      project: sql<string>`coalesce(${journalEntries.projectLabel}, 'Unassigned')`,
      revenue: sql<number>`coalesce(sum(case when ${accounts.code} like '41%' then ${journalLines.credit} - ${journalLines.debit} else 0 end), 0)`,
      cost: sql<number>`coalesce(sum(case when ${accounts.code} like '51%' or ${accounts.code} like '61%' then ${journalLines.debit} - ${journalLines.credit} else 0 end), 0)`,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
    .where(eq(journalEntries.year, year))
    .groupBy(sql`coalesce(${journalEntries.projectLabel}, 'Unassigned')`)
    .orderBy(
      desc(
        sql`sum(case when ${accounts.code} like '41%' then ${journalLines.credit} - ${journalLines.debit} else 0 end)`,
      ),
    );

  return rows.map((r) => ({
    project: r.project,
    revenue: Number(r.revenue),
    cost: Number(r.cost),
    profit: Number(r.revenue) - Number(r.cost),
  }));
}

export async function listRecentJournals(limit = 50) {
  return db.query.journalEntries.findMany({
    orderBy: [desc(journalEntries.entryDate), desc(journalEntries.createdAt)],
    limit,
    with: {
      lines: {
        with: { account: true },
        orderBy: (lines, { asc }) => [asc(lines.lineNo)],
      },
    },
  });
}

function buildJournalFilters(input: ListJournalsInput) {
  const conditions = [];

  if (input.year != null) {
    conditions.push(eq(journalEntries.year, input.year));
  }
  if (input.month != null) {
    conditions.push(eq(journalEntries.month, input.month));
  }
  if (input.project === "Unassigned" || input.project === "") {
    conditions.push(isNull(journalEntries.projectLabel));
  } else if (input.project) {
    conditions.push(eq(journalEntries.projectLabel, input.project));
  }
  if (input.q?.trim()) {
    const pattern = `%${input.q.trim()}%`;
    conditions.push(
      or(
        ilike(journalEntries.refNumber, pattern),
        ilike(journalEntries.memo, pattern),
        ilike(journalEntries.projectLabel, pattern),
      )!,
    );
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

export async function listJournals(input: ListJournalsInput = {}) {
  const pageSize = input.pageSize && input.pageSize > 0 ? input.pageSize : 20;
  const page = input.page && input.page > 0 ? input.page : 1;
  const where = buildJournalFilters(input);

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(journalEntries)
    .where(where);

  const total = Number(countRow?.count ?? 0);
  const items = await db.query.journalEntries.findMany({
    where: where ?? undefined,
    orderBy: [desc(journalEntries.entryDate), desc(journalEntries.createdAt)],
    limit: pageSize,
    offset: (page - 1) * pageSize,
    with: {
      lines: {
        with: { account: true },
        orderBy: (lines, { asc }) => [asc(lines.lineNo)],
      },
    },
  });

  return { items, total, page, pageSize };
}

export async function listJournalProjectLabels() {
  const rows = await db
    .selectDistinct({ projectLabel: journalEntries.projectLabel })
    .from(journalEntries)
    .orderBy(journalEntries.projectLabel);

  return rows.map((r) => r.projectLabel);
}

const DELETABLE_SOURCE_TYPES = new Set(["manual", "excel_jurnal"]);

export function isJournalDeletable(sourceType: string | null | undefined) {
  if (sourceType == null || sourceType === "") return true;
  return DELETABLE_SOURCE_TYPES.has(sourceType);
}

export async function deleteJournal(journalId: string) {
  const entry = await db.query.journalEntries.findFirst({
    where: eq(journalEntries.id, journalId),
  });

  if (!entry) {
    throw new Error("Journal not found");
  }

  if (!isJournalDeletable(entry.sourceType)) {
    throw new Error(
      `Cannot delete journal with source "${entry.sourceType}". Reverse it or fix the source document instead.`,
    );
  }

  await db.delete(journalEntries).where(eq(journalEntries.id, journalId));
  return entry;
}
