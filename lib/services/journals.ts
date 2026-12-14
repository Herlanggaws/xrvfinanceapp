import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";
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
import { assertPeriodOpen } from "@/lib/journal-guards";
import { toRupiah } from "@/lib/money";
import { SYSTEM_ACTOR_ID } from "@/lib/system-actor";
import { getSettings } from "@/lib/services/settings";

const LABA_BERJALAN_CODE = "3100-99-0230";
const ACCUM_DEP_PREFIX = "1100-99-022";
const GROSS_FA_CODES = [
  "1100-99-0211",
  "1100-99-0212",
  "1100-99-0213",
  "1100-99-0214",
] as const;
const BANK_ASSET_CODES = new Set([
  "1100-99-0111",
  "1100-99-0112",
  "1100-99-0113",
]);

function periodThroughFilter(year: number, month?: number) {
  if (month == null) {
    return or(
      lt(journalEntries.year, year),
      eq(journalEntries.year, year),
    )!;
  }
  return or(
    lt(journalEntries.year, year),
    and(eq(journalEntries.year, year), sql`${journalEntries.month} <= ${month}`),
  )!;
}

function periodActivityFilter(year: number, month?: number) {
  if (month == null) {
    return eq(journalEntries.year, year);
  }
  return and(
    eq(journalEntries.year, year),
    sql`${journalEntries.month} <= ${month}`,
  );
}

function beforePeriodFilter(year: number, month?: number) {
  if (month == null) {
    return lt(journalEntries.year, year);
  }
  return or(
    lt(journalEntries.year, year),
    and(eq(journalEntries.year, year), lt(journalEntries.month, month)),
  )!;
}

function isContraAsset(code: string) {
  return code.startsWith(ACCUM_DEP_PREFIX);
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseIsoDate(value?: string) {
  if (!value || !ISO_DATE_RE.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return value;
}

export type ListJournalsInput = {
  q?: string;
  year?: number;
  month?: number;
  dateFrom?: string;
  dateTo?: string;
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
    createdBy: input.createdBy ?? SYSTEM_ACTOR_ID,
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

export type BalanceSheetWarning = {
  code: string;
  severity: "warning" | "info";
  message: string;
};

export type TrialBalanceRow = {
  code: string;
  name: string;
  statementType: "BS" | "LR";
  debit: number;
  credit: number;
  balance: number;
};

/** Cumulative balances through period end (includes prior years). */
export async function getCumulativeBalances(
  year: number,
  month?: number,
): Promise<TrialBalanceRow[]> {
  const rows = await db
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
    .where(periodThroughFilter(year, month))
    .groupBy(accounts.code, accounts.name, accounts.statementType)
    .orderBy(accounts.code);

  return rows.map((r) => ({
    ...r,
    statementType: r.statementType as "BS" | "LR",
    debit: Number(r.debit),
    credit: Number(r.credit),
    balance: Number(r.debit) - Number(r.credit),
  }));
}

/** Uncleared P&L net (credit − debit) for years before `year`. */
export async function getPriorYearUnclearedEarnings(year: number) {
  const rows = await db
    .select({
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
      and(lt(journalEntries.year, year), eq(accounts.statementType, "LR")),
    );

  const debit = Number(rows[0]?.debit ?? 0);
  const credit = Number(rows[0]?.credit ?? 0);
  return credit - debit;
}

/** Equity-normal balance on Laba Berjalan (credit − debit). Often holds partial prior-year close from Excel import. */
export async function getLabaBerjalanEquityBalance(
  year: number,
  month?: number,
) {
  const rows = await db
    .select({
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
      and(
        eq(accounts.code, LABA_BERJALAN_CODE),
        periodThroughFilter(year, month),
      ),
    );

  const debit = Number(rows[0]?.debit ?? 0);
  const credit = Number(rows[0]?.credit ?? 0);
  return credit - debit;
}

/** Prior-year earnings not yet in Laba Ditahan, net of partial close already in Laba Berjalan. */
export async function getAdjustedPriorYearUnclearedEarnings(
  year: number,
  month?: number,
) {
  const [prior, labaBerjalan] = await Promise.all([
    getPriorYearUnclearedEarnings(year),
    getLabaBerjalanEquityBalance(year, month),
  ]);
  return prior + labaBerjalan;
}

function buildBalanceSheetWarnings(
  assets: BalanceSheetLine[],
  liabilities: BalanceSheetLine[],
  priorYearEarnings: number,
): BalanceSheetWarning[] {
  const warnings: BalanceSheetWarning[] = [];

  for (const line of assets) {
    if (isContraAsset(line.code)) continue;
    if (line.amount < 0) {
      const kind = BANK_ASSET_CODES.has(line.code) ? "Bank/kas" : "Aset";
      warnings.push({
        code: `credit-balance:${line.code}`,
        severity: "warning",
        message: `${kind} ${line.code} ${line.name} bersaldo kredit (${line.amount}). Cek opening plug, rekonsiliasi, atau salah klasifikasi.`,
      });
    }
  }

  for (const line of liabilities) {
    if (line.isComputed) continue;
    if (line.amount < 0) {
      warnings.push({
        code: `debit-balance:${line.code}`,
        severity: "warning",
        message: `Liabilitas ${line.code} ${line.name} bersaldo debit (${line.amount}).`,
      });
    }
  }

  const accum = assets.filter((l) => isContraAsset(l.code) && l.amount !== 0);
  const hasGrossFa = assets.some(
    (l) => GROSS_FA_CODES.includes(l.code as (typeof GROSS_FA_CODES)[number]) && l.amount > 0,
  );
  if (accum.length > 0 && !hasGrossFa) {
    warnings.push({
      code: "fa-accum-without-cost",
      severity: "warning",
      message:
        "Ada akumulasi depresiasi tanpa saldo aset tetap kotor. Capitalize cost historis atau reverse depresiasi yang salah.",
    });
  }

  for (const grossCode of GROSS_FA_CODES) {
    const accumCode = grossCode.replace("-021", "-022");
    const costLine = assets.find((l) => l.code === grossCode);
    const accumLine = assets.find((l) => l.code === accumCode);
    if (!costLine || !accumLine || costLine.amount <= 0) continue;

    const netBook = costLine.amount + accumLine.amount;
    if (netBook < 0) {
      warnings.push({
        code: `fa-over-depreciated:${grossCode}`,
        severity: "warning",
        message: `${costLine.name} over-depreciated (net book ${netBook.toLocaleString("id-ID")}). Stop atau koreksi jurnal depresiasi.`,
      });
    } else if (netBook === 0) {
      warnings.push({
        code: `fa-fully-depreciated:${grossCode}`,
        severity: "info",
        message: `${costLine.name} sudah fully depreciated (net book Rp 0). Jangan posting depresiasi bulan berikutnya kecuali ada penambahan cost.`,
      });
    }
  }

  if (priorYearEarnings !== 0) {
    warnings.push({
      code: "prior-year-unclosed",
      severity: "info",
      message: `Laba/rugi tahun lalu belum ditutup ke Laba Ditahan (Rp ${Math.abs(priorYearEarnings).toLocaleString("id-ID")}). Sudah di-plug di ekuitas; jalankan year-close untuk membersihkannya.`,
    });
  }

  return warnings;
}

export async function getBalanceSheet(year: number, month?: number) {
  const [cum, pnl, priorYearEarnings, labaBerjalanEquity] = await Promise.all([
    getCumulativeBalances(year, month),
    getProfitAndLoss(year, month),
    getPriorYearUnclearedEarnings(year),
    getLabaBerjalanEquityBalance(year, month),
  ]);

  const adjustedPriorYearEarnings = priorYearEarnings + labaBerjalanEquity;

  const assets: BalanceSheetLine[] = [];
  const liabilities: BalanceSheetLine[] = [];
  const equity: BalanceSheetLine[] = [];

  for (const row of cum) {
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
      if (row.code === LABA_BERJALAN_CODE) continue;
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

  if (adjustedPriorYearEarnings !== 0) {
    equity.push({
      code: "PYE",
      name: "Laba tahun lalu belum ditutup (computed)",
      amount: adjustedPriorYearEarnings,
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
  const warnings = buildBalanceSheetWarnings(
    assets,
    liabilities,
    adjustedPriorYearEarnings,
  );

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
    cumulative: true as const,
    priorYearEarnings: adjustedPriorYearEarnings,
    labaBerjalanEquity,
    warnings,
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

export type GeneralLedgerInput = {
  accountCode: string;
  year: number;
  month?: number;
  mode: "cumulative" | "period";
  page?: number;
  pageSize?: number;
};

export type GeneralLedgerLine = {
  lineId: string;
  journalEntryId: string;
  entryDate: string;
  refNumber: string | null;
  memo: string | null;
  projectLabel: string | null;
  sourceType: string | null;
  debit: number;
  credit: number;
  runningBalance: number;
};

export type GeneralLedgerResult = {
  account: { code: string; name: string; statementType: "BS" | "LR" };
  mode: "cumulative" | "period";
  openingBalance: number;
  periodDebit: number;
  periodCredit: number;
  closingBalance: number;
  lines: GeneralLedgerLine[];
  total: number;
  page: number;
  pageSize: number;
};

async function resolveLedgerAccount(accountCode: string) {
  const code = accountCode.trim();
  if (!code) throw new Error("Account code is required");

  const [account] = await db
    .select()
    .from(accounts)
    .where(eq(accounts.code, code))
    .limit(1);

  if (!account) throw new Error(`Account not found: ${code}`);
  if (account.isHeader) {
    throw new Error(
      `Account ${code} is a header account — pick a leaf account`,
    );
  }
  return account;
}

export async function getGeneralLedger(
  input: GeneralLedgerInput,
): Promise<GeneralLedgerResult> {
  const account = await resolveLedgerAccount(input.accountCode);
  const pageSize = input.pageSize && input.pageSize > 0 ? input.pageSize : 50;
  const page = input.page && input.page > 0 ? input.page : 1;
  const offset = (page - 1) * pageSize;
  const mode = input.mode ?? "cumulative";

  const periodFilter = periodActivityFilter(input.year, input.month);
  const accountFilter = eq(journalLines.accountId, account.id);
  const periodWhere = and(accountFilter, periodFilter);

  let openingBalance = 0;
  if (mode === "cumulative") {
    const [row] = await db
      .select({
        debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
        credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
      })
      .from(journalLines)
      .innerJoin(
        journalEntries,
        eq(journalLines.journalEntryId, journalEntries.id),
      )
      .where(and(accountFilter, beforePeriodFilter(input.year, input.month)));

    openingBalance = Number(row?.debit ?? 0) - Number(row?.credit ?? 0);
  }

  const [countRow] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .where(periodWhere);

  const total = Number(countRow?.total ?? 0);

  const [totalsRow] = await db
    .select({
      debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
      credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .where(periodWhere);

  const periodDebit = Number(totalsRow?.debit ?? 0);
  const periodCredit = Number(totalsRow?.credit ?? 0);
  const periodNet = periodDebit - periodCredit;
  const closingBalance =
    mode === "cumulative" ? openingBalance + periodNet : periodNet;

  const rows = await db
    .select({
      lineId: journalLines.id,
      journalEntryId: journalEntries.id,
      entryDate: journalEntries.entryDate,
      refNumber: journalEntries.refNumber,
      memo: journalEntries.memo,
      projectLabel: journalEntries.projectLabel,
      sourceType: journalEntries.sourceType,
      debit: journalLines.debit,
      credit: journalLines.credit,
      runningBalance: sql<number>`${openingBalance} + sum(${journalLines.debit} - ${journalLines.credit}) over (
        order by ${journalEntries.entryDate}, ${journalEntries.createdAt}, ${journalLines.lineNo}
        rows unbounded preceding
      )`,
    })
    .from(journalLines)
    .innerJoin(
      journalEntries,
      eq(journalLines.journalEntryId, journalEntries.id),
    )
    .where(periodWhere)
    .orderBy(
      asc(journalEntries.entryDate),
      asc(journalEntries.createdAt),
      asc(journalLines.lineNo),
    )
    .limit(pageSize)
    .offset(offset);

  const lines: GeneralLedgerLine[] = rows.map((r) => ({
    lineId: r.lineId,
    journalEntryId: r.journalEntryId,
    entryDate: r.entryDate,
    refNumber: r.refNumber,
    memo: r.memo,
    projectLabel: r.projectLabel,
    sourceType: r.sourceType,
    debit: Number(r.debit),
    credit: Number(r.credit),
    runningBalance: Number(r.runningBalance),
  }));

  return {
    account: {
      code: account.code,
      name: account.name,
      statementType: account.statementType as "BS" | "LR",
    },
    mode,
    openingBalance,
    periodDebit,
    periodCredit,
    closingBalance,
    lines,
    total,
    page,
    pageSize,
  };
}

export async function exportGeneralLedgerCsv(input: GeneralLedgerInput) {
  const ledger = await getGeneralLedger({ ...input, page: 1, pageSize: 500_000 });
  const header = [
    "account_code",
    "account_name",
    "mode",
    "entry_date",
    "ref_number",
    "memo",
    "project",
    "source",
    "debit",
    "credit",
    "running_balance",
  ];

  return [
    header.join(","),
    ...ledger.lines.map((r) =>
      [
        escapeCsvValue(ledger.account.code),
        escapeCsvValue(ledger.account.name),
        ledger.mode,
        r.entryDate,
        escapeCsvValue(r.refNumber ?? ""),
        escapeCsvValue(r.memo ?? ""),
        escapeCsvValue(r.projectLabel ?? ""),
        escapeCsvValue(r.sourceType ?? ""),
        r.debit,
        r.credit,
        r.runningBalance,
      ].join(","),
    ),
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
  const dateFrom = parseIsoDate(input.dateFrom);
  if (dateFrom) {
    conditions.push(gte(journalEntries.entryDate, dateFrom));
  }
  const dateTo = parseIsoDate(input.dateTo);
  if (dateTo) {
    conditions.push(lte(journalEntries.entryDate, dateTo));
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

  await assertPeriodOpen(entry.entryDate);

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
