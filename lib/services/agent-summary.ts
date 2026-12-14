import { and, desc, eq, isNotNull, isNull, lte, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  bankAccounts,
  bankRules,
  bankTransactions,
  invoices,
  journalProposals,
} from "@/db/schema";
import { BANK_COA_CODES } from "@/lib/bank-categories";
import { lastDayOfMonth } from "@/lib/mcp/text";
import { bankCoaCode, findCategorizedWithoutJournal } from "@/lib/services/bank";
import { BALANCE_TOLERANCE_RUPIAH } from "@/lib/statements";

async function query<T>(statement: SQL): Promise<T[]> {
  return (await db.execute(statement)) as unknown as T[];
}

export type BankBalanceRow = {
  code: string;
  coaCode: string;
  book: number;
  statement: number | null;
  diff: number | null;
};

async function readBookBalance(coaCode: string, asOf: string): Promise<number> {
  const [row] = await query<{ balance: string }>(sql`
    select coalesce(sum(l.debit - l.credit), 0) as balance
    from journal_lines l
    join journal_entries e on e.id = l.journal_entry_id
    join accounts a on a.id = l.account_id
    where a.code = ${coaCode} and e.entry_date <= ${asOf}::date
  `);
  return Number(row.balance);
}

async function readStatementBalance(bankAccountId: string, asOf: string) {
  const [row] = await db
    .select({ balance: bankTransactions.balanceAfter })
    .from(bankTransactions)
    .where(
      and(
        eq(bankTransactions.bankAccountId, bankAccountId),
        lte(bankTransactions.txnDate, asOf),
        isNotNull(bankTransactions.balanceAfter),
      ),
    )
    .orderBy(desc(bankTransactions.txnDate), desc(bankTransactions.createdAt))
    .limit(1);
  return row?.balance ?? null;
}

export async function getBankBalanceRows(asOf: string): Promise<BankBalanceRow[]> {
  const banks = await db.select().from(bankAccounts).where(eq(bankAccounts.isActive, true));

  return Promise.all(
    banks.map(async (bank) => {
      const coaCode = bankCoaCode(bank);
      const [book, statement] = await Promise.all([
        readBookBalance(coaCode, asOf),
        readStatementBalance(bank.id, asOf),
      ]);
      return {
        code: bank.code,
        coaCode,
        book,
        statement,
        diff: statement == null ? null : book - statement,
      };
    }),
  );
}

export type CategoryFlowRow = {
  category: string;
  inflow: number;
  outflow: number;
  count: number;
};

export async function getCategoryFlowRows(month: string): Promise<CategoryFlowRow[]> {
  const rows = await query<Record<keyof CategoryFlowRow, string>>(sql`
    select category::text as category,
      coalesce(sum(case when side = 'CR' then amount else 0 end), 0) as inflow,
      coalesce(sum(case when side = 'DB' then amount else 0 end), 0) as outflow,
      count(*) as count
    from bank_transactions
    where txn_date between ${`${month}-01`}::date and ${lastDayOfMonth(month)}::date
    group by 1
    order by 1
  `);
  return rows.map((row) => ({
    category: row.category,
    inflow: Number(row.inflow),
    outflow: Number(row.outflow),
    count: Number(row.count),
  }));
}

export async function getArOutstanding() {
  const [row] = await db
    .select({
      count: sql<number>`count(*)::int`,
      amount: sql<number>`coalesce(sum(${invoices.amount} - ${invoices.amountPaid}), 0)`,
    })
    .from(invoices)
    .where(and(eq(invoices.isVoided, false), sql`${invoices.amount} > ${invoices.amountPaid}`));
  return { count: Number(row.count), amount: Number(row.amount) };
}

async function listDoubleJournalFlags(): Promise<string[]> {
  const bankCodes = sql.join(BANK_COA_CODES.map((code) => sql`${code}`), sql`, `);
  const rows = await query<{ date: string; code: string; amount: string }>(sql`
    select b.entry_date::text as date, a.code, lb.debit as amount
    from journal_entries b
    join journal_lines lb on lb.journal_entry_id = b.id and lb.debit > 0
    join accounts a on a.id = lb.account_id and a.code in (${bankCodes})
    join journal_entries p on p.entry_date = b.entry_date and p.source_type = 'invoice_payment'
    join journal_lines lp on lp.journal_entry_id = p.id
      and lp.account_id = lb.account_id and lp.debit = lb.debit
    where b.source_type = 'bank_txn'
      and not exists (select 1 from journal_entries r where r.reverses_entry_id = b.id)
      and not exists (select 1 from journal_entries r where r.reverses_entry_id = p.id)
    order by b.entry_date desc
    limit 10
  `);
  return rows.map(
    (row) => `double journal: Dr ${row.code} ${row.amount} on ${row.date} (bank_txn + invoice_payment)`,
  );
}

async function listMissingJournalFlags(): Promise<string[]> {
  const missing = await findCategorizedWithoutJournal();
  if (missing.length === 0) return [];
  const sample = missing.slice(0, 5).map((txn) => `${txn.txnDate}/${txn.amount}`).join(", ");
  return [`${missing.length} categorized bank row(s) have no journal (first: ${sample})`];
}

function listBalanceDiffFlags(balances: BankBalanceRow[]): string[] {
  return balances
    .filter((row) => row.diff != null && Math.abs(row.diff) > BALANCE_TOLERANCE_RUPIAH)
    .map((row) => `${row.code} book vs statement differs by ${row.diff}`);
}

async function listUnreviewedFlags(): Promise<string[]> {
  const unmatched = await db.$count(
    bankTransactions,
    and(eq(bankTransactions.category, "uncategorized"), isNull(bankTransactions.proposedCategory)),
  );
  return unmatched > 0 ? [`${unmatched} uncategorized bank row(s) have no proposal`] : [];
}

export async function getSummaryFlags(balances: BankBalanceRow[]): Promise<string[]> {
  const [doubles, missing, unreviewed] = await Promise.all([
    listDoubleJournalFlags(),
    listMissingJournalFlags(),
    listUnreviewedFlags(),
  ]);
  return [...listBalanceDiffFlags(balances), ...missing, ...doubles, ...unreviewed];
}

export async function getPendingProposalCounts() {
  const [bank, journals, rules] = await Promise.all([
    db.$count(
      bankTransactions,
      and(eq(bankTransactions.category, "uncategorized"), isNotNull(bankTransactions.proposedCategory)),
    ),
    db.$count(journalProposals, eq(journalProposals.status, "pending")),
    db.$count(bankRules, eq(bankRules.status, "pending")),
  ]);
  return { bank, journals, rules };
}
