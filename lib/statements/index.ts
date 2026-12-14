import { parseBcaCsv } from "./bca-csv";
import { parseBtnXlsx } from "./btn-xlsx";
import {
  StatementFormatError,
  type ParsedStatement,
  type StatementFormat,
} from "./types";

export { parseIdrAmount, parseIdrAmountToCents } from "./amount";
export { parseBcaCsv } from "./bca-csv";
export { parseBtnXlsx } from "./btn-xlsx";
export * from "./types";

const ZIP_MAGIC_BYTES = [0x50, 0x4b];

function isZipContainer(bytes: Uint8Array): boolean {
  return ZIP_MAGIC_BYTES.every((byte, index) => bytes[index] === byte);
}

function decodeText(bytes: Uint8Array): string {
  return new TextDecoder("utf-8").decode(bytes);
}

export function detectStatementFormat(
  fileName: string,
  bytes: Uint8Array,
): StatementFormat {
  if (isZipContainer(bytes)) return "btn-xlsx";

  const isCsvName = /\.csv$/i.test(fileName);
  const looksLikeKlikBca = /tanggal/i.test(decodeText(bytes.slice(0, 2000)));
  if (isCsvName || looksLikeKlikBca) return "bca-csv";

  throw new StatementFormatError("Unrecognized statement format (expected BCA .csv or BTN .xlsx)");
}

export function parseStatement(
  format: StatementFormat,
  bytes: Uint8Array,
): ParsedStatement {
  if (format === "btn-xlsx") return parseBtnXlsx(bytes);
  return parseBcaCsv(decodeText(bytes));
}
