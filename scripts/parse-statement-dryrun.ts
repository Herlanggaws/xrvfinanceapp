/**
 * Parser dry-run for bank statement exports. No database access.
 *
 *   npx tsx scripts/parse-statement-dryrun.ts <file> [<file> ...]
 *
 * Prints one summary line per file (format, row count, totals, balance check,
 * parse error count). Descriptions, file names and individual rows are never printed.
 */
import { readFileSync } from "node:fs";
import {
  StatementFormatError,
  detectStatementFormat,
  parseStatement,
  type ParsedStatement,
} from "../lib/statements";

function formatNullable(value: number | null): string {
  return value == null ? "n/a" : String(value);
}

function describeBalanceCheck(statement: ParsedStatement): string {
  const { diff, ok } = statement.balanceCheck;
  if (diff == null) return "balanceCheck=n/a diff=n/a";
  return `balanceCheck=${ok ? "ok" : "FAIL"} diff=${diff}`;
}

function summarize(statement: ParsedStatement): string {
  return [
    `format=${statement.format}`,
    `rows=${statement.rows.length}`,
    `totalDebit=${statement.totalDebit}`,
    `totalCredit=${statement.totalCredit}`,
    `opening=${formatNullable(statement.opening)}`,
    `closing=${formatNullable(statement.closing)}`,
    describeBalanceCheck(statement),
    `parseErrors=${statement.errors.length}`,
  ].join(" ");
}

function describeFailure(error: unknown): string {
  return error instanceof StatementFormatError ? error.message : "parse-failed";
}

function summarizeFile(filePath: string): string {
  try {
    const bytes = new Uint8Array(readFileSync(filePath));
    const format = detectStatementFormat(filePath, bytes);
    return summarize(parseStatement(format, bytes));
  } catch (error) {
    return `error=${describeFailure(error)}`;
  }
}

function main() {
  const filePaths = process.argv.slice(2);
  if (filePaths.length === 0) {
    console.error("Usage: tsx scripts/parse-statement-dryrun.ts <file> [<file> ...]");
    process.exit(1);
  }

  filePaths.forEach((filePath, index) => {
    console.log(`#${index + 1} ${summarizeFile(filePath)}`);
  });
}

main();
