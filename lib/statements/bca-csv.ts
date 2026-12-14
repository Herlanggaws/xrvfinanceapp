import { centsToRupiah, parseIdrAmountToCents } from "./amount";
import { assembleStatement, describeError, toIsoDate } from "./assemble";
import {
  deriveClosingCents,
  deriveOpeningCents,
  orderChronologically,
} from "./balance";
import { splitCsvLine } from "./csv";
import type {
  ParsedStatement,
  StatementParseError,
  StatementRow,
  StatementSide,
} from "./types";

const SLASH_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const SIDE_PATTERN = /^(DB|CR)$/i;
const MIN_COLUMNS_PER_ROW = 5;
const METADATA_LABEL_PATTERN =
  /^(no\.?\s*rekening|nama|kode mata uang|mata uang|periode|mutasi debet|mutasi debit|mutasi kredit|total)\b/i;

type ColumnLayout = {
  branchIndex: number;
  amountIndex: number;
  sideIndex: number;
  hasBalanceColumn: boolean;
};

type BcaScan = {
  rows: StatementRow[];
  errors: StatementParseError[];
  footerOpeningCents: number | null;
  footerClosingCents: number | null;
};

function cleanLeadingQuote(cell: string | undefined): string {
  return (cell ?? "").trim().replace(/^'+/, "").trim();
}

function parseSlashDate(cell: string | undefined): string {
  const match = SLASH_DATE_PATTERN.exec(cleanLeadingQuote(cell));
  if (!match) throw new Error("Unrecognized date");
  return toIsoDate(Number(match[3]), Number(match[2]), Number(match[1]));
}

function looksLikeDataRow(cells: string[]): boolean {
  return SLASH_DATE_PATTERN.test(cleanLeadingQuote(cells[0]));
}

function locateColumns(cells: string[]): ColumnLayout {
  const lastIndex = cells.length - 1;
  const hasBalanceColumn = !SIDE_PATTERN.test(cells[lastIndex].trim());
  const sideIndex = hasBalanceColumn ? lastIndex - 1 : lastIndex;

  const isSideColumnFound = sideIndex >= 0 && SIDE_PATTERN.test(cells[sideIndex].trim());
  if (cells.length < MIN_COLUMNS_PER_ROW || !isSideColumnFound) {
    throw new Error("DB/CR column not found");
  }
  return { branchIndex: sideIndex - 2, amountIndex: sideIndex - 1, sideIndex, hasBalanceColumn };
}

function readBalanceCents(cells: string[], layout: ColumnLayout): number | null {
  if (!layout.hasBalanceColumn) return null;
  const balanceCell = cells[cells.length - 1].trim();
  return balanceCell === "" ? null : parseIdrAmountToCents(balanceCell);
}

function readDataRow(cells: string[], sourceRow: number, raw: string): StatementRow {
  const layout = locateColumns(cells);
  const amountCents = parseIdrAmountToCents(cells[layout.amountIndex]);
  if (amountCents <= 0) throw new Error("Amount must be positive");

  const balanceCents = readBalanceCents(cells, layout);
  return {
    txnDate: parseSlashDate(cells[0]),
    description: cells
      .slice(1, layout.branchIndex)
      .map((part) => part.trim())
      .join(", "),
    side: cells[layout.sideIndex].trim().toUpperCase() as StatementSide,
    amount: centsToRupiah(amountCents),
    amountCents,
    balanceAfter: balanceCents == null ? null : centsToRupiah(balanceCents),
    balanceAfterCents: balanceCents,
    raw,
    sourceRow,
  };
}

function lastNonEmptyCell(cells: string[]): string {
  const filled = cells.map((cell) => cell.trim()).filter((cell) => cell !== "" && cell !== "=");
  return filled[filled.length - 1] ?? "";
}

function isBalanceFooter(label: string, kind: "awal" | "akhir"): boolean {
  return new RegExp(`^saldo\\s+${kind}\\b`, "i").test(label);
}

function isHeaderOrMetadata(cells: string[]): boolean {
  const label = cleanLeadingQuote(cells[0]);
  const isKeyValueLine = (cells[1] ?? "").trim() === "=";
  return isKeyValueLine || /^tanggal/i.test(label) || METADATA_LABEL_PATTERN.test(label);
}

function scanLines(lines: string[]): BcaScan {
  const scan: BcaScan = {
    rows: [],
    errors: [],
    footerOpeningCents: null,
    footerClosingCents: null,
  };

  lines.forEach((line, index) => {
    const sourceRow = index + 1;
    if (line.trim() === "") return;
    const cells = splitCsvLine(line);

    try {
      readLine(scan, cells, sourceRow, line);
    } catch (error) {
      scan.errors.push({ row: sourceRow, message: describeError(error) });
    }
  });

  return scan;
}

function readLine(scan: BcaScan, cells: string[], sourceRow: number, raw: string) {
  if (looksLikeDataRow(cells)) {
    scan.rows.push(readDataRow(cells, sourceRow, raw));
    return;
  }

  const label = cleanLeadingQuote(cells[0]);
  if (isBalanceFooter(label, "awal")) {
    scan.footerOpeningCents = parseIdrAmountToCents(lastNonEmptyCell(cells));
    return;
  }
  if (isBalanceFooter(label, "akhir")) {
    scan.footerClosingCents = parseIdrAmountToCents(lastNonEmptyCell(cells));
    return;
  }
  if (isHeaderOrMetadata(cells)) return;

  throw new Error("Unrecognized line");
}

function collectWarnings(
  lastRowClosing: number | null,
  footerClosing: number | null,
): string[] {
  const hasMismatch =
    lastRowClosing != null && footerClosing != null && lastRowClosing !== footerClosing;
  return hasMismatch ? ["Footer Saldo Akhir differs from the last row Saldo"] : [];
}

/** KlikBCA CSV: metadata lines, a Tanggal/Keterangan/Cabang/Jumlah/DB-CR/Saldo header, then rows. */
export function parseBcaCsv(text: string): ParsedStatement {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const scan = scanLines(lines);
  const rows = orderChronologically(scan.rows, false);

  const lastRowClosing = deriveClosingCents(rows);
  return assembleStatement({
    format: "bca-csv",
    rows,
    openingCents: scan.footerOpeningCents ?? deriveOpeningCents(rows),
    closingCents: lastRowClosing ?? scan.footerClosingCents,
    errors: scan.errors,
    warnings: collectWarnings(lastRowClosing, scan.footerClosingCents),
  });
}
