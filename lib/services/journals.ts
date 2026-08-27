import { and, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  invoicePayments,
  invoices,
  journalEntries,
  journalLines,
} from "@/db/schema";
import {
  createBalancedJournal,
  type DbExecutor,
  type DbTransaction,
} from "@/lib/journals";
import { toRupiah } from "@/lib/money";
import { HERMES_ACTOR_ID } from "@/lib/agent/auth";
import { getSettings } from "@/lib/services/settings";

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

export async function getProfitAndLoss(year: number, month?: number) {
  const tb = await getTrialBalance(year, month);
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
  const settings = await getSettings();
  const pphFinal = Math.round(revenue * (settings.pphRateBps / 10000));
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

export type BalanceSheetLine = {
  code: string;
  name: string;
  amount: number;
  isComputed?: boolean;
};

export async function getBalanceSheet(year: number, month?: number) {
  const [tb, pnl] = await Promise.all([
    getTrialBalance(year, month),
    getProfitAndLoss(year, month),
  ]);

  const assets: BalanceSheetLine[] = [];
  const liabilities: BalanceSheetLine[] = [];
  const equity: BalanceSheetLine[] = [];

  for (const row of tb) {
    if (row.statementType !== "BS") continue;
    const prefix = row.code.charAt(0);
    if (prefix === "1") {
      const amount = row.debit - row.credit;
      if (amount === 0) continue;
      assets.push({ code: row.code, name: row.name, amount });
    } else if (prefix === "2") {
      const amount = row.credit - row.debit;
      if (amount === 0) continue;
      liabilities.push({ code: row.code, name: row.name, amount });
    } else if (prefix === "3") {
      // Current-year earnings are plugged from P&L; skip the COA hold account.
      if (row.code === "3100-99-0230") continue;
      const amount = row.credit - row.debit;
      if (amount === 0) continue;
      equity.push({ code: row.code, name: row.name, amount });
    }
  }

  if (pnl.pphFinal !== 0) {
    liabilities.push({
      code: "PPH",
      name: "PPh Final terutang (computed)",
      amount: pnl.pphFinal,
      isComputed: true,
    });
  }

  if (pnl.earningAfterTax !== 0) {
    equity.push({
      code: "CYE",
      name: "Laba tahun berjalan (computed)",
      amount: pnl.earningAfterTax,
      isComputed: true,
    });
  }

  const totalAssets = assets.reduce((s, r) => s + r.amount, 0);
  const totalLiabilities = liabilities.reduce((s, r) => s + r.amount, 0);
  const totalEquity = equity.reduce((s, r) => s + r.amount, 0);
  const liabilitiesPlusEquity = totalLiabilities + totalEquity;
  const balanced = Math.abs(totalAssets - liabilitiesPlusEquity) <= 1;

  return {
    assets,
    liabilities,
    equity,
    totals: {
      assets: totalAssets,
      liabilities: totalLiabilities,
      equity: totalEquity,
      liabilitiesPlusEquity,
    },
    balanced,
  };
}

export async function getProjectPnl(year: number, month?: number) {
  const periodFilter =
    month != null
      ? sql`${journalEntries.year} = ${year} and ${journalEntries.month} <= ${month}`
      : eq(journalEntries.year, year);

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
    .where(periodFilter)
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

function escapeCsvValue(value: string) {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export async function exportJournalsCsv(input: {
  year?: number;
  month?: number;
} = {}) {
  const conditions = [];
  if (input.year != null) {
    conditions.push(eq(journalEntries.year, input.year));
  }
  if (input.month != null) {
    conditions.push(sql`${journalEntries.month} <= ${input.month}`);
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      entryDate: journalEntries.entryDate,
      refNumber: journalEntries.refNumber,
      memo: journalEntries.memo,
      projectLabel: journalEntries.projectLabel,
      accountCode: accounts.code,
      accountName: accounts.name,
      debit: journalLines.debit,
      credit: journalLines.credit,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
    .where(where)
    .orderBy(
      journalEntries.entryDate,
      journalEntries.createdAt,
      journalLines.lineNo,
    );

  const header = [
    "entry_date",
    "ref_number",
    "memo",
    "project",
    "account_code",
    "account_name",
    "debit",
    "credit",
  ];

  return [
    header.join(","),
    ...rows.map((r) =>
      [
        r.entryDate,
        escapeCsvValue(r.refNumber ?? ""),
        escapeCsvValue(r.memo ?? ""),
        escapeCsvValue(r.projectLabel ?? ""),
        escapeCsvValue(r.accountCode),
        escapeCsvValue(r.accountName),
        r.debit,
        r.credit,
      ].join(","),
    ),
  ].join("\n");
}

export async function exportTrialBalanceCsv(year: number, month?: number) {
  const rows = await getTrialBalance(year, month);
  const header = ["code", "name", "statement_type", "debit", "credit", "balance"];

  return [
    header.join(","),
    ...rows.map((r) =>
      [
        escapeCsvValue(r.code),
        escapeCsvValue(r.name),
        r.statementType,
        r.debit,
        r.credit,
        r.balance,
      ].join(","),
    ),
  ].join("\n");
}

export async function exportProfitAndLossCsv(year: number, month?: number) {
  const pnl = await getProfitAndLoss(year, month);
  const rows: Array<[string, number]> = [
    ["revenue", pnl.revenue],
    ["cogs", pnl.cogs],
    ["gross_profit", pnl.grossProfit],
    ["expenses", pnl.expenses],
    ["operating_profit", pnl.operatingProfit],
    ["pph_final", pnl.pphFinal],
    ["earning_after_tax", pnl.earningAfterTax],
  ];

  return [
    "line,amount",
    ...rows.map(([line, amount]) => `${line},${amount}`),
  ].join("\n");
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

type JournalEntry = typeof journalEntries.$inferSelect;
type InvoicePayment = typeof invoicePayments.$inferSelect;
type Invoice = typeof invoices.$inferSelect;

const AR_ACCOUNT_CODE = "1100-99-0121";

export async function findExistingReversal(
  entryId: string,
  executor: DbExecutor = db,
) {
  return executor.query.journalEntries.findFirst({
    where: eq(journalEntries.reversesEntryId, entryId),
  });
}

export async function isJournalAlreadyReversed(
  entryId: string,
  executor: DbExecutor = db,
) {
  const reversal = await findExistingReversal(entryId, executor);
  return reversal != null;
}

export function isJournalReversible(entry: JournalEntry) {
  if (entry.sourceType === "reversal") return false;
  return true;
}

export async function findJournalBySource(
  sourceType: string,
  sourceId: string,
  executor: DbExecutor = db,
) {
  return executor.query.journalEntries.findFirst({
    where: and(
      eq(journalEntries.sourceType, sourceType),
      eq(journalEntries.sourceId, sourceId),
    ),
    with: {
      lines: {
        with: { account: true },
        orderBy: (lines, { asc }) => [asc(lines.lineNo)],
      },
    },
  });
}

export async function findPaymentJournal(
  payment: InvoicePayment,
  invoice: Invoice,
  executor: DbExecutor = db,
) {
  const byPaymentId = await findJournalBySource(
    "invoice_payment",
    payment.id,
    executor,
  );
  if (byPaymentId) return byPaymentId;

  const legacyCandidates = await executor.query.journalEntries.findMany({
    where: and(
      eq(journalEntries.sourceType, "invoice_payment"),
      eq(journalEntries.sourceId, invoice.id),
      eq(journalEntries.entryDate, payment.paidAt),
    ),
    with: {
      lines: {
        with: { account: true },
        orderBy: (lines, { asc }) => [asc(lines.lineNo)],
      },
    },
  });

  for (const candidate of legacyCandidates) {
    const alreadyReversed = await isJournalAlreadyReversed(candidate.id, executor);
    if (alreadyReversed) continue;

    const arLine = candidate.lines.find((l) => l.account.code === AR_ACCOUNT_CODE);
    const settlement = payment.amount + (payment.taxWithheld ?? 0);
    if (arLine?.credit === settlement) {
      return candidate;
    }
  }

  return null;
}

export async function findReversalsForEntries(entryIds: string[]) {
  if (entryIds.length === 0) return new Map<string, string>();

  const rows = await db.query.journalEntries.findMany({
    where: inArray(journalEntries.reversesEntryId, entryIds),
    columns: { id: true, reversesEntryId: true },
  });

  const map = new Map<string, string>();
  for (const row of rows) {
    if (row.reversesEntryId) {
      map.set(row.reversesEntryId, row.id);
    }
  }
  return map;
}

export async function reverseJournalEntry(
  entryId: string,
  userId: string,
  tx?: DbTransaction,
) {
  async function run(executor: DbExecutor) {
    const original = await executor.query.journalEntries.findFirst({
      where: eq(journalEntries.id, entryId),
      with: {
        lines: {
          with: { account: true },
          orderBy: (lines, { asc }) => [asc(lines.lineNo)],
        },
      },
    });

    if (!original) {
      throw new Error("Journal not found");
    }

    if (original.sourceType === "reversal") {
      throw new Error("Cannot reverse a reversal entry");
    }

    const existingReversal = await findExistingReversal(entryId, executor);
    if (existingReversal) {
      throw new Error("Journal already reversed");
    }

    return createBalancedJournal(
      {
        entryDate: original.entryDate,
        refNumber: original.refNumber,
        projectLabel: original.projectLabel,
        projectId: original.projectId,
        memo: `Reverse: ${original.memo ?? original.refNumber ?? entryId}`,
        sourceType: "reversal",
        reversesEntryId: original.id,
        createdBy: userId,
        lines: original.lines.map((line) => ({
          accountCode: line.account.code,
          debit: line.credit,
          credit: line.debit,
        })),
      },
      executor as DbTransaction,
    );
  }

  if (tx) {
    return run(tx);
  }
  return db.transaction(async (innerTx) => run(innerTx));
}
