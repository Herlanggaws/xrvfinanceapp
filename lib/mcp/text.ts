export const MAX_LIST_LIMIT = 50;
export const DEFAULT_LIST_LIMIT = 50;

type Cell = string | number | null | undefined;

export function truncate(text: string | null | undefined, maxLength: number): string {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  return flat.length <= maxLength ? flat : `${flat.slice(0, maxLength - 1)}…`;
}

function renderCell(cell: Cell): string {
  if (cell == null) return "";
  return String(cell).replace(/\|/g, "/");
}

/** Pipe-separated text table: cheaper for a model to read than nested JSON. */
export function renderTable(headers: string[], rows: Cell[][]): string {
  if (rows.length === 0) return "(none)";
  const lines = [headers.join("|"), ...rows.map((row) => row.map(renderCell).join("|"))];
  return lines.join("\n");
}

export function clampLimit(limit: number | undefined): number {
  if (limit == null) return DEFAULT_LIST_LIMIT;
  return Math.min(Math.max(1, Math.trunc(limit)), MAX_LIST_LIMIT);
}

export function parseCursor(cursor: string | undefined): number {
  if (cursor == null || cursor === "") return 0;
  const offset = Number(cursor);
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error("Invalid cursor");
  return offset;
}

export type Page<T> = { items: T[]; nextCursor: string | null };

/** Queries fetch limit + 1 rows so the presence of a next page is known without a count. */
export function toPage<T>(fetched: T[], limit: number, offset: number): Page<T> {
  const hasMore = fetched.length > limit;
  return {
    items: hasMore ? fetched.slice(0, limit) : fetched,
    nextCursor: hasMore ? String(offset + limit) : null,
  };
}

export function withCursorFooter(body: string, nextCursor: string | null): string {
  return nextCursor ? `${body}\nnext cursor: ${nextCursor}` : body;
}

export function signedAmount(side: "CR" | "DB", amount: number): string {
  return `${side === "CR" ? "+" : "-"}${amount}`;
}

export function lastDayOfMonth(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) throw new Error("month must be YYYY-MM");
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) throw new Error("month must be YYYY-MM");

  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month}-${String(lastDay).padStart(2, "0")}`;
}

export function parseMonth(month: string): { year: number; month: number } {
  lastDayOfMonth(month);
  return { year: Number(month.slice(0, 4)), month: Number(month.slice(5, 7)) };
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function assertIsoDate(value: string, label: string): string {
  const isReal =
    ISO_DATE_PATTERN.test(value) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
  if (!isReal) throw new Error(`${label} must be a valid YYYY-MM-DD date`);
  return value;
}

export function assertDateRange(from: string, to: string) {
  assertIsoDate(from, "from");
  assertIsoDate(to, "to");
  if (from > to) throw new Error("from must not be after to");
}
