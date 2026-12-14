import * as XLSX from "xlsx";
import { cellToCents, centsToRupiah } from "./amount";
import { assembleStatement, describeError, toIsoDate } from "./assemble";
import {
  deriveClosingCents,
  deriveOpeningCents,
  orderChronologically,
  sumCents,
} from "./balance";
import {
  BALANCE_TOLERANCE_RUPIAH,
  StatementFormatError,
  type ParsedStatement,
  type StatementParseError,
  type StatementRow,
} from "./types";

const CENTS_PER_RUPIAH = 100;
const MONTH_BY_PREFIX: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7,
  aug: 8, agu: 8, agt: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12,
};
const TEXT_DATE_PATTERN = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})/;

type Cell = unknown;
type Grid = Cell[][];

type HeaderColumns = {
  rowIndex: number;
  date: number;
  remark: number;
  debit: number;
  credit: number;
  balance: number;
};

type HeaderFigures = {
  openingCents: number | null;
  closingCents: number | null;
  totalDebitCents: number | null;
  totalCreditCents: number | null;
};

function cellText(cell: Cell): string {
  return cell == null ? "" : String(cell).trim();
}

function isBlankCell(cell: Cell): boolean {
  return cellText(cell) === "";
}

/** The BTN export can declare a wrong sheet dimension, so the range is rebuilt from the cells. */
function readSheetGrid(sheet: XLSX.WorkSheet): Grid {
  const addresses = Object.keys(sheet).filter((key) => !key.startsWith("!"));
  if (addresses.length === 0) return [];

  const cellPositions = addresses.map((address) => XLSX.utils.decode_cell(address));
  const lastRow = Math.max(...cellPositions.map((position) => position.r));
  const lastColumn = Math.max(...cellPositions.map((position) => position.c));
  sheet["!ref"] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: lastRow, c: lastColumn },
  });

  return XLSX.utils.sheet_to_json<Cell[]>(sheet, {
    header: 1,
    defval: "",
    raw: true,
    blankrows: true,
  });
}

function findColumn(cells: Cell[], pattern: RegExp): number {
  return cells.findIndex((cell) => pattern.test(cellText(cell)));
}

function locateHeader(grid: Grid): HeaderColumns | null {
  for (let rowIndex = 0; rowIndex < grid.length; rowIndex += 1) {
    const cells = grid[rowIndex];
    const columns = {
      rowIndex,
      date: findColumn(cells, /^tanggal/i),
      remark: findColumn(cells, /^(remark|keterangan)$/i),
      debit: findColumn(cells, /^(debit|debet)$/i),
      credit: findColumn(cells, /^(kredit|credit)$/i),
      balance: findColumn(cells, /^saldo$/i),
    };
    const isHeader = [columns.date, columns.remark, columns.debit, columns.credit].every(
      (index) => index >= 0,
    );
    if (isHeader) return columns;
  }
  return null;
}

function parseTextDate(text: string): string {
  const match = TEXT_DATE_PATTERN.exec(text);
  const month = match ? MONTH_BY_PREFIX[match[2].slice(0, 3).toLowerCase()] : undefined;
  if (!match || !month) throw new Error("Unrecognized date");
  return toIsoDate(Number(match[3]), month, Number(match[1]));
}

function parseSerialDate(serial: number): string {
  const parts = XLSX.SSF.parse_date_code(serial);
  if (!parts) throw new Error("Unrecognized date");
  return toIsoDate(parts.y, parts.m, parts.d);
}

function parseBtnDate(cell: Cell): string {
  return typeof cell === "number" ? parseSerialDate(cell) : parseTextDate(cellText(cell));
}

function joinRemark(cell: Cell): string {
  return cellText(cell).split(/\r?\n/).map((part) => part.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ");
}

/** Blank, "-" and zero all mean "no movement on this side". */
function readMovementCents(cell: Cell): number {
  const text = cellText(cell);
  if (text === "" || text === "-") return 0;
  return cellToCents(typeof cell === "number" ? cell : text);
}

function readBalanceCents(cell: Cell): number | null {
  const text = cellText(cell);
  return text === "" || text === "-" ? null : cellToCents(typeof cell === "number" ? cell : text);
}

function readMovement(cells: Cell[], columns: HeaderColumns) {
  const debitCents = readMovementCents(cells[columns.debit]);
  const creditCents = readMovementCents(cells[columns.credit]);
  const hasDebit = debitCents !== 0;
  const hasCredit = creditCents !== 0;

  if (hasDebit === hasCredit) throw new Error("Row needs exactly one of Debit or Kredit");
  const amountCents = hasDebit ? debitCents : creditCents;
  if (amountCents < 0) throw new Error("Amount must be positive");
  return { side: hasDebit ? ("DB" as const) : ("CR" as const), amountCents };
}

function readDataRow(
  cells: Cell[],
  columns: HeaderColumns,
  sourceRow: number,
): StatementRow {
  const { side, amountCents } = readMovement(cells, columns);
  const balanceCents = columns.balance >= 0 ? readBalanceCents(cells[columns.balance]) : null;

  return {
    txnDate: parseBtnDate(cells[columns.date]),
    description: joinRemark(cells[columns.remark]),
    side,
    amount: centsToRupiah(amountCents),
    amountCents,
    balanceAfter: balanceCents == null ? null : centsToRupiah(balanceCents),
    balanceAfterCents: balanceCents,
    raw: cells.map(cellText).join(" | "),
    sourceRow,
  };
}

function isContinuationRow(cells: Cell[], columns: HeaderColumns): boolean {
  const otherColumns = [columns.date, columns.debit, columns.credit, columns.balance];
  const isOtherColumnsBlank = otherColumns.every(
    (index) => index < 0 || isBlankCell(cells[index]),
  );
  return isOtherColumnsBlank && !isBlankCell(cells[columns.remark]);
}

function scanDataRows(grid: Grid, columns: HeaderColumns) {
  const rows: StatementRow[] = [];
  const errors: StatementParseError[] = [];

  for (let index = columns.rowIndex + 1; index < grid.length; index += 1) {
    const cells = grid[index];
    const sourceRow = index + 1;
    if (cells.every(isBlankCell)) continue;

    try {
      if (isContinuationRow(cells, columns) && rows.length > 0) {
        rows[rows.length - 1].description += ` ${joinRemark(cells[columns.remark])}`;
      } else {
        rows.push(readDataRow(cells, columns, sourceRow));
      }
    } catch (error) {
      errors.push({ row: sourceRow, message: describeError(error) });
    }
  }

  return { rows, errors };
}

function labelValue(cells: Cell[], labelIndex: number): Cell | null {
  const inlineValue = cellText(cells[labelIndex]).split(":").slice(1).join(":").trim();
  if (inlineValue !== "") return inlineValue;

  const following = cells.slice(labelIndex + 1).find((cell) => {
    const text = cellText(cell);
    return text !== "" && text !== ":";
  });
  return following ?? null;
}

function figureKey(cell: Cell): keyof HeaderFigures | null {
  const label = cellText(cell).split(":")[0].trim().toLowerCase();
  if (label === "saldo awal") return "openingCents";
  if (label === "saldo akhir") return "closingCents";
  if (label === "total debit" || label === "total debet") return "totalDebitCents";
  if (label === "total kredit" || label === "total credit") return "totalCreditCents";
  return null;
}

function readHeaderFigures(grid: Grid, headerRowIndex: number) {
  const figures: HeaderFigures = {
    openingCents: null,
    closingCents: null,
    totalDebitCents: null,
    totalCreditCents: null,
  };
  const errors: StatementParseError[] = [];

  for (let rowIndex = 0; rowIndex < headerRowIndex; rowIndex += 1) {
    grid[rowIndex].forEach((cell, columnIndex) => {
      const key = figureKey(cell);
      const value = key ? labelValue(grid[rowIndex], columnIndex) : null;
      if (!key || value == null) return;

      try {
        figures[key] = cellToCents(value);
      } catch (error) {
        errors.push({ row: rowIndex + 1, message: describeError(error) });
      }
    });
  }

  return { figures, errors };
}

function describeTotalsMismatch(
  label: string,
  declaredCents: number | null,
  actualCents: number,
): string[] {
  if (declaredCents == null) return [];
  const toleranceCents = BALANCE_TOLERANCE_RUPIAH * CENTS_PER_RUPIAH;
  if (Math.abs(declaredCents - actualCents) <= toleranceCents) return [];
  return [`Header ${label} differs from the sum of rows by ${centsToRupiah(declaredCents - actualCents)}`];
}

function pickWorksheet(workbook: XLSX.WorkBook): { grid: Grid; columns: HeaderColumns } {
  for (const sheetName of workbook.SheetNames) {
    const grid = readSheetGrid(workbook.Sheets[sheetName]);
    const columns = locateHeader(grid);
    if (columns) return { grid, columns };
  }
  throw new StatementFormatError("No sheet with a Tanggal/Remark/Debit/Kredit header was found");
}

/** BTN "Rekening Koran" XLSX: summary figures on top, newest-first rows below the header. */
export function parseBtnXlsx(bytes: Uint8Array): ParsedStatement {
  const workbook = XLSX.read(bytes, { type: "array" });
  const { grid, columns } = pickWorksheet(workbook);

  const header = readHeaderFigures(grid, columns.rowIndex);
  const scanned = scanDataRows(grid, columns);
  const rows = orderChronologically(scanned.rows, true);

  return assembleStatement({
    format: "btn-xlsx",
    rows,
    openingCents: header.figures.openingCents ?? deriveOpeningCents(rows),
    closingCents: header.figures.closingCents ?? deriveClosingCents(rows),
    errors: [...header.errors, ...scanned.errors],
    warnings: [
      ...describeTotalsMismatch("Total Debit", header.figures.totalDebitCents, sumCents(rows, "DB")),
      ...describeTotalsMismatch("Total Kredit", header.figures.totalCreditCents, sumCents(rows, "CR")),
    ],
  });
}
