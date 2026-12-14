export type StatementFormat = "bca-csv" | "btn-xlsx";

export type StatementSide = "CR" | "DB";

export type StatementRow = {
  txnDate: string;
  description: string;
  side: StatementSide;
  amount: number;
  amountCents: number;
  balanceAfter: number | null;
  balanceAfterCents: number | null;
  raw: string;
  sourceRow: number;
};

/** Messages never echo statement content so they are safe to print. */
export type StatementParseError = {
  row: number;
  message: string;
};

export type BalanceCheck = {
  opening: number | null;
  credits: number;
  debits: number;
  closing: number | null;
  /** (opening + credits - debits) - closing; null when opening or closing is unknown. */
  diff: number | null;
  ok: boolean;
};

export type ParsedStatement = {
  format: StatementFormat;
  /** Oldest first. */
  rows: StatementRow[];
  opening: number | null;
  closing: number | null;
  totalDebit: number;
  totalCredit: number;
  balanceCheck: BalanceCheck;
  errors: StatementParseError[];
  warnings: string[];
};

export const BALANCE_TOLERANCE_RUPIAH = 10;

/** Thrown for whole-file problems; its message never contains statement content. */
export class StatementFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StatementFormatError";
  }
}
