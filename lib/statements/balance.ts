import { centsToRupiah } from "./amount";
import {
  BALANCE_TOLERANCE_RUPIAH,
  type BalanceCheck,
  type StatementRow,
} from "./types";

const CENTS_PER_RUPIAH = 100;

export function signedCents(row: StatementRow): number {
  return row.side === "CR" ? row.amountCents : -row.amountCents;
}

export function sumCents(rows: StatementRow[], side: StatementRow["side"]): number {
  return rows
    .filter((row) => row.side === side)
    .reduce((sum, row) => sum + row.amountCents, 0);
}

function countChainLinks(rows: StatementRow[]): number {
  let links = 0;
  for (let index = 1; index < rows.length; index += 1) {
    const previousBalance = rows[index - 1].balanceAfterCents;
    const currentBalance = rows[index].balanceAfterCents;
    if (previousBalance == null || currentBalance == null) continue;
    if (previousBalance + signedCents(rows[index]) === currentBalance) links += 1;
  }
  return links;
}

/**
 * The running balance column proves the order: each row's balance must equal the
 * previous balance plus its own movement. Ties keep the format's usual direction.
 */
export function orderChronologically(
  rows: StatementRow[],
  isUsuallyNewestFirst: boolean,
): StatementRow[] {
  const reversed = [...rows].reverse();
  const forwardLinks = countChainLinks(rows);
  const reversedLinks = countChainLinks(reversed);

  if (reversedLinks === forwardLinks) return isUsuallyNewestFirst ? reversed : rows;
  return reversedLinks > forwardLinks ? reversed : rows;
}

export function deriveOpeningCents(rows: StatementRow[]): number | null {
  const first = rows[0];
  if (!first || first.balanceAfterCents == null) return null;
  return first.balanceAfterCents - signedCents(first);
}

export function deriveClosingCents(rows: StatementRow[]): number | null {
  const last = rows[rows.length - 1];
  return last?.balanceAfterCents ?? null;
}

export function buildBalanceCheck(input: {
  openingCents: number | null;
  closingCents: number | null;
  rows: StatementRow[];
}): BalanceCheck {
  const creditCents = sumCents(input.rows, "CR");
  const debitCents = sumCents(input.rows, "DB");
  const { openingCents, closingCents } = input;

  const diffCents =
    openingCents == null || closingCents == null
      ? null
      : openingCents + creditCents - debitCents - closingCents;

  return {
    opening: openingCents == null ? null : centsToRupiah(openingCents),
    credits: centsToRupiah(creditCents),
    debits: centsToRupiah(debitCents),
    closing: closingCents == null ? null : centsToRupiah(closingCents),
    diff: diffCents == null ? null : centsToRupiah(diffCents),
    ok: diffCents != null && Math.abs(diffCents) <= BALANCE_TOLERANCE_RUPIAH * CENTS_PER_RUPIAH,
  };
}
