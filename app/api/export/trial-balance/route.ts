import { NextRequest, NextResponse } from "next/server";
import { exportTrialBalanceCsvAction } from "@/lib/actions/export";
import { getDefaultYear } from "@/lib/services/settings";

function parseYear(value: string | null, fallback: number) {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) && n > 1900 ? Math.trunc(n) : fallback;
}

function parseMonth(value: string | null) {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 && n <= 12 ? Math.trunc(n) : undefined;
}

export async function GET(request: NextRequest) {
  try {
    const year = parseYear(
      request.nextUrl.searchParams.get("year"),
      await getDefaultYear(),
    );
    const month = parseMonth(request.nextUrl.searchParams.get("month"));
    const csv = await exportTrialBalanceCsvAction(year, month);
    const suffix =
      month != null
        ? `${year}-${String(month).padStart(2, "0")}`
        : String(year);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="trial-balance-${suffix}.csv"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Export failed" },
      { status: 401 },
    );
  }
}
