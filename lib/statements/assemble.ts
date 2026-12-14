import { centsToRupiah } from "./amount";
import { buildBalanceCheck, sumCents } from "./balance";
import type {
  ParsedStatement,
  StatementFormat,
  StatementParseError,
  StatementRow,
} from "./types";

export function toIsoDate(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isRealDate =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  if (!isRealDate) throw new Error("Invalid calendar date");

  const pad = (value: number) => String(value).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function assembleStatement(input: {
  format: StatementFormat;
  rows: StatementRow[];
  openingCents: number | null;
  closingCents: number | null;
  errors: StatementParseError[];
  warnings: string[];
}): ParsedStatement {
  const { rows, openingCents, closingCents } = input;

  return {
    format: input.format,
    rows,
    opening: openingCents == null ? null : centsToRupiah(openingCents),
    closing: closingCents == null ? null : centsToRupiah(closingCents),
    totalDebit: centsToRupiah(sumCents(rows, "DB")),
    totalCredit: centsToRupiah(sumCents(rows, "CR")),
    balanceCheck: buildBalanceCheck({ openingCents, closingCents, rows }),
    errors: input.errors,
    warnings: input.warnings,
  };
}

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : "Unreadable row";
}
