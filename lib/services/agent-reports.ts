import { eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { accounts } from "@/db/schema";

async function query<T>(statement: SQL): Promise<T[]> {
  return (await db.execute(statement)) as unknown as T[];
}

export type ProfitLossGrouping = "month" | "project" | "total";

export type ProfitLossRow = {
  group: string;
  revenue: number;
  cogs: number;
  expenses: number;
};

const PROFIT_LOSS_GROUP_SQL: Record<ProfitLossGrouping, SQL> = {
  month: sql`to_char(e.entry_date, 'YYYY-MM')`,
  project: sql`coalesce(e.project_label, 'Unassigned')`,
  total: sql`'total'`,
};

/** Same account-prefix classification as getProfitAndLoss, but over an arbitrary date range. */
export async function getProfitLossRows(
  from: string,
  to: string,
  by: ProfitLossGrouping,
): Promise<ProfitLossRow[]> {
  const groupExpression = PROFIT_LOSS_GROUP_SQL[by];
  const rows = await query<Record<keyof ProfitLossRow, string>>(sql`
    select ${groupExpression} as "group",
      coalesce(sum(case when a.code like '41%' or a.code like '71%' then l.credit - l.debit else 0 end), 0) as revenue,
      coalesce(sum(case when a.code like '51%' then l.debit - l.credit else 0 end), 0) as cogs,
      coalesce(sum(case when a.code like '61%' or a.code like '72%' then l.debit - l.credit else 0 end), 0) as expenses
    from journal_lines l
    join journal_entries e on e.id = l.journal_entry_id
    join accounts a on a.id = l.account_id
    where e.entry_date between ${from}::date and ${to}::date
    group by 1
    order by 1
  `);

  return rows.map((row) => ({
    group: row.group,
    revenue: Number(row.revenue),
    cogs: Number(row.cogs),
    expenses: Number(row.expenses),
  }));
}

export type ArAgingRow = {
  customer: string;
  bucket0to30: number;
  bucket31to60: number;
  bucket61to90: number;
  bucket90plus: number;
  total: number;
};

/**
 * Remaining is rebuilt from payments dated up to asOf. Inclusion follows the issue
 * journal date; age follows the invoice list (completion date, else end of period month).
 */
export async function getArAgingRows(asOf: string): Promise<ArAgingRow[]> {
  const rows = await query<Record<string, string>>(sql`
    with open_invoices as (
      select i.customer_id,
        i.amount - coalesce((
          select sum(p.amount + p.tax_withheld) from invoice_payments p
          where p.invoice_id = i.id and p.paid_at <= ${asOf}::date
        ), 0) as remaining,
        greatest(0, ${asOf}::date - coalesce(
          i.completed_at,
          (make_date(i.year, i.month, 1) + interval '1 month' - interval '1 day')::date
        )) as age
      from invoices i
      where not i.is_voided
        and coalesce(i.completed_at, make_date(i.year, i.month, 1)) <= ${asOf}::date
    )
    select c.name as customer,
      coalesce(sum(case when o.age <= 30 then o.remaining else 0 end), 0) as b0,
      coalesce(sum(case when o.age between 31 and 60 then o.remaining else 0 end), 0) as b31,
      coalesce(sum(case when o.age between 61 and 90 then o.remaining else 0 end), 0) as b61,
      coalesce(sum(case when o.age > 90 then o.remaining else 0 end), 0) as b90,
      coalesce(sum(o.remaining), 0) as total
    from open_invoices o
    join customers c on c.id = o.customer_id
    where o.remaining > 0
    group by c.name
    order by total desc, c.name
  `);

  return rows.map((row) => ({
    customer: row.customer,
    bucket0to30: Number(row.b0),
    bucket31to60: Number(row.b31),
    bucket61to90: Number(row.b61),
    bucket90plus: Number(row.b90),
    total: Number(row.total),
  }));
}

export type CashflowRow = {
  month: string;
  bank: string;
  category: string;
  inflow: number;
  outflow: number;
};

export async function getCashflowRows(
  from: string,
  to: string,
  limit: number,
  offset: number,
): Promise<CashflowRow[]> {
  const rows = await query<Record<keyof CashflowRow, string>>(sql`
    select to_char(t.txn_date, 'YYYY-MM') as month, b.code as bank, t.category::text as category,
      coalesce(sum(case when t.side = 'CR' then t.amount else 0 end), 0) as inflow,
      coalesce(sum(case when t.side = 'DB' then t.amount else 0 end), 0) as outflow
    from bank_transactions t
    join bank_accounts b on b.id = t.bank_account_id
    where t.txn_date between ${from}::date and ${to}::date
    group by 1, 2, 3
    order by 1, 2, 3
    limit ${limit} offset ${offset}
  `);

  return rows.map((row) => ({
    month: row.month,
    bank: row.bank,
    category: row.category,
    inflow: Number(row.inflow),
    outflow: Number(row.outflow),
  }));
}

export async function getCashflowTotals(from: string, to: string) {
  const [row] = await query<Record<"inflow" | "outflow", string>>(sql`
    select coalesce(sum(case when side = 'CR' then amount else 0 end), 0) as inflow,
      coalesce(sum(case when side = 'DB' then amount else 0 end), 0) as outflow
    from bank_transactions
    where txn_date between ${from}::date and ${to}::date
  `);
  return { inflow: Number(row.inflow), outflow: Number(row.outflow) };
}

export type LedgerLine = {
  date: string;
  ref: string | null;
  memo: string | null;
  debit: number;
  credit: number;
  balance: number;
};

export type LedgerPage = {
  account: { code: string; name: string };
  opening: number;
  periodDebit: number;
  periodCredit: number;
  closing: number;
  lines: LedgerLine[];
};

async function findLedgerAccount(code: string) {
  const [account] = await db.select().from(accounts).where(eq(accounts.code, code.trim())).limit(1);
  if (!account) throw new Error(`Account not found: ${code}`);
  if (account.isHeader) throw new Error(`Account ${code} is a header account; pick a leaf account`);
  return account;
}

async function sumAccountMovement(accountId: string, condition: SQL) {
  const [row] = await query<Record<"debit" | "credit", string>>(sql`
    select coalesce(sum(l.debit), 0) as debit, coalesce(sum(l.credit), 0) as credit
    from journal_lines l
    join journal_entries e on e.id = l.journal_entry_id
    where l.account_id = ${accountId} and ${condition}
  `);
  return { debit: Number(row.debit), credit: Number(row.credit) };
}

async function readLedgerLines(
  accountId: string,
  range: { from: string; to: string },
  opening: number,
  window: { limit: number; offset: number },
): Promise<LedgerLine[]> {
  const rows = await query<Record<string, string | null>>(sql`
    select e.entry_date::text as date, e.ref_number as ref, e.memo, l.debit, l.credit,
      ${opening}::bigint + sum(l.debit - l.credit) over (
        order by e.entry_date, e.created_at, l.line_no rows unbounded preceding
      ) as balance
    from journal_lines l
    join journal_entries e on e.id = l.journal_entry_id
    where l.account_id = ${accountId}
      and e.entry_date between ${range.from}::date and ${range.to}::date
    order by e.entry_date, e.created_at, l.line_no
    limit ${window.limit} offset ${window.offset}
  `);

  return rows.map((row) => ({
    date: row.date as string,
    ref: row.ref,
    memo: row.memo,
    debit: Number(row.debit),
    credit: Number(row.credit),
    balance: Number(row.balance),
  }));
}

/** Window rows beyond `limit` are fetched by the caller via limit + 1; opening and totals ignore paging. */
export async function getLedgerPage(input: {
  accountCode: string;
  from: string;
  to: string;
  limit: number;
  offset: number;
}): Promise<LedgerPage> {
  const account = await findLedgerAccount(input.accountCode);
  const before = await sumAccountMovement(account.id, sql`e.entry_date < ${input.from}::date`);
  const within = await sumAccountMovement(
    account.id,
    sql`e.entry_date between ${input.from}::date and ${input.to}::date`,
  );

  const opening = before.debit - before.credit;
  const lines = await readLedgerLines(account.id, input, opening, input);
  return {
    account: { code: account.code, name: account.name },
    opening,
    periodDebit: within.debit,
    periodCredit: within.credit,
    closing: opening + within.debit - within.credit,
    lines,
  };
}
