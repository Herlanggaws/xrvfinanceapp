import { NextRequest, NextResponse } from "next/server";
import { exportJournalsCsvAction } from "@/lib/actions/export";

function parseYear(value: string | null) {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n > 1900 ? Math.trunc(n) : undefined;
}

function parseMonth(value: string | null) {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? Math.trunc(n) : undefined;
}

export async function GET(request: NextRequest) {
  try {
    const year = parseYear(request.nextUrl.searchParams.get("year"));
    const month = parseMonth(request.nextUrl.searchParams.get("month"));
    const csv = await exportJournalsCsvAction({ year, month });
    const suffix =
      year != null
        ? month != null
          ? `-${year}-${String(month).padStart(2, "0")}`
          : `-${year}`
        : "";
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="journals${suffix}.csv"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Export failed" },
      { status: 401 },
    );
  }
}
