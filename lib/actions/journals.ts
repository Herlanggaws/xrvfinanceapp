"use server";

import { desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { accounts, journalEntries, journalLines } from "@/db/schema";
import { requireUser } from "@/lib/actions/auth";
import { createBalancedJournal } from "@/lib/journals";
import { toRupiah } from "@/lib/money";

export async function createManualJournalAction(formData: FormData) {
  const user = await requireUser();
  const entryDate = String(formData.get("entryDate") ?? "");
  const refNumber = String(formData.get("refNumber") ?? "").trim() || null;
  const memo = String(formData.get("memo") ?? "").trim() || null;
  const projectLabel =
    String(formData.get("projectLabel") ?? "").trim() || null;

  const linesRaw = String(formData.get("lines") ?? "[]");
  const parsed = JSON.parse(linesRaw) as Array<{
    accountCode: string;
    debit: number | string;
    credit: number | string;
  }>;

  const lines = parsed.map((l) => ({
    accountCode: l.accountCode,
    debit: toRupiah(l.debit),
    credit: toRupiah(l.credit),
  }));

  await createBalancedJournal({
    entryDate,
    refNumber,
    memo,
    projectLabel,
    sourceType: "manual",
    createdBy: user.id,
    lines,
  });

  revalidatePath("/dashboard/journals");
  revalidatePath("/dashboard/reports");
}

export async function getTrialBalance(year: number, month?: number) {
  await requireUser();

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
  await requireUser();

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
    .orderBy(desc(sql`sum(case when ${accounts.code} like '41%' then ${journalLines.credit} - ${journalLines.debit} else 0 end)`));

  return rows.map((r) => ({
    project: r.project,
    revenue: Number(r.revenue),
    cost: Number(r.cost),
    profit: Number(r.revenue) - Number(r.cost),
  }));
}

export async function listRecentJournals(limit = 50) {
  await requireUser();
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
