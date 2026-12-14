import { getLockedThrough } from "@/lib/journal-guards";
import {
  assertDateRange,
  assertIsoDate,
  clampLimit,
  lastDayOfMonth,
  parseCursor,
  parseMonth,
  renderTable,
  toPage,
  truncate,
  withCursorFooter,
} from "@/lib/mcp/text";
import {
  getArAgingRows,
  getCashflowRows,
  getCashflowTotals,
  getLedgerPage,
  getProfitLossRows,
  type ProfitLossGrouping,
  type ProfitLossRow,
} from "@/lib/services/agent-reports";
import {
  getArOutstanding,
  getBankBalanceRows,
  getCategoryFlowRows,
  getPendingProposalCounts,
  getSummaryFlags,
} from "@/lib/services/agent-summary";
import {
  getBalanceSheet,
  getCumulativeBalances,
  getTrialBalance,
} from "@/lib/services/journals";

const MAX_AGING_CUSTOMERS = 50;
const NAME_WIDTH = 32;

export async function renderSummary(month: string): Promise<string> {
  const asOf = lastDayOfMonth(month);
  const balances = await getBankBalanceRows(asOf);
  const [flows, ar, pending, lockedThrough, flags] = await Promise.all([
    getCategoryFlowRows(month),
    getArOutstanding(),
    getPendingProposalCounts(),
    getLockedThrough(),
    getSummaryFlags(balances),
  ]);

  return [
    `SUMMARY ${month} (bank balances as of ${asOf})`,
    renderTable(
      ["bank", "coa", "book", "statement", "diff"],
      balances.map((row) => [row.code, row.coaCode, row.book, row.statement, row.diff]),
    ),
    `\nBank flow ${month}`,
    renderTable(
      ["category", "in", "out", "n"],
      flows.map((row) => [row.category, row.inflow, row.outflow, row.count]),
    ),
    `\nAR outstanding: ${ar.amount} (${ar.count} invoices)`,
    `Pending review: bank ${pending.bank}, journal ${pending.journals}, rule ${pending.rules}`,
    `Period locked through: ${lockedThrough ?? "none"}`,
    `\nFlags:\n${flags.length > 0 ? flags.map((flag) => `- ${flag}`).join("\n") : "none"}`,
  ].join("\n");
}

export async function renderTrialBalance(period: string, isCumulative: boolean): Promise<string> {
  const { year, month } = parseMonth(period);
  const rows = isCumulative
    ? await getCumulativeBalances(year, month)
    : await getTrialBalance(year, month);
  const used = rows.filter((row) => row.debit !== 0 || row.credit !== 0);

  const totalDebit = used.reduce((sum, row) => sum + row.debit, 0);
  const totalCredit = used.reduce((sum, row) => sum + row.credit, 0);
  const scope = isCumulative ? "cumulative incl. prior years" : `YTD ${year}`;
  return [
    `TRIAL BALANCE through ${period} (${scope})`,
    renderTable(
      ["code", "name", "debit", "credit"],
      used.map((row) => [row.code, truncate(row.name, NAME_WIDTH), row.debit, row.credit]),
    ),
    `TOTAL|${totalDebit}|${totalCredit}`,
  ].join("\n");
}

function describeProfitLossRow(row: ProfitLossRow): Array<string | number> {
  const gross = row.revenue - row.cogs;
  return [row.group, row.revenue, row.cogs, gross, row.expenses, gross - row.expenses];
}

function sumProfitLoss(rows: ProfitLossRow[]): ProfitLossRow {
  return rows.reduce(
    (total, row) => ({
      group: "TOTAL",
      revenue: total.revenue + row.revenue,
      cogs: total.cogs + row.cogs,
      expenses: total.expenses + row.expenses,
    }),
    { group: "TOTAL", revenue: 0, cogs: 0, expenses: 0 },
  );
}

export async function renderProfitAndLoss(
  from: string,
  to: string,
  by: ProfitLossGrouping,
): Promise<string> {
  assertDateRange(from, to);
  const rows = await getProfitLossRows(from, to, by);
  const tableRows = by === "total" ? rows : [...rows, sumProfitLoss(rows)];

  return [
    `P&L ${from}..${to} by ${by} (before PPh final)`,
    renderTable(
      [by === "total" ? "range" : by, "revenue", "cogs", "gross", "expenses", "operating"],
      tableRows.map(describeProfitLossRow),
    ),
  ].join("\n");
}

function assertMonthEnd(asOf: string) {
  assertIsoDate(asOf, "asOf");
  const monthEnd = lastDayOfMonth(asOf.slice(0, 7));
  if (asOf !== monthEnd) {
    throw new Error(`The balance sheet is built per month; use the month-end date ${monthEnd}`);
  }
}

export async function renderBalanceSheet(asOf: string): Promise<string> {
  assertMonthEnd(asOf);
  const { year, month } = parseMonth(asOf.slice(0, 7));
  const sheet = await getBalanceSheet(year, month);
  const section = (title: string, lines: Array<{ code: string; name: string; amount: number }>) =>
    [title, renderTable(["code", "name", "amount"], lines.map((line) => [line.code, truncate(line.name, NAME_WIDTH), line.amount]))].join("\n");

  return [
    `BALANCE SHEET as of ${asOf}`,
    section("Assets", sheet.assets),
    section("Liabilities", sheet.liabilities),
    section("Equity", sheet.equity),
    `TOTAL assets ${sheet.totals.assets} | liabilities+equity ${sheet.totals.liabilitiesPlusEquity} | balanced ${sheet.balanced}`,
    ...sheet.warnings.map((warning) => `warning: ${truncate(warning.message, 140)}`),
  ].join("\n");
}

export async function renderArAging(asOf: string): Promise<string> {
  assertIsoDate(asOf, "asOf");
  const rows = await getArAgingRows(asOf);
  const shown = rows.slice(0, MAX_AGING_CUSTOMERS);
  const sum = (pick: (row: (typeof rows)[number]) => number) =>
    rows.reduce((total, row) => total + pick(row), 0);

  const body = renderTable(
    ["customer", "0-30", "31-60", "61-90", "90+", "total"],
    shown.map((row) => [
      truncate(row.customer, NAME_WIDTH),
      row.bucket0to30,
      row.bucket31to60,
      row.bucket61to90,
      row.bucket90plus,
      row.total,
    ]),
  );
  const hidden = rows.length - shown.length;
  return [
    `AR AGING as of ${asOf}`,
    body,
    hidden > 0 ? `(+${hidden} smaller customers not shown)` : "",
    `TOTAL|${sum((r) => r.bucket0to30)}|${sum((r) => r.bucket31to60)}|${sum((r) => r.bucket61to90)}|${sum((r) => r.bucket90plus)}|${sum((r) => r.total)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function renderCashflow(
  from: string,
  to: string,
  limit: number | undefined,
  cursor: string | undefined,
): Promise<string> {
  assertDateRange(from, to);
  const pageSize = clampLimit(limit);
  const offset = parseCursor(cursor);

  const [fetched, totals] = await Promise.all([
    getCashflowRows(from, to, pageSize + 1, offset),
    getCashflowTotals(from, to),
  ]);
  const page = toPage(fetched, pageSize, offset);

  const table = renderTable(
    ["month", "bank", "category", "in", "out"],
    page.items.map((row) => [row.month, row.bank, row.category, row.inflow, row.outflow]),
  );
  return withCursorFooter(
    `CASHFLOW ${from}..${to}\n${table}\nTOTAL in ${totals.inflow} out ${totals.outflow}`,
    page.nextCursor,
  );
}

export async function renderGeneralLedger(input: {
  account: string;
  from: string;
  to: string;
  limit?: number;
  cursor?: string;
}): Promise<string> {
  assertDateRange(input.from, input.to);
  const pageSize = clampLimit(input.limit);
  const offset = parseCursor(input.cursor);

  const ledger = await getLedgerPage({
    accountCode: input.account,
    from: input.from,
    to: input.to,
    limit: pageSize + 1,
    offset,
  });
  const page = toPage(ledger.lines, pageSize, offset);

  const table = renderTable(
    ["date", "ref", "memo", "dr", "cr", "balance"],
    page.items.map((line) => [
      line.date,
      truncate(line.ref, 40),
      truncate(line.memo, 40),
      line.debit,
      line.credit,
      line.balance,
    ]),
  );
  const header = `GL ${ledger.account.code} ${ledger.account.name} ${input.from}..${input.to}\nopening ${ledger.opening} | debit ${ledger.periodDebit} | credit ${ledger.periodCredit} | closing ${ledger.closing}`;
  return withCursorFooter(`${header}\n${table}`, page.nextCursor);
}
